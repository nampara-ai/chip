"use strict";
const assert=require("node:assert/strict");
const S=require("../web/strata.js");
const {returnLaw}=require("../web/return.js");
const {factory}=require("../../mosaic/app/scenarios.js");
const machine=(d,a=1,b=1)=>({kind:"machine",width:1,rows:[{next:0,delay:d,emit:true,matrix:[[a,b]]}]});
const wire=(from,to,action,every=1,phase=0)=>({from,to,event:"pulse",action,every,phase});
const inc=value=>({op:"add",digit:0,value});
const go={op:"goto",value:0};
const cases={checks:0,cached:0,wide:0,refusals:0};
const equal=(x,y)=>{
  assert.deepEqual(x.state,y.state);
  assert.deepEqual(x.hit,y.hit);
  cases.checks++;
};
function cache(){
  const p=S.compile({nodes:[machine(1,3,0),machine(2,1,0)],wires:[wire(0,1,go,5),wire(0,1,inc(4),3)]});
  const s=p.initial(),big=1n<<1301n;
  const a=p.session({profiles:2});
  for(const t of [1025n,2048n,4097n,5000n]){
    const r=a.advance(s,t);
    equal(r,p.direct(s,t));
    if(r.work.reused)cases.cached++;
  }
  assert(cases.cached>=2);
  const z=structuredClone(s);z.t=big;z.parts[0].rounds=z.parts[0].pulses=45n;
  z.calls=big;z.clocks=2n*big;z.counts.fill(91n);
  const reused=a.advance(z,7999n);
  assert(reused.work.reused);
  equal(reused,p.direct(z,7999n));
  const alt=p.edit(z,0,inc(1));
  const altResult=a.advance(alt,1251n);
  assert(!altResult.work.reused);
  equal(altResult,p.direct(alt,1251n));
  equal(a.advance(z,9990n,{node:1,event:"pulse"}),p.direct(z,9990n,{node:1,event:"pulse"}));
  z.parts[0].pulses--;
  equal(a.advance(z,1401n),p.direct(z,1401n));
  for(let i=0;i<10;i++){
    z.parts[0].pulses--;
    equal(a.advance(z,1500n),p.native(z,1500n));
  }
  assert.equal(a.info().profiles,2);
  assert.equal(returnLaw(p,p.program,s,0n,1n),null);
  const spec={nodes:[{kind:"cell",config:{period:2,lanes:[{period:3,capacity:1}]}},machine(1)],wires:[]};
  const q=S.compile(spec),v=q.initial();
  const y=q.orbit(v,3000n);
  const proof=returnLaw(q,q.program,v,y.work.lead,y.work.period);
  assert(proof);
  const w=structuredClone(v);w.parts[0].bus^=8;
  assert(!proof.eligible(w,1000n));
  w.parts[0].bus^=8;
  assert(proof.eligible(w,1000n));
  equal(proof.advance(w,1000n),q.direct(w,1000n));
  for(const mutate of [x=>x.t++,x=>x.parts[0].packing=false,x=>x.parts[0].q[0]++,
    x=>x.parts[0].enabled[0]=false,x=>x.parts[1].x[0]++ ]){
    const changed=structuredClone(w);mutate(changed);
    assert.throws(()=>proof.advance(changed,1000n));cases.refusals++;
  }
}
function wide(){
  const b=1n<<3000n;
  const n=machine(1,1,3);
  const p=S.compile({nodes:[n],wires:[wire(0,0,{op:"xor",digit:0,value:1})]});
  const s=p.initial();
  for(const t of [b,b+1n,b+7n]){
    const a=p.advance(s,t),r=p.orbit(s,t);
    assert.equal(a.work.route,"orbit");
    equal(a,r);assert.equal(a.state.parts[0].x[0],Number((2n*t)%16n));
    assert.equal(a.state.counts[0],t);cases.wide++;
  }
  assert.equal(p.info().declined,1);
  equal(p.orbit(s,b,{node:0,event:"pulse"}),p.direct(s,1n,{node:0,event:"pulse"}));
  const q=S.compile({nodes:[machine(2),machine(7)],wires:[wire(0,1,inc(6),7,5)]});
  const z=q.initial(),x=q.advance(z,b);
  assert.equal(x.work.route,"mosaic");
  equal(x,q.orbit(z,b));
  const a=S.compile(factory().spec),initial=a.initial();
  equal(a.advance(initial,40n),a.direct(initial,40n));
  assert.equal(a.info().routes.native,1);
  for(const options of [{uses:0},{attempts:4097},{profiles:0},{profiles:1.5},{other:true}]){
    assert.throws(()=>a.session(options));cases.refusals++;
  }
}
function origins(){
  const n=machine(40);
  n.rows[0].next=1;
  n.rows.push({next:1,emit:true,delay:1,matrix:[[1,0]]});
  const p=S.compile({nodes:[n],wires:[]}),s=p.initial();
  const full=p.orbit(s,2000000000n);
  const {lead,period}=full.work;
  assert.equal(lead,40n);assert.equal(period,1n);
  const proof=returnLaw(p,p.program,s,lead,period);
  equal(proof.advance(s,2000000000n),full);
  const q=S.compile({nodes:[machine(1,3,0)],wires:[]}),z=q.initial();
  const fixed=returnLaw(q,q.program,z,0n,1n);
  const edited=q.edit(z,0,inc(1));
  assert(!fixed.eligible(edited,5n));
  assert.throws(()=>fixed.advance(edited,5n),/return guard/);
  assert.throws(()=>fixed.advance(z,0n),/return guard/);
  cases.refusals+=2;
}
function declined(){
  const p=S.compile({nodes:[machine(1,1,3)],wires:[wire(0,0,{op:"xor",digit:0,value:1},99991)]});
  const auto=p.session({uses:1000});
  for(const t of [600n,1200n,2400n])equal(auto.advance(p.initial(),t),p.direct(p.initial(),t));
  assert.equal(auto.info().trials,1);
  assert.equal(auto.info().declined,1);
}
cache();wide();origins();declined();
console.log(JSON.stringify(cases));
