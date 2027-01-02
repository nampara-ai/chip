"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {hidden,literal,clock}=require("../../axis/lab/campaign.js");
const R=require("../web/residue.js");
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const json=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?v+"n":v);
const hash=x=>createHash("sha256").update(json(x)).digest("hex");
const gcd=(a,b)=>b?gcd(b,a%b):a;
const lcm=(a,b)=>a/gcd(a,b)*b;
const pack=x=>x.reduceRight((u,v)=>2*u+(v&1),0);
const move=(row,x,bias)=>row.matrix.map(r=>x.reduce((a,v,j)=>a+r[j]*v,bias*r[x.length])&3);
function observe(state){
  const observation=structuredClone(state);
  observation.parts[0].x=observation.parts[0].x.map(x=>x&3);
  return {bits:2,observation};
}
function orbit(start,step,bound){
  const path=[],seen=new Map();
  let x=start;
  for(;;){
    const k=x.reduce((a,b)=>4*a+b,0);
    if(seen.has(k)){
      const offset=seen.get(k),period=path.length-offset;
      assert(offset<=2*(x.length+1)&&period<=bound);
      const at=t=>path[t<BigInt(offset)?Number(t):offset+Number((t-BigInt(offset))%BigInt(period))];
      return {at,period};
    }
    assert(path.length<bound+2*(x.length+1));
    seen.set(k,path.length);
    path.push(x);
    x=step(x);
  }
}
function paritySum(table,wire,span,period,end,lead){
  const {first,count,step,digit,response}=wire;
  if(!count)return 0;
  const cycle=span/gcd(step,span),rest=Number(count%BigInt(cycle));
  const odd=(count/BigInt(cycle))&1n;
  const begin=odd?rest:0,limit=odd?cycle:rest;
  let k=Number((first-lead)%BigInt(span));
  let h=Number((end-first-lead)%BigInt(period));
  k=(k+begin*step)%span;
  h=(h+period-begin*step%period)%period;
  const ds=step%span,dp=step%period,offset=Number(lead);
  let out=0;
  for(let u=begin;u<limit;u++){
    out^=-((table[k+offset]>>digit)&1)&response[h];
    k+=ds;
    if(k>=span)k-=span;
    h-=dp;
    if(h<0)h+=period;
  }
  return out;
}
function impulses({nodes:[{rows,width:n}],wires},x,pulses,N){
  const lap=(v,bias)=>rows.reduce((a,r)=>move(r,a,bias),v);
  const lead=BigInt(2*(n+1));
  const base=orbit(x,v=>lap(v,1),4<<n),out=base.at(N).slice();
  const transfer=Uint16Array.from({length:1<<n},(_,u)=>pack(lap(list(n,j=>(u>>j)&1),0)));
  let period=1;
  const streams=wires.map(({every:step,action:{digit,value},phase})=>{
    assert(step>lead&&value%2===1);
    const unit=list(n,j=>+(j===digit));
    const H=orbit(unit,v=>lap(v,0),2<<n);
    let y=1<<digit;
    for(let j=0;j<n;j++)y=transfer[y];
    let z=transfer[y],length=1;
    while(y!==z){
      z=transfer[z];
      assert(++length<=1<<n);
    }
    period=lcm(period,length);
    assert(period<=1<<n);
    const d=BigInt(step),a=d-(pulses+BigInt(phase))%d;
    const first=a<lead?a+d:a;
    const count=N<lead+first?0n:(N-lead-first)/d+1n;
    const edge=[];
    if(a<lead&&a<=N)edge.push(a);
    if(a<=N){
      const last=N-(N-a)%d;
      if(last>=lead&&last>N-lead)edge.push(last);
    }
    function shock(t){
      const b=value+2*base.at(t)[digit],h=H.at(N-t);
      for(let j=0;j<n;j++)out[j]=(out[j]+b*h[j])&3;
    }
    edge.forEach(shock);
    const cycle=lcm(base.period,H.period);
    assert(cycle<=4<<n);
    const take=count%BigInt(4*cycle/gcd(step,cycle));
    for(let k=0n;k<take;k++)shock(first+k*d);
    return {step,a,first,count,digit,edge,H};
  });
  for(const w of streams)w.response=Uint16Array.from({length:period},(_,i)=>pack(w.H.at(lead+BigInt(i))));
  const spans=streams.map(w=>2*lcm(period,w.step));
  const size=Math.max(...spans)+Number(lead);
  const table=new Uint16Array(N<size?Number(N)+1:size);
  let corrections=0;
  for(const [j,src] of streams.entries()){
    const span=spans[j],limit=Math.min(table.length,span+Number(lead));
    let due=Number(src.a),y=0;
    for(let i=1;i<limit;i++){
      table[i]=y=transfer[y];
      if(i===due){
        y^=1<<src.digit;
        due+=src.step;
      }
    }
    for(const w of streams){
      for(const t of w.edge){
        const k=t<lead?Number(t):Number(lead+(t-lead)%BigInt(span));
        if((table[k]>>w.digit)&1)corrections^=pack(w.H.at(N-t));
      }
      corrections^=paritySum(table,w,span,period,N,lead);
    }
  }
  return out.map((v,i)=>v^(((corrections>>i)&1)<<1));
}
function oracle(spec,s,dt){
  const result=observe(s),state=result.observation,p=state.parts[0];
  const {rows}=spec.nodes[0],cycle=BigInt(rows.reduce((t,r)=>t+r.delay,0));
  state.t+=dt;
  let left=dt+BigInt(p.age);
  while(left>=rows[p.q].delay){
    const row=rows[p.q];
    left-=BigInt(row.delay);
    p.x=move(row,p.x,1);
    p.q=row.next;
    p.rounds++;
    if(!row.emit)continue;
    p.pulses++;
    const N=left/cycle;
    for(const [i,w] of spec.wires.entries()){
      const d=BigInt(w.every),phase=(p.pulses+BigInt(w.phase))%d;
      if(!phase){
        state.counts[i]++;
        p.x[w.action.digit]^=w.action.value&3;
      }
      state.counts[i]+=(phase+N)/d;
    }
    if(N)p.x=impulses(spec,p.x,p.pulses,N);
    p.rounds+=N*BigInt(rows.length);
    p.pulses+=N;
    left%=cycle;
  }
  p.age=Number(left);
  return result;
}
function exercise(seed,row,archive){
  const c=hidden(seed,row.index),{spec,start,wide}=c;
  const {width,rows}=spec.nodes[0];
  assert.equal(c.kind,"connected");
  assert.equal(spec.nodes.length,1);
  assert(width<=12&&rows.length<=3&&rows.every((r,i)=>r.emit===(i===rows.length-1)&&r.next===(i+1)%rows.length));
  assert(spec.wires.length<=6&&spec.wires.every(w=>w.every<=2800&&w.from===0&&w.to===0&&w.event==="pulse"&&w.action.op==="xor"&&w.action.value%2));
  assert.equal(new Set(spec.wires.map(w=>w.action.digit)).size,spec.wires.length);
  Object.assign(row,{input:hash(c),width,periods:c.moduli,deadlineBits:wide.toString(2).length});
  if(archive){
    assert.equal(archive.seed,seed);
    const old=archive.rows[row.index];
    assert.equal(old.input,row.input);
    assert.equal(old.accepted,false);
    assert.equal(old.reason,"tape limit");
    row.previous=old.reason;
  }
  const ledger=createHash("sha256"),p=R.compile(structuredClone(spec));
  const full=p.feedback(start);
  row.full=full.cost().accepted;
  row.reason=full.cost().reason;
  const {arrival}=clock(c),tie=arrival(c.tie),sample=arrival(4*Math.max(...c.moduli)+c.tie);
  const edited=structuredClone(start),part=edited.parts[0];
  part.x[spec.wires[0].action.digit]^=1;
  part.x[spec.wires[1].action.digit]^=12;
  part.pulses+=3n;
  for(const s of [start,edited]){
    const build=s===start||Math.max(...c.moduli)<100;
    const law=build?p.project(structuredClone(s)):null;
    if(build){
      assert.equal(law.accepted,true);
      row.builds++;
    }
    const checks=s===start?[0n,tie-1n,tie,tie+1n,sample,wide]:build?[sample,wide]:[sample];
    for(const t of checks){
      const answer=oracle(spec,s,t);
      if(t<=5000n){
        assert.deepEqual(observe(literal(spec,s,t).state),answer);
        row.literal++;
      }
      if(t!==wide){
        const native=p.native(structuredClone(s),t);
        assert.equal(native.work.skipped,0n);
        assert.deepEqual(observe(native.state),answer);
        if(row.full&&s===start)assert.deepEqual(full.advance(s,t).state,native.state);
        row.native++;
      }
      if(build){
        assert.deepEqual(law.advance(t),answer);
        row.projections++;
        if(t===wide)row.giant++;
      }
      ledger.update(json([s,t,answer]));
    }
  }
  row.digest=ledger.digest("hex");
  assert.equal(hash(c),row.input);
}
function run(fresh){
  const prior=(name,file="SEED")=>readFileSync(join(__dirname,"../../",name,"evidence",file),"utf8").trim();
  const panels=Object.entries({axis:prior("axis"),spectrum:prior("spectrum"),fresh}).map(([name,seed])=>{
    const archive=name==="fresh"?null:JSON.parse(prior(name,"campaign.json"));
    const rows=list(8,i=>{
      const row={index:40+i,builds:0,literal:0,native:0,projections:0,giant:0};
      try{exercise(seed,row,archive)}
      catch(e){row.failure=String(e.stack).slice(0,800)}
      return row;
    });
    return {name,seed,rows};
  });
  const rows=panels.flatMap(p=>p.rows),failed=rows.filter(r=>r.failure).length;
  const totals=Object.fromEntries(["builds","literal","native","projections","giant"].map(k=>[k,rows.reduce((s,r)=>s+r[k],0)]));
  console.log(json({bits:2,graphs:rows.length,failed,...totals,panels}));
  if(failed)process.exitCode=1;
}
if(require.main===module){
  assert.equal(process.argv.length,3);
  assert.match(process.argv[2],/^[0-9a-f]{32}$/);
  run(process.argv[2]);
}
module.exports={oracle};
