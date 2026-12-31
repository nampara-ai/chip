"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {compile}=require("../web/feedback.js");
function normalize(r,wide){
  const valid=x=>wide?typeof x==="bigint"&&x>=0n:Number.isSafeInteger(x)&&x>=0;
  assert(valid(r.elapsed)&&r.counts.every(valid));
  assert(r.hits.every(v=>typeof v==="bigint"));
  return {states:r.states,hits:r.hits.map(String),counts:r.counts.map(String),elapsed:String(r.elapsed)};
}
function run(spec){
  const {devices,wires}=structuredClone(spec.board);
  for(const d of devices)d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const saved=structuredClone({devices,wires});
  const p=compile(devices,wires);
  assert.deepEqual({devices,wires},saved);
  devices[0].rom.fill(0);
  devices[0].watches.length=0;
  for(const w of wires)w.bias^=1;
  wires.length=0;
  let fast=false;
  return spec.queries.map(q=>{
    if(!fast&&BigInt(q.n)>4096n)return null;
    const s=[structuredClone(q.start)];
    const n=q.wide?BigInt(q.n):Number(q.n);
    const response=p[q.mode+(q.wide?"Big":"")](s,n);
    const original=structuredClone(response);
    const reply=normalize(response,q.wide);
    const {mode,method,partial,steps,folded,rounds,probes}=response.work;
    if(q.init)fast=mode==="feedback";
    if(q.mode==="measure"){
      const reverse=p.runBig(s,BigInt(reply.elapsed));
      assert.deepEqual(normalize(reverse,true),reply);
    }
    if(q.split!==undefined){
      const a=p.runBig(s,BigInt(q.split));
      assert.equal(a.elapsed,BigInt(q.split));
      const b=p.runBig(a.states,BigInt(q.n)-a.elapsed);
      b.elapsed+=a.elapsed;
      b.counts=b.counts.map((x,i)=>x+a.counts[i]);
      assert.deepEqual(normalize(b,true),reply);
    }
    const out={reply,mode,method};
    if(mode==="feedback"){
      for(const v of [rounds,partial,steps,folded]){
        assert(q.wide?typeof v==="bigint":Number.isSafeInteger(v));
        assert(v>=0);
      }
      Object.assign(out,{rounds:String(rounds),partial:String(partial),steps:String(steps),folded:String(folded),probes});
      if(q.orbit)out.orbit=p.orbit(s);
    }
    assert.deepEqual(s,[q.start]);
    assert.deepEqual(original,response);
    return out;
  });
}
const specs=JSON.parse(fs.readFileSync(0,"utf8"));
const answers=specs.map((spec,i)=>{
  try{return run(spec)}
  catch(e){console.error("board",i);throw e}
});
process.stdout.write(JSON.stringify(answers,(k,v)=>typeof v==="bigint"?String(v):v));
