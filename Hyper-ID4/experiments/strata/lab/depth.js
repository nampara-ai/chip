"use strict";
const S=require("../web/strata.js");
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const serialize=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?v.toString()+"n":v);
const array=(n,f)=>Array.from({length:n},(_,i)=>f(i));
function random(seed,id){
  let n=0;
  return bound=>{
    const key=serialize(["depth-v1",seed,id,n++]);
    return createHash("sha256").update(key).digest().readUInt32BE(0)%bound;
  };
}
function draw(seed,id){
  const rand=random(seed,id),size=[4,9,17,33][id%4],nodes=[],wires=[],steps=[];
  const perm=array(size,i=>i);
  for(let i=size-1;i>0;i--){
    const j=rand(i+1);
    [perm[j],perm[i]]=[perm[i],perm[j]];
  }
  const row=(delay,emit)=>({next:0,delay,emit,matrix:[[(2*rand(8)+1),1+rand(15)]]});
  const root=row(13+rand(18),true);
  nodes[perm[0]]={kind:"machine",width:1,rows:[root]};
  let first=BigInt(root.delay),period=first;
  for(let i=1;i<size;i++){
    const from=perm[i-1],to=perm[i],d=id%3===0?2+rand(9):10000+rand(999990001),phase=rand(d);
    const quiet=row(1+rand(8),false),active=row(1+rand(9),true);
    nodes[to]={kind:"machine",width:1,rows:[quiet,active]};
    const write={op:"add",digit:0,value:1+rand(15)},go={op:"goto",value:1};
    const packet=rand(2)?[write,go]:[go,write];
    const port=wires.length;
    for(const action of packet)wires.push({from,to,action,event:"pulse",every:d,phase});
    const at=first+BigInt(d-phase-1)*period;
    period*=BigInt(d);
    first=at+BigInt(active.delay);
    steps.push({at,period,to,port,bias:write.value});
  }
  const payload=nodes.map(()=>rand(16));
  return {spec:{nodes,wires},steps,root,perm,payload,first,period};
}
function iterate(map,x,n){
  const seen=new Map(),path=[];
  while(!seen.has(x)){
    if(n===BigInt(path.length))return x;
    seen.set(x,path.length);path.push(x);x=map(x);
  }
  const head=seen.get(x);
  return path[head+Number((n-BigInt(head))%BigInt(path.length-head))];
}
const transition=r=>x=>(r.matrix[0][0]*x+r.matrix[0][1])%16;
function oracle(g,input,t){
  const out=structuredClone(input);
  out.t+=t;
  const root=out.parts[g.perm[0]];
  root.pulses=root.rounds=t/BigInt(g.root.delay);root.age=Number(t%BigInt(g.root.delay));
  root.x[0]=iterate(transition(g.root),root.x[0],root.rounds);
  for(const {at,period,to,port,bias} of g.steps){
    const [idle,fire]=g.spec.nodes[to].rows;
    const m=BigInt(idle.delay),a=BigInt(fire.delay),z=out.parts[to],f=transition(idle),b=transition(fire);
    if(t<at){
      z.rounds=t/m;z.age=Number(t%m);z.x[0]=iterate(f,z.x[0],z.rounds);
      continue;
    }
    const n=(t-at)/period,r=(t-at)%period;
    out.counts[port]=out.counts[port+1]=n+1n;
    const k=(period-a)/m;
    const anchor=(iterate(f,z.x[0],at/m)+bias)%16;
    const u=iterate(x=>(iterate(f,b(x),k)+bias)%16,anchor,n);
    z.pulses=n;z.rounds=at/m+n*(1n+k);
    if(r<a){
      z.q=1;z.x[0]=u;z.age=Number(r);
    }else{
      z.rounds+=1n+(r-a)/m;z.pulses++;
      z.x[0]=iterate(f,b(u),(r-a)/m);
      z.age=Number((r-a)%m);
    }
  }
  return out;
}
function campaign(seed,n){
  const digest=createHash("sha256");
  const report={seed,n,queries:0,firstHits:0,literal:0,alternate:0,late:0,depths:{},maxPeriodBits:0,maxTimeBits:0,maxSignals:0};
  for(let id=0;id<n;id++){
    const g=draw(seed,id),p=S.compile(g.spec),s=p.initial();
    for(const [i,x] of s.parts.entries())x.x[0]=g.payload[i];
    const law=p.hierarchy(s),meta=law.info();
    assert(meta.accepted&&meta.depth===g.perm.length);
    const r=p.verify(s,law.proof());
    report.depths[meta.depth]=(report.depths[meta.depth]??0)+1;
    report.maxPeriodBits=Math.max(report.maxPeriodBits,g.period.toString(2).length);
    report.maxSignals=Math.max(report.maxSignals,meta.signals);
    const last=g.perm.at(-1),at=g.steps.at(-1).at,w={node:last,event:"pulse"};
    const late=g.first+g.period*((1n<<2033n)+BigInt(id+1))+31n;
    const times=[0n,1n,173n,at-1n,at,g.first-1n,g.first,g.first+1n,g.first+g.period,late];
    digest.update(serialize([g.spec,s])+"\n");
    for(const t of times){
      const ref=oracle(g,s,t),z=law.advance(s,t);
      assert.deepEqual(z.state,ref);
      assert.equal(z.hit,null);
      assert.deepEqual(r.advance(s,t).state,ref);
      if(t<=500n){
        assert.deepEqual(p.direct(s,t).state,ref);
        report.literal++;
      }
      digest.update(serialize([t,ref])+"\n");
      report.queries++;
    }
    assert.equal(law.advance(s,g.first-1n,w).hit,null);
    const hit=law.advance(s,late,w);
    assert.deepEqual(hit.hit,{node:last,event:"pulse",t:g.first,lanes:[]});
    assert.deepEqual(hit.state,oracle(g,s,g.first));
    report.firstHits++;
    const other=structuredClone(s);
    for(const part of other.parts)part.x[0]^=15;
    assert.deepEqual(law.advance(other,late).state,oracle(g,other,late));report.alternate++;
    const result=p.advance(s,late);
    assert.equal(result.work.route,"hierarchy");
    assert.deepEqual(result.state,oracle(g,s,late));report.late++;
    report.maxTimeBits=Math.max(report.maxTimeBits,late.toString(2).length);
  }
  console.log(JSON.stringify({...report,digest:digest.digest("hex")}));
}
module.exports={draw,oracle};
if(require.main===module){
  const n=Number(process.argv[3]??32);
  assert(process.argv[2]&&Number.isInteger(n)&&n>0&&n<=1024);
  campaign(process.argv[2],n);
}
