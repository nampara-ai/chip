"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {compile}=require("../web/cascade.js");
function reply(q){
  assert(q.hits.every(v=>typeof v==="bigint"));
  return {states:q.states,hits:q.hits.map(String),counts:q.counts,elapsed:q.elapsed};
}
function execute(spec){
  const {devices,wires}=structuredClone(spec.board);
  for(const d of devices)d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const saved=structuredClone({devices,wires});
  const p=compile(devices,wires,"cascade");
  assert.deepEqual({devices,wires},saved);
  for(const d of devices){
    d.rom.fill(0);
    d.watches.length=0;
    d.publish=0n;
  }
  for(const w of wires)w.bias=1;
  wires.length=0;
  let approved=false;
  return spec.queries.map(q=>{
    if(q.n>4096&&!approved)return null;
    const s=structuredClone(q.states);
    const r=q.kind==="rounds"?p.measure(s,q.n):p.run(s,q.n);
    const {mode,rounds,partial,steps,folded}=r.work;
    assert.deepEqual(s,q.states);
    const original=structuredClone(r);
    if(q.sentinel)approved=mode==="cascade"&&folded>0;
    if(q.kind==="rounds")assert.deepEqual(reply(p.run(s,r.elapsed)),reply(r));
    if(q.split!==undefined){
      const a=p.run(s,q.split);
      assert.equal(a.elapsed,q.split);
      const b=p.run(a.states,q.n-q.split);
      b.elapsed+=a.elapsed;
      b.counts=b.counts.map((x,i)=>x+a.counts[i]);
      assert.deepEqual(reply(b),reply(r));
    }
    assert.deepEqual(s,q.states);
    assert.deepEqual(original,r);
    if(mode==="cascade"){
      for(const value of [rounds,partial,steps,folded])assert(Number.isSafeInteger(value)&&value>=0);
    }
    return {mode,rounds,partial,steps,folded,reply:reply(r)};
  });
}
const rows=JSON.parse(fs.readFileSync(0,"utf8")).map(spec=>{
  try{return execute(spec)}
  catch(e){console.error(spec.family,spec.index);throw e}
});
process.stdout.write(JSON.stringify(rows));
