"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const hash=x=>createHash("sha256").update(JSON.stringify(x,(_,v)=>typeof v==="bigint"?v+"n":v)).digest("hex");
const gcd=(a,b)=>b?gcd(b,a%b):a;
const lcm=(a,b)=>a/gcd(a,b)*b;
const read=({state,hit})=>({state,hit});

function generate(key,index,scaled=false){
  let serial=0;
  const pick=n=>createHash("sha256").update(["grid",key,index,serial++].join("|")).digest().readUInt32BE(0)%n;
  const odd=()=>1+2*pick(8);
  const node=(delay,matrix=[])=>({kind:"machine",width:matrix.length,rows:[{delay,emit:true,matrix,next:0}]});
  const part=(age,x=[])=>{
    const pulses=(1n<<BigInt(61+pick(140)))+BigInt(pick(10000));
    return {q:0,age,x,pulses,rounds:pulses+BigInt(100+pick(10000))};
  };
  const delta=(index%4<2?1:-1)*(1+pick(5));
  let D=30000000+pick(130000000);
  if(scaled)D=61;
  while(gcd(D,Math.abs(delta))!==1)D++;
  const B=D+delta,first=1+pick(Math.min(D,B));
  const age=index%3===0?D-first:pick(D);
  const sizes=list(1+index%2,i=>1+((i+Math.floor(index/2))%2));
  const width=sizes.reduce((a,b)=>a+b,1+pick(3));
  const available=list(width,i=>i);
  const blocks=sizes.map(n=>list(n,()=>available.splice(pick(available.length),1)[0]));
  const matrix=list(width,()=>Array(width+1).fill(0));
  for(const ids of blocks)for(const i of ids){
    for(const j of ids)matrix[i][j]=i===j?pick(16):odd();
    matrix[i][width]=pick(16);
  }
  for(const i of available){
    for(const ids of blocks)for(const j of ids)matrix[i][j]=odd();
    matrix[i][i]=1;
    matrix[i][width]=pick(16);
  }
  const parts=[part(age,list(width,()=>pick(16)))],nodes=[node(D,matrix)],wires=[];
  const divs=[[2,3],[2,4],[2,5],[3,4],[3,2],[4,3],[5,2],[4,2]];
  const divisors=divs[index%divs.length];
  for(const [k,ids] of blocks.entries()){
    const [a,b]=k?divisors.slice().reverse():divisors;
    const digit=ids[0];
    const emit=(every,offset,op,value,target=digit)=>{
      const from=nodes.length,src=part(B-first);
      const phase=every-1-Number((src.pulses+BigInt(offset))%BigInt(every));
      parts.push(src);nodes.push(node(B));
      wires.push({from,to:0,event:"pulse",every,phase,action:{op,value,digit:target}});
    };
    emit(1,0,"xor",1+8*pick(2));
    emit(a,0,"add",odd());
    if(pick(2))wires.splice(-2,2,wires.at(-1),wires.at(-2));
    const offset=1+pick(b-1);
    if(ids.length===1&&(k+index)%3===0)emit(b,offset,"set",pick(16));
    else emit(b,offset,"xor",2+pick(6)+8*pick(2),ids.at(-1));
  }
  const start={parts,t:(1n<<203n)+BigInt(pick(10000)),clocks:7n,calls:5n,
    counts:wires.map(()=>BigInt(pick(5000)))};
  return {spec:{nodes,wires},blocks,accumulators:available,start};
}

function runTable(g,ids){
  const {start,spec:{nodes,wires}}=g,row=nodes[0].rows[0],D=row.delay,B=nodes[1].rows[0].delay;
  const delta=B-D,f=B-start.parts[1].age,a=start.parts[0].age+f;
  const active=wires.filter(w=>ids.includes(w.action.digit));
  const P=active.reduce((p,w)=>lcm(p,w.every),1),N=P*D;
  const actions=list(P,r=>active.filter(w=>{
    const k=start.parts[w.from].pulses+BigInt(1+r+w.phase);
    return k%BigInt(w.every)===0n;
  }).map(w=>w.action));
  const L=16**ids.length;
  const pack=(x,s,t)=>x|((s&15)<<8)|((t&15)<<16);
  const append=(a,b)=>(b&255)|((a+b-(a&255))&0xf0f00);
  const sample=(u,j)=>(u>>>(8+8*j))&15;
  const coords=z=>ids.map((_,j)=>(z>>>(4*j))&15);
  const encode=x=>x[0]+16*(x[1]??0);
  const rows=list(L,z=>{
    const x=coords(z);
    const y=ids.map(i=>{
      const r=row.matrix[i];
      return ids.reduce((s,j,k)=>s+r[j]*x[k],r.at(-1))&15;
    });
    return pack(encode(y),x[0],x[1]??0);
  });
  const lookup=(gap,phase)=>Uint32Array.from(list(L,z=>{
    for(let i=0;i<gap;i++)z=append(z,rows[z&255]);
    const x=coords(z);
    for(const {op,digit,value} of actions[phase]){
      const k=ids.indexOf(digit);
      if(op==="set")x[k]=value;
      else if(op==="xor")x[k]^=value;
      else x[k]=(x[k]+value)&15;
    }
    return (z&~255)|encode(x);
  }));
  const regular=[list(P,p=>lookup(1,p))],rare=list(P,p=>lookup(delta>0?2:0,p));
  for(let len=1;2*len<=N;len*=2){
    const half=regular.at(-1);
    regular.push(half.map((table,p)=>{
      const b=half[(p+len)%P];
      return table.map(z=>append(z,b[z&255]));
    }));
  }
  const firstRows=Math.floor(a/D);
  const changes=list(Math.abs(delta)*P,i=>delta>0?
    Math.ceil(((firstRows+i+1)*D-a)/delta):Math.floor((a-(firstRows-i)*D)/(-delta))+1);
  assert(changes[0]>=1&&changes.at(-1)<=N);
  function interval(z,n){
    let j=1;
    for(const stop of changes.concat(N+1)){
      let steps=Math.min(stop,n+1)-j;
      for(let k=0;steps;k++,steps=Math.floor(steps/2))if(steps%2){
        z=append(z,regular[k][j%P][z&255]);
        j+=2**k;
      }
      if(stop>n)break;
      z=append(z,rare[j%P][z&255]);
      j++;
    }
    return z;
  }
  const begin=encode(ids.map(j=>start.parts[0].x[j]));
  const first=lookup(firstRows,0)[begin],seen=new Map(),path=[];
  let z=first;
  while(!seen.has(z&255)){
    seen.set(z&255,path.length);
    path.push(z);
    z=interval(z,N);
  }
  const head=seen.get(z&255),len=BigInt(path.length-head);
  function evaluate(dt){
    let u=begin;
    if(dt<BigInt(f)){
      const count=Number((dt+BigInt(start.parts[0].age))/BigInt(D));
      for(let j=0;j<count;j++)u=append(u,rows[u&255]);
    }else{
      const n=(dt-BigInt(f))/BigInt(B),laps=n/BigInt(N);
      if(laps<BigInt(path.length))u=path[Number(laps)];
      else{
        const t=laps-BigInt(head),r=Number(t%len),q=Number(t/len%16n);
        const extra=j=>q*(sample(z,j)-sample(path[head],j));
        u=append(pack(0,extra(0),extra(1)),path[head+r]);
      }
      u=interval(u,Number(n%BigInt(N)));
      const end=(dt+BigInt(start.parts[0].age))/BigInt(D);
      const last=(BigInt(a)+n*BigInt(B))/BigInt(D);
      for(let j=last;j<end;j++)u=append(u,rows[u&255]);
    }
    return {x:coords(u),s:ids.map((_,j)=>sample(u,j))};
  }
  return evaluate;
}

function reference(g){
  const {nodes,wires}=g.spec,{start}=g;
  const tables=g.blocks.map(ids=>runTable(g,ids));
  return function answer(dt,watch){
    const state=structuredClone(start);
    const first=watch&&BigInt(nodes[watch.node].rows[0].delay-start.parts[watch.node].age);
    const hit=watch&&first<=dt?{...watch,lanes:[],t:state.t+first}:null;
    const t=hit?first:dt;
    state.t+=t;
    for(const [i,x] of state.parts.entries()){
      const d=BigInt(nodes[i].rows[0].delay),u=t+BigInt(x.age);
      x.age=Number(u%d);x.pulses+=u/d;x.rounds+=u/d;
    }
    for(const [i,w] of wires.entries()){
      const count=p=>(p.parts[w.from].pulses+BigInt(w.phase))/BigInt(w.every);
      state.counts[i]+=count(state)-count(start);
    }
    const x=state.parts[0].x,sums=Array(x.length).fill(0);
    for(const [j,ids] of g.blocks.entries()){
      const block=tables[j](t);
      ids.forEach((id,k)=>{x[id]=block.x[k];sums[id]=block.s[k]});
    }
    const n=Number((state.parts[0].rounds-start.parts[0].rounds)%16n);
    for(const i of g.accumulators){
      const m=nodes[0].rows[0].matrix[i];
      x[i]=(x[i]+n*m.at(-1)+sums.reduce((a,v,j)=>a+v*m[j],0))&15;
    }
    return {state,hit};
  };
}
const oracle=(g,dt,watch)=>reference(g)(dt,watch);
module.exports={generate,oracle,reference};

function campaign(key){
  assert.match(key,/^[a-f0-9]{32}$/);
  const engines={Invariant:require("../../invariant/web/invariant.js"),Batch:require("../../invariant/batch/compose.js"),
    Concord:require("../web/concord.js")};
  const metrics=Object.fromEntries(Object.keys(engines).map(k=>[k,{accepted:0,checks:0}]));
  const total={native:0,scaled:0,reversals:0,mutants:0,guard:0,split:0,signal:0,words:0,session:0};
  const records=list(24,index=>{
    const g=generate(key,index),{start,spec:{nodes,wires}}=g,answer=reference(g);
    const D=nodes[0].rows[0].delay,B=nodes[1].rows[0].delay,f=BigInt(B-start.parts[1].age);
    const P=wires.reduce((p,w)=>lcm(p,w.every),1);
    const record={index,hash:hash(g),D,B,P,width:nodes[0].width};
    const boundary=f+BigInt(B)*BigInt(D*P)*((1n<<637n)+17n);
    const near=1000000000n,far=10n**18n,deep=(1n<<3072n)+331n;
    const completed=j=>(BigInt(start.parts[0].age)+f+j*BigInt(B))/BigInt(D);
    let lo=0n,hi=BigInt(D);
    while(lo+1n<hi){
      const mid=(lo+hi)/2n;
      if(completed(mid)-mid===completed(0n))lo=mid;
      else hi=mid;
    }
    const change=f+hi*BigInt(B);
    const queries=[0n,200003n,f-1n,f,f+1n,near,far,deep,boundary-1n,boundary,boundary+1n,
      (1n<<4096n)-1n-start.t,change-BigInt(B),change-1n,change,change+1n].map(t=>[t]);
    for(const node of [0,1]){
      const tick=BigInt(nodes[node].rows[0].delay-start.parts[node].age),watch={node,event:"pulse"};
      queries.push([tick-1n,watch],[tick,watch],[far,watch]);
    }
    const expected=queries.map(args=>answer(...args));
    const rounds=i=>expected[i].state.parts[0].rounds;
    assert.equal(rounds(14)-rounds(12),B>D?2n:0n);
    const plans=Object.fromEntries(Object.entries(engines).map(([k,e])=>[k,e.compile(g.spec)]));
    function direct(p,s,[dt,w],ref){
      const r=p.native(s,dt,w);
      assert.equal(r.work.skipped,0n);
      assert.deepEqual(read(r),ref);
      total.native++;
    }
    for(const [j,args] of queries.entries())if(args[0]<=near)direct(plans.Invariant,start,args,expected[j]);
    const reduced=generate(key,index,true),dt=4100039n,reducedResult=oracle(reduced,dt);
    direct(engines.Invariant.compile(reduced.spec),reduced.start,[dt],reducedResult);
    total.scaled++;
    const swapped=structuredClone(g),rev=swapped.spec.wires;
    [rev[0],rev[1]]=[rev[1],rev[0]];
    const reversed=oracle(swapped,f),norm=structuredClone(expected[3]);
    const d=g.blocks[0][0],x=norm.state.parts[0].x,y=reversed.state.parts[0].x;
    assert([2,14].includes((x[d]-y[d])&15));
    x[d]=y[d];
    assert.deepEqual(norm,reversed);
    direct(engines.Invariant.compile(swapped.spec),swapped.start,[f],reversed);
    total.reversals++;
    for(const [k,p] of Object.entries(plans)){
      const law=p.feedback(start),cost=law.cost();
      if(!cost.accepted){
        assert.equal(law.proof(),null);
        record[k]={refusal:cost.reason};
        continue;
      }
      const info=law.info().local[0];
      metrics[k].accepted++;
      record[k]=info.type;
      const checked=k==="Concord"?p.verifyFeedback(start,law.proof()):law;
      for(const [j,args] of queries.entries()){
        const r=checked.advance(start,...args);
        assert.equal(r.work.route,"feedback");
        assert.deepEqual(read(r),expected[j]);
        metrics[k].checks++;
      }
      if(k!=="Concord")continue;
      if(info.type==="Signal"){
        assert.equal(info.groups,g.blocks.length);
        assert.equal(info.words,g.blocks.length);
        record.sizes=info.sizes;
        total.signal++;
        total.words+=info.words;
        const groups=law.proof().inner.receivers[0].groups;
        const words=groups.filter(r=>r.word);
        assert.equal(words.length,info.words);
        for(const {word} of words)assert.deepEqual(word,
          {first:f,stride:BigInt(B),phases:P,interval:BigInt(lcm(P,D))});
        for(const field of ["first","stride","phases","interval"]){
          const claim=law.proof();
          claim.inner.receivers[0].groups.find(r=>r.word).word[field]++;
          assert.throws(()=>p.verifyFeedback(start,claim),RangeError);
          total.mutants++;
        }
      }
      const shifted=structuredClone(start);
      shifted.parts[wires[2].from].pulses++;
      assert(!checked.matches(shifted));
      assert.throws(()=>p.verifyFeedback(shifted,law.proof()),RangeError);
      total.guard++;
      assert.throws(()=>engines.Concord.compile(swapped.spec).verifyFeedback(start,law.proof()),RangeError);
      total.mutants++;
      const session=p.session();
      for(const [j,args] of queries.entries()){
        assert.deepEqual(read(session.advance(start,...args)),expected[j]);
        total.session++;
      }
      const cut=answer(f+1n).state;
      assert.deepEqual(read(session.advance(cut,deep-f-1n)),expected[7]);
      total.split++;
    }
    assert.equal(record.hash,hash(g));
    record.answers=hash([expected,reduced,reducedResult,reversed]);
    return record;
  });
  return {key,metrics,total,records};
}
if(require.main===module)console.log(JSON.stringify(campaign(process.argv[2])));
