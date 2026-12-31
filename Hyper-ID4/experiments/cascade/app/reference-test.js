"use strict";
const assert=require("node:assert/strict");
const {cases,build,force}=require("../../weighted/nonlinear/cases.js");
const {oracle}=require("../../weighted/nonlinear/oracle.js");
const dense=require("../../dispatch/web/compiler.js");
const cascade=require("../web/cascade.js");
const {query}=require("./reference.js");
const period=1n<<64n,far=10n**128n-1n;
let comparisons=0,scalar=0,analytic=0,publications=0;
function equalNumber(x,q){
  assert.deepEqual(x.states,q.states);
  assert.deepEqual(x.hits,q.hits);
  assert.deepEqual(x.counts,q.counts.map(BigInt));
  assert.equal(x.elapsed,BigInt(q.elapsed));
}
function plan(b){
  const p=cascade.compile(b.devices,b.wires,"cascade");
  return (rounds,t)=>{
    const x=query(b,rounds,t);
    const {work,...q}=rounds?p.measureBig([b.start],t):p.runBig([b.start],t);
    assert.equal(work.mode,"cascade");
    assert.deepEqual(x,q);
    comparisons++;
    return x;
  };
}
function direct(b,run,times){
  const p=dense.compile(b.devices,b.wires,"dense");
  for(const n of times){
    equalNumber(run(false,BigInt(n)),p.run([b.start],n));
    scalar++;
  }
}
for(const [i,spec] of cases.entries()){
  const b=build(spec,i),original=structuredClone(b),run=plan(b);
  for(const [rounds,n] of [[true,1n<<40n],[false,1n<<48n],[false,far],[true,far],[false,period],[true,period-1n]]){
    const q=run(rounds,n);
    if(rounds)assert.equal(q.counts[0],n);
    else assert.equal(q.elapsed,n);
  }
  const cycle=run(true,period);
  let v=period,sum=0n;
  for(const [j,stage] of b.stages.entries()){
    assert.equal(cycle.counts[j],v);
    sum+=v;
    v=v/16n*BigInt(stage.gate?stage.operand:1);
  }
  assert.equal(cycle.elapsed,7n*sum-period);
  assert.deepEqual(cycle.states[0].ram,b.start.ram);
  assert.deepEqual(run(true,period+1n).states,run(true,1n).states);
  assert.deepEqual(run(false,cycle.elapsed),cycle);
  assert.deepEqual(b,original);
  for(let k=0;k<16;k++){
    b.start=force(original,k+1);
    direct(b,run,Array.from({length:9+7*k},(_,n)=>n));
    b.start.ram=b.start.ram.map((digit,j)=>(digit+5*k+3*j)&15);
    const reference=oracle(b,b.start);
    direct(b,run,[1,37,8193]);
    equalNumber(run(true,1n<<40n),reference.at(1n<<40n));
    equalNumber(run(false,1n<<48n),reference.clock(2**48));
    analytic+=2;
    run(true,far-BigInt(k));
    run(false,far-BigInt(k));
  }
  for(let j=0;j<16;j++){
    const bit=1n<<BigInt(j);
    b.start=structuredClone(original.start);
    b.devices[0].publish=bit;
    const pause=plan(b),first=pause(true,far);
    assert.equal(first.hits[0],bit);
    assert.equal(first.counts[j],1n);
    for(const n of [first.elapsed,first.elapsed+1n,far])assert.deepEqual(pause(false,n),first);
    const prior=pause(false,first.elapsed-1n);
    assert.equal(prior.hits[0],0n);
    assert.equal(prior.counts[j],0n);
    const d=dense.compile(b.devices,b.wires,"dense").run(prior.states,1);
    assert.deepEqual(d.states,first.states);
    assert.deepEqual(d.hits,first.hits);
    assert.deepEqual(first.counts,prior.counts.map((n,h)=>n+BigInt(d.counts[h])));
    b.start=force(original,16);
    const at=6*j+4;
    assert.equal(pause(true,1n).elapsed,BigInt(at));
    direct(b,pause,[at-1,at,at+1]);
    publications++;
  }
}
for(const t of [-1n,10,Infinity,null])assert.throws(()=>query({},false,t),RangeError);
console.log({comparisons,scalar,analytic,publications});
