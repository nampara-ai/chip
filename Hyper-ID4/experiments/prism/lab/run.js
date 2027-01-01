"use strict";
const fs=require("node:fs"),assert=require("node:assert/strict");
const {compile}=require("../web/prism.js");
const {board,inputs,plans}=JSON.parse(fs.readFileSync(0,"utf8"));
const {devices,wires}=board;
for(const d of devices)d.publish=BigInt(d.publish);
for(const w of wires)w.trigger=BigInt(w.trigger);
const copy=structuredClone({board,inputs,plans});
function run({options,queries}){
  const p=compile(devices,wires,"prism",options);
  const c=p.certificate([inputs[0]]);
  const {erased,delay,rank,coupled,components}=c;
  const parts=components.map(({bits,basis,rank,coupled})=>({
    bits,rank,coupled,basis:basis.map(({mask,image})=>({mask,image}))
  }));
  const proof={erased,delay,rank,coupled,parts};
  const list=queries.map(([i,kind,t],j)=>{
    const wide=kind.endsWith("Big");
    const {states,counts,elapsed,hits,work}=p[kind]([inputs[i]],wide?BigInt(t):Number(t));
    assert.equal(work.mode,"prism");
    assert.equal(work.steps+work.folded,elapsed);
    assert.equal(hits.length,1);
    assert.equal(typeof hits[0],"bigint");
    assert.equal(states.length,1);
    assert.equal(counts.length,wires.length);
    const {rounds,partial,steps,folded,built,reused,profiles,suffix,rows,periods,retained,evicted}=work;
    for(const value of [elapsed,rounds,partial,steps,folded,...counts])
      assert(wide?typeof value==="bigint"&&value>=0n:Number.isSafeInteger(value)&&value>=0);
    for(const value of [built,reused,profiles,suffix,rows,retained,...periods])
      assert(Number.isSafeInteger(value)&&value>=0);
    assert.equal(evicted,0);
    assert.equal(steps,partial);
    assert.equal(suffix,Number(BigInt(rounds)<BigInt(delay)?rounds:delay));
    assert.equal(rows,periods.reduce((s,v)=>s+v,0));
    assert.equal(periods.length,components.length);
    assert.equal(work.components,components.length);
    assert.equal(work.rank,rank);
    assert.equal(work.coupled,coupled);
    assert.equal(work.erased,erased.length);
    return {reply:{states,counts,hits,elapsed,rounds,partial},steps,built,reused,profiles,suffix,periods,retained,
      proof:j===0?proof:undefined};
  });
  assert.deepEqual(copy,{board,inputs,plans});
  return list;
}
process.stdout.write(JSON.stringify(plans.map(run),(_,v)=>typeof v==="bigint"?String(v):v));
