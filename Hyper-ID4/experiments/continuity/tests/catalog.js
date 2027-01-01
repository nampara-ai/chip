"use strict";
const assert=require("node:assert/strict");
const expected=require("../oracle/expected.json");
const images=require("../../../tests/weighted.json");
const previous=require("../../prism/web/prism.js");
const {compile}=require("../web/continuity.js");
const deadlines=[1000000000n,(1n<<80n)+1n,(1n<<127n)+12345n];
const reset=[{pc:0,regs:0,flags:0,ram:Array(16).fill(0)}];
const rows=[];
function packet(r){
  const [s]=r.states;
  return [s.pc,s.regs,s.flags,String(s.ram.reduceRight((n,x)=>n*16n+BigInt(x),0n))];
}
function valid(r,t){
  assert.equal(r.complete,true);
  assert.equal(r.status,"deadline");
  assert.equal(r.elapsed,t);
  assert.equal(r.work.steps+r.work.folded,t);
  assert.deepEqual(r.counts,[]);
  assert.deepEqual(r.hits,[0n]);
  return r;
}
for(const [name,hex] of Object.entries(images)){
  const d=[{rom:[...Buffer.from(hex,"hex")],watches:[],publish:0n}];
  const row={name,ordinary:[],wide:[]};
  const scalar=compile(d,[],"scalar");
  for(const t of [65537,100003]){
    const ref=scalar.run(reset,t);
    const n=valid(compile(d,[]).run(reset,t),t);
    const b=valid(compile(d,[]).runBig(reset,BigInt(t)),BigInt(t));
    assert.deepEqual(n.states,ref.states);
    assert.deepEqual(b.states,ref.states);
    assert.equal(n.work.mode,b.work.mode);
    const a=previous.compile(d,[]).run(reset,t);
    assert.deepEqual(a.states,ref.states);
    assert.throws(()=>previous.compile(d,[]).runBig(reset,BigInt(t)),previous.Refusal);
    row.ordinary.push(n.work.mode);
  }
  for(const [j,t] of deadlines.entries()){
    const plan=compile(d,[]);
    const r=valid(plan.runBig(reset,t),t);
    assert.deepEqual(packet(r),expected[name][j],name+" from reset "+j);
    const cut=BigInt(j*233+17);
    const a=valid(plan.runBig(reset,cut),cut);
    const q=valid(plan.runBig(a.states,t-cut),t-cut);
    assert.deepEqual(q.states,r.states,name+" resumed "+j);
    const w=r.work;
    row.wide.push({mode:w.mode,tail:w.method,period:w.period===undefined?undefined:String(w.period),
      split:q.work.mode});
  }
  rows.push(row);
  console.error(name,"passed");
}
assert.equal(rows.length,16);
console.log(JSON.stringify({deadlines:deadlines.map(String),rows},null,2));
