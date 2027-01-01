"use strict";
const fs=require("node:fs"),assert=require("node:assert/strict");
const engine=require("../web/steward.js");
const natural=x=>Number.isSafeInteger(x)&&x>=0;
const {board,inputs,plans}=JSON.parse(fs.readFileSync(0,"utf8"));
const {devices,wires}=board;
for(const d of devices)d.publish=BigInt(d.publish);
for(const w of wires)w.trigger=BigInt(w.trigger);
const original=structuredClone({board,inputs,plans});
function run({options,queries}){
  const p=engine.compile(devices,wires,"auto",options);
  const result=queries.map(([i,kind,t])=>{
    const wide=kind.endsWith("Big");
    const {states,counts,elapsed,hits,work}=p[kind]([inputs[i]],wide?BigInt(t):Number(t));
    const {rounds,partial,steps,folded,mode,built,evicted,searches,restored,joined,shared,hops,
      projected,search,admission}=work;
    assert(["steward","dense"].includes(mode));
    assert(["off","anchor","interior"].includes(search));
    assert(["admit","resident","bypass","dense"].includes(admission));
    assert.equal(mode==="dense",admission==="dense");
    assert.equal(steps+folded,elapsed);
    assert([projected,joined,shared,restored].every(x=>typeof x==="boolean"));
    assert([hops,searches,built,evicted].every(natural));
    assert.equal(hits.length,1);
    assert.equal(typeof hits[0],"bigint");
    assert.equal(counts.length,wires.length);
    for(const v of [...counts,rounds,partial,steps,folded,elapsed])
      assert(wide?typeof v==="bigint"&&v>=0n:natural(v));
    const {roots,live,retained,graph}=p.info();
    assert.equal(roots,graph.length);
    assert.equal(retained,live);
    assert.equal(live,graph.reduce((sum,v)=>sum+v.slots,0));
    return {reply:{states,counts,hits,rounds,elapsed,partial},admission,search,projected,
      built,evicted,searches,joined,restored,shared,hops,graph};
  });
  assert.deepEqual({board,inputs,plans},original);
  return result;
}
process.stdout.write(JSON.stringify(plans.map(run),(_,x)=>typeof x==="bigint"?String(x):x));
