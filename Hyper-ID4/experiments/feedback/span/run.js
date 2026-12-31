"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const {compile}=require("../web/feedback.js");
const cascade=require("../../cascade/web/cascade.js");
function test({board,profiles}){
  const {devices,wires}=board;
  for(const d of devices)d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const previous=cascade.compile(devices,wires);
  const plan=compile(devices,wires);
  return profiles.map(({start,requests})=>{
    const original=structuredClone(start),s=[start];
    assert.throws(()=>previous.certificate(s),cascade.Refusal);
    const cert=plan.certificate(s);
    assert.equal(cert.method,"renewal");
    const orbit=plan.orbit(s);
    const bounds=plan.bounds(s);
    const answers=requests.map(([kind,target])=>{
      const wide=kind.endsWith("Big");
      const q=plan[kind](s,wide?BigInt(target):Number(target));
      const {mode,method,steps,folded,rounds,partial,inspected}=q.work;
      assert.equal(mode,"feedback");
      assert.equal(method,"renewal");
      assert.deepEqual(s,[original]);
      assert.equal(steps+folded,q.elapsed);
      assert(steps>=0&&steps<=256&&folded>=0);
      assert(Number.isSafeInteger(inspected)&&inspected>=0);
      for(const v of [q.elapsed,...q.counts,steps,folded,rounds,partial]){
        if(wide)assert.equal(typeof v,"bigint");
        else assert(Number.isSafeInteger(v));
      }
      return {states:q.states,counts:q.counts,hits:q.hits,elapsed:q.elapsed,rounds,partial,steps,inspected};
    });
    return {orbit,bounds,answers};
  });
}
const tasks=JSON.parse(fs.readFileSync(0,"utf8"));
process.stdout.write(JSON.stringify(tasks.map(test),(k,v)=>typeof v==="bigint"?String(v):v));
