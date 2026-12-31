"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const engine=require("../web/confluence.js");
function test({board,plans}){
  const {devices,wires}=board;
  for(const d of devices)d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  return plans.map(({inputs,queries})=>{
    const p=engine.compile(devices,wires,"confluence");
    const saved=structuredClone(inputs);
    const results=queries.map(([i,kind,t],j)=>{
      const wide=kind.endsWith("Big");
      const q=p[kind]([inputs[i]],wide?BigInt(t):Number(t));
      const {work,states,counts,hits,elapsed}=q;
      const {steps,folded,rounds,partial,built,shared,joined,restored}=work;
      assert.equal(work.mode,"confluence");
      assert.equal(work.method,"confluence");
      assert.equal(steps+folded,elapsed);
      assert(Number.isSafeInteger(built)&&built>=0);
      assert([joined,shared,restored].every(x=>typeof x==="boolean"));
      assert.equal(hits.length,1);
      assert.equal(typeof hits[0],"bigint");
      assert.equal(counts.length,wires.length);
      for(const v of [...counts,rounds,partial,steps,folded,elapsed])
        assert(wide?typeof v==="bigint"&&v>=0n:Number.isSafeInteger(v)&&v>=0);
      const join=j===1?p.info().join:undefined;
      return {reply:{states,hits,counts,rounds,elapsed,partial},built,shared,joined,restored,join};
    });
    assert.deepEqual(saved,inputs);
    return results;
  });
}
process.stdout.write(JSON.stringify(JSON.parse(fs.readFileSync(0,"utf8")).map(test),(_,v)=>typeof v==="bigint"?String(v):v));
