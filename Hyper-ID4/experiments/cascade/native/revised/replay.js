"use strict";
const assert=require("node:assert/strict");
const {cases,build}=require("../../../weighted/nonlinear/cases.js");
const revised=require("../../web/cascade.js"),previous=require("../../web/first.js");
let checked=0;
for(const [i,spec] of cases.entries()){
  const b=build(spec,i);
  const expected=previous.compile(b.devices,b.wires,"cascade").certificate([b.start]);
  assert.deepEqual(revised.compile(b.devices,b.wires,"cascade").certificate([b.start]),expected);
  for(const inherited of [false,true]){
    const [{rom,publish,watches}]=b.devices;
    const devices=[{rom,publish,watches:watches.map(w=>inherited?Object.create(w):Object.defineProperty({},"op",{value:w.op}))}];
    const p=revised.compile(devices,b.wires,"cascade");
    assert.deepEqual(p.certificate([b.start]),expected);
    const q=p.measureBig([b.start],1n<<64n);
    assert.deepEqual(q.states[0].ram,b.start.ram);
    assert.equal(q.counts[0],1n<<64n);
    assert.ok(q.counts.every(v=>v>0));
    checked++;
  }
}
console.log("Non-enumerable or inherited watches with equivalent certificates",checked);
