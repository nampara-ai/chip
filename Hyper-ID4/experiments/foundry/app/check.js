"use strict";

const assert=require("node:assert/strict");
const replay=require("./replay.js");
const factory=require("../web/factory.js");
const plan=factory.create(factory.demo(1));
const log=plan.history();
const gate=(t,lane,enabled)=>log.edit(t,{cell:0,lane,enabled});

gate(0n,0,false);
gate(11n,1,false);
gate(11n,1,true);
gate(3718n,0,true);
gate(3719n,0,false);
gate(49870n,2,false);
gate(49870n,2,true);
gate(50000n,0,true);

const endpoint=log.at(50000n);
const full=replay.check(plan,log,endpoint,50000n);
assert.equal(full.edits,7);
assert.equal(full.elapsed,50000n);
assert.equal(full.from,0n);
assert.ok(full.steps>0n&&full.calls>0n&&full.lookups>0n);
assert.ok(full.lastCall.t<=endpoint.t);
const suffix=replay.check(plan,log,endpoint,130n);
assert.equal(suffix.edits,1);
assert.equal(suffix.elapsed,130n);
assert.equal(suffix.from,49870n);
assert.deepEqual(endpoint,log.at(50000n));
const fork=log.fork(11n);
fork.edit(11n,{cell:0,enabled:false});
assert.equal(replay.check(plan,fork,fork.at(1000n),1000n).edits,3);
assert.notDeepEqual(fork.at(1000n),log.at(1000n));
const distant=10n**40n+123n;
const tail=replay.check(plan,log,log.at(distant),10000n);
assert.equal(tail.from,distant-10000n);
assert.equal(tail.edits,0);
assert.equal(tail.elapsed,10000n);
for(const window of [0n,-1n,50001n,1,NaN])assert.throws(()=>replay.check(plan,log,endpoint,window),/Invalid window/);

const mutations=[
  s=>s.t+=100n,
  s=>s.cells[0].bus^=1,
  s=>s.cells[0].turn^=1,
  s=>s.cells[0].q[0]++,
  s=>s.cells[0].enabled[2]=!s.cells[0].enabled[2],
  s=>s.cells[0].packing=!s.cells[0].packing,
  s=>s.cells[0].shipped[0]++,
  s=>s.cells[0].idle++,
  s=>s.cells[0].blocked[1]++,
  s=>s.cells[0].idle=String(s.cells[0].idle),
  s=>delete s.cells[0].q[1],
  s=>s.cells[0].q.length++,
  s=>s.cells[0].extra=1
];
let rejected=0;
function reject(method,corrupt){
  const corruptPlan={...plan,[method](...args){
    const result=plan[method](...args);
    if(result.state.t===11n)corrupt(result);
    return result;
  }};
  assert.throws(()=>replay.check(corruptPlan,log,endpoint,50000n),/Mismatch/);
  rejected++;
}
for(const change of mutations){
  const copy=structuredClone(endpoint);
  change(copy);
  assert.throws(()=>replay.check(plan,log,copy,50000n),/Mismatch/);
  rejected++;
  for(const method of ["scalar","direct","advance"])reject(method,result=>change(result.state));
}
for(const method of ["direct","advance"]){
  reject(method,result=>result.work.calls++);
  reject(method,result=>result.work.clocks++);
}
reject("direct",result=>result.work.steps++);
reject("scalar",result=>result.work.blocks++);
reject("direct",result=>result.work.lookups++);
reject("direct",result=>result.work.repeatedCellTicks++);
reject("direct",result=>result.lastCall={t:10n});
reject("advance",result=>result.work.steps++);
reject("advance",result=>result.work.lookups++);
reject("advance",result=>result.work.lookups--);
reject("advance",result=>result.work.repeatedCellTicks=12n);
reject("advance",result=>result.work.repeatedCellTicks=1n);
for(const method of ["direct","advance"]){
  reject(method,result=>result.work.laneHits++);
  reject(method,result=>result.work.reusedCalls++);
}
let applied=0;
const stale={...plan,edit(s,e){
  const edited=plan.edit(s,e);
  if(++applied===2)edited.cells[0].enabled[1]=true;
  return edited;
}};
assert.throws(()=>replay.check(stale,log,endpoint,50000n),/Mismatch/);
rejected++;
console.log(JSON.stringify({replays:4,rejectedChanges:rejected,invalidWindows:5}));
