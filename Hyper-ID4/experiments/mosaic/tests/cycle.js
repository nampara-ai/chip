"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {compile}=require("../web/mosaic.js");
const encode=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
const opts={stride:1n,attempts:256};
const pulse=(from,to,action,every=1,phase=0)=>({from,to,event:"pulse",action,every,phase});
const add=(value,digit=0)=>({op:"add",digit,value});
const row=(delay,matrix,emit=true,next=0)=>({delay,matrix,emit,next});
const unit=(delay,value,emit=true)=>({kind:"machine",width:1,rows:[row(delay,[[1,value]],emit)]});
function graph(seed,index){
  let pos=32,k=0,bytes;
  const r=n=>{
    if(pos===32){
      bytes=createHash("sha256").update(JSON.stringify(["mosaic-cycle-1",seed,index,k++])).digest();
      pos=0;
    }
    return bytes[pos++]%n;
  };
  const n=2+r(3),nodes=[],wires=[];
  for(let i=0;i<n;i++){
    const width=1+r(3),matrix=()=>Array.from({length:width},()=>Array.from({length:width+1},()=>r(16)));
    nodes.push({kind:"machine",width,rows:[
      row(1+r(3),matrix(),!!r(2),1),row(1+r(4),matrix(),true,1)]});
  }
  for(let i=0;i<n;i++){
    const next=(i+1)%n,every=1+r(2),digit=r(nodes[next].width);
    const a=r(2)?add(1+r(15),digit):{op:"xor",digit,value:[7,8,15][r(3)]};
    wires.push(pulse(i,next,a,every,r(every)));
  }
  if(index%3===1){
    wires.push(pulse(0,1,{op:"goto",value:1},2,r(2)));
    wires.push(pulse(1,0,{op:"goto",value:1},2,r(2)));
  }
  if(index%3===2){
    nodes.push({kind:"cell",config:{period:3,phase:r(3),lanes:[{period:2,phase:r(2),capacity:1+r(3)}]}});
    wires.push(pulse(0,n,{op:"deliver",lane:0}));
    wires.push({from:n,event:"shipped",to:0,action:{op:"goto",value:1}});
    wires.push({from:n,event:"blocked",to:1,action:add(1+r(15))});
  }
  nodes.push(unit(2+r(3),r(16),false));
  const spec={nodes,wires},plan=compile(spec),s=plan.initial();
  s.t=(1n<<BigInt(66+r(141)))+BigInt(r(97));
  for(let i=0;i<n;i++){
    const x=s.parts[i];
    x.age=r(nodes[i].rows[0].delay);x.x=x.x.map(()=>r(16));
    x.pulses=(1n<<96n)+BigInt(r(11));x.rounds=x.pulses+BigInt(r(11));
  }
  s.counts=s.counts.map(()=>BigInt(r(16)));s.clocks=1n<<129n;s.calls=1n<<120n;
  return {spec,s,plan};
}
function example(){
  const nodes=[unit(2,5),unit(3,9),{kind:"cell",config:{period:3,lanes:[{period:2,capacity:2}]}},unit(2,3,false)];
  const wires=[pulse(0,1,add(7),2,1),pulse(1,0,add(4)),pulse(0,2,{op:"deliver",lane:0}),
    {from:2,event:"shipped",to:0,action:{op:"goto",value:0}}];
  return {nodes,wires};
}
function orbit(plan,s,dt){
  const key=x=>encode([x.t%6n,x.parts[0].pulses%2n,x.parts.map(p=>p.x?[p.q,p.age,p.x]:
    [p.q,p.turn,p.bus,p.enabled,p.packing])]);
  let state=structuredClone(s);
  const seen=new Map(),end=s.t+dt;
  while(!seen.has(key(state))){
    assert(seen.size<4096);
    seen.set(key(state),state);
    state=plan.direct(state,1n).state;
  }
  const prev=seen.get(key(state)),period=state.t-prev.t,copies=(end-state.t)/period;
  const extend=(x,y)=>y+copies*(y-x);
  for(const field of ["t","calls","clocks"])state[field]=extend(prev[field],state[field]);
  state.counts=state.counts.map((v,i)=>extend(prev.counts[i],v));
  for(const [i,p] of state.parts.entries()){
    const a=prev.parts[i];
    if(p.x){
      for(const field of ["rounds","pulses"])p[field]=extend(a[field],p[field]);
    }else{
      p.idle=extend(a.idle,p.idle);
      for(const field of ["shipped","blocked"])p[field]=p[field].map((v,j)=>extend(a[field][j],v));
    }
  }
  return {state:plan.direct(state,end-state.t).state,period,lead:prev.t-s.t};
}
function campaign(seed="development",n=32){
  assert(typeof seed==="string"&&seed.length&&Number.isInteger(n)&&n>0&&n<=4096);
  const stats={seed,n,found:0,declined:0,literal:0,folds:0,stops:0,mutants:0,refusals:0,steps:0};
  const hash=createHash("sha256"),record=x=>hash.update(encode(x)+"\n");
  function compare(plan,runner,s,t,w=null){
    const prior=structuredClone(s),a=runner.advance(s,t,w),b=plan.direct(s,t,w);
    assert.deepEqual(s,prior);assert.deepEqual(a.state,b.state);assert.deepEqual(a.hit,b.hit);
    assert.equal(b.state.clocks-s.clocks,BigInt(b.work.steps));
    record([s,t,w,b.state,b.hit]);
    stats.literal++;stats.steps+=b.work.steps;
    if(a.work.copies)stats.folds++;
    if(a.hit)stats.stops++;
    return a;
  }
  for(let i=0;i<n;i++){
    try{
      const {plan,s,spec}=graph(seed,i),claim=plan.discover(s,opts);
      record([i,spec,s,claim]);
      if(!claim){stats.declined++;compare(plan,plan,s,256n);continue}
      stats.found++;
      const runner=plan.certify(s,claim),{lead,span}=claim;
      const dt=lead+span*4n+span-1n;
      const first=compare(plan,runner,s,dt);
      assert.equal(first.work.copies,4n);
      assert.equal(first.work.represented,4n*span);
      const other=plan.edit(s,0,add(7));
      other.parts[0].rounds+=123n;other.counts[0]+=1000n;
      const silent={node:spec.nodes.length-1,event:"pulse"};
      const alt=compare(plan,runner,other,dt,silent);
      assert.equal(alt.work.copies,4n);assert.equal(alt.hit,null);
      assert(alt.work.watchProbe);
      compare(plan,runner,s,dt,{node:0,event:"pulse"});
      if(i%3===2)compare(plan,runner,s,dt,{node:spec.nodes.length-2,event:"blocked"});
      const short=compare(plan,runner,s,lead+2n*span-1n);
      assert(!short.work.copies);
      const drift=plan.edit(s,0,{op:"goto",value:1});
      assert(!compare(plan,runner,drift,dt).work.copies);
      const cut=lead+span+span/2n,a=runner.advance(s,cut),b=runner.advance(a.state,dt-cut);
      assert.deepEqual(b.state,first.state);
    }catch(e){console.error(encode({seed,index:i}));throw e}
  }
  const spec=example(),plan=compile(spec),s=plan.initial();
  s.parts[0].x[0]=8;s.parts[1].x[0]=12;
  const claim=plan.discover(s,opts),runner=plan.certify(s,claim);
  for(const mutate of [
    c=>c.calls++,c=>c.clocks++,c=>c.counts[0]++,c=>c.effects[0].matrix[0][0]^=1,
    c=>c.effects[1].matrix[0][1]^=1,c=>c.effects[0].rounds++,c=>c.effects[1].pulses++,
    c=>c.effects[2].bus^=1,c=>c.effects[2].shipped[0]++,c=>c.effects[2].blocked[0]++,
    c=>c.effects[2].idle++,c=>c.program.nodes[0].rows[0].matrix[0][0]^=1,
    c=>c.program.wires[0].phase^=1,c=>c.program.wires[0].to=0,c=>c.guard[0][0]++,
    c=>c.entry[1][1]++,c=>c.span=0n,c=>c.span++,c=>c.lead=-1n
  ]){
    const altered=structuredClone(claim);mutate(altered);
    assert.throws(()=>plan.certify(s,altered));
    stats.mutants++;
  }
  const changed=structuredClone(spec);
  changed.wires[0].action.value^=1;
  assert.throws(()=>compile(changed).certify(s,claim));stats.mutants++;
  const refused=structuredClone(spec);
  refused.wires[0].action={op:"xor",digit:0,value:1};
  const nonlinear=compile(refused);
  assert.equal(nonlinear.discover(s,opts),null);
  assert.throws(()=>nonlinear.certify(s,claim));
  compare(nonlinear,nonlinear,s,123n);
  assert.equal(plan.discover(s,{stride:1n,attempts:1}),null);
  assert.equal(plan.discover(s,{stride:100000n,attempts:256}),null);
  stats.refusals+=3;
  const shifted=structuredClone(s);shifted.parts[0].pulses++;shifted.parts[0].rounds++;
  assert(!compare(plan,runner,shifted,121n).work.copies);
  const gated=plan.edit(s,2,{op:"feed",lane:0,value:false});
  assert(!compare(plan,runner,gated,145n).work.copies);
  const dt=(1n<<4000n)+893n,independent=orbit(plan,s,dt);
  const result=runner.advance(s,dt,{node:3,event:"pulse"});
  assert.deepEqual(result.state,independent.state);assert.equal(result.hit,null);
  assert.equal(result.work.copies,(dt-claim.lead)/claim.span);
  const hit=runner.advance(s,dt,{node:2,event:"shipped"});
  assert(hit.hit);
  const bounded=plan.direct(s,hit.hit.t-s.t,{node:2,event:"shipped"});
  assert.deepEqual(hit.state,bounded.state);assert.deepEqual(hit.hit,bounded.hit);
  const overflow=structuredClone(s);overflow.parts[2].shipped[0]=(1n<<4096n)-1n;
  assert.throws(()=>runner.advance(overflow,dt),RangeError);
  record([spec,s,claim,independent,hit.state,hit.hit]);
  return {...stats,orbitLead:Number(independent.lead),orbitPeriod:Number(independent.period),
    controlPeriod:Number(claim.span),wideBits:dt.toString(2).length,sha256:hash.digest("hex")};
}
if(require.main===module)console.log(JSON.stringify(campaign(process.argv[2],Number(process.argv[3]??32))));
module.exports=Object.freeze({campaign,graph});
