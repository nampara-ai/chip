"use strict";
const assert=require("node:assert/strict");
const {compile}=require("../web/relay.js");
const {example,grid}=require("../../context/train/fit.js");
const {same}=require("../../weighted/tests/deep.js");
const Weave=require("../../weave/web/weave.js");
const Steward=require("../../steward/web/steward.js");
const {play}=require("../../steward/tests/decisions.js");
assert.deepEqual(play(require("../web/relay.js")),play(Steward));
const count={plans:0,calls:0,dense:0,steward:0,changes:0};
for(const spec of grid()){
  const {devices,wires,start}=example(...spec);
  for(const uses of [0,37]){
    count.plans++;
    const parent=Weave.compile(devices,wires,"auto",{uses});
    const p=compile(devices,wires,"auto",{uses});
    let last,s=[start];
    for(const n of [0,1,13,82,573,201,1224,5017,3649,17,6,0,63,7]){
      for(const key of ["measure","run"]){
        const actual=p[key](s,n),ref=parent[key](s,n);
        same(actual,ref);
        const w=actual.work;
        assert(["dense","steward"].includes(w.mode));
        assert.equal(w.selection.decision,ref.work.weavePlan.decision);
        assert.equal(w.selection.dense,w.mode==="dense");
        assert.equal(w.steps+w.folded,actual.elapsed);
        count.calls++;count[w.mode]++;
        if(last&&last!==w.mode)count.changes++;
        last=w.mode;
        if(key==="measure")s=actual.states;
      }
    }
  }
}
assert(count.changes>0);
console.log(JSON.stringify(count));
