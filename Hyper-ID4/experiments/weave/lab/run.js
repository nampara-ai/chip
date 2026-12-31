"use strict";
const fs=require("node:fs"),assert=require("node:assert/strict");
const engine=require("../web/weave.js");
const natural=x=>Number.isSafeInteger(x)&&x>=0;
function test({board,plans,inputs}){
  const {devices,wires}=board;
  for(const d of devices)d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const saved=structuredClone(inputs);
  return plans.map(({options,queries})=>{
    const p=engine.compile(devices,wires,"weave",options);
    const results=queries.map(([i,kind,t])=>{
      const wide=kind.endsWith("Big");
      const {work:w,states,counts,hits,elapsed}=p[kind]([inputs[i]],wide?BigInt(t):Number(t));
      const {steps,folded,rounds,partial,built,shared,joined,restored,evicted,hops,depth,interior,reusedClocks,searches}=w;
      assert.equal(w.mode,"weave");
      assert.equal(w.method,w.mode);
      assert.equal(steps+folded,elapsed);
      assert(steps<=256&&w.probes<=17&&w.comparisons<=13);
      assert([shared,joined,restored,interior].every(x=>typeof x==="boolean"));
      assert([built,evicted,hops,depth,searches].every(natural));
      assert.equal(hits.length,1);
      assert.equal(typeof hits[0],"bigint");
      assert.equal(counts.length,wires.length);
      for(const v of [...counts,rounds,partial,steps,folded,elapsed,reusedClocks])
        assert(wide?typeof v==="bigint"&&v>=0n:natural(v));
      const x=p.info();
      assert.equal(x.live,w.retained);
      assert.equal(x.retained,x.live);
      assert.equal(x.roots,x.graph.length);
      assert.equal(x.capacity,options.slots);
      assert.equal(x.depth,depth);
      assert.equal(x.intervals,x.graph.at(-1).slots-1);
      assert.equal(x.id,x.graph.at(-1).id);
      return {reply:{states,hits,counts,rounds,elapsed,partial},built,shared,joined,restored,
        evicted,hops,depth,interior,reusedClocks,searches,join:joined?x.join:undefined,graph:x.graph,slots:x.live};
    });
    assert.deepEqual(saved,inputs);
    return results;
  });
}
process.stdout.write(JSON.stringify(JSON.parse(fs.readFileSync(0,"utf8")).map(test),(_,k)=>typeof k==="bigint"?String(k):k));
