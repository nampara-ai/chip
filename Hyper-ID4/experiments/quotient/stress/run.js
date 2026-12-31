"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const prior=require("../../context/web/context.js");
const engine=require("../web/quotient.js");
function test({board,profiles,witnesses:extra}){
  const {devices,wires}=board;
  for(const d of devices)d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const previous=prior.compile(devices,wires,"context"),p=engine.compile(devices,wires,"quotient");
  const s=[profiles[0].state];
  assert.throws(()=>previous.certificate(s),e=>e instanceof prior.Refusal&&e.message==="handoff budget");
  const cert=p.certificate(s);
  assert.equal(cert.method,"quotient");
  assert.equal(typeof cert.peak,"bigint");
  const report={rows:cert.rows,classes:cert.classes,peak:cert.peak,stages:cert.stages.map(({digit,pc,product,domains,rows,classes,independent,branches})=>{
    assert.equal(typeof product,"bigint");
    return {digit,pc,product,domains:Array.from(domains),rows,classes,independent,branches};
  })};
  const {actions}=p.diagram(s);
  for(const a of actions.slice(0,-1)){
    assert.equal(a.decisions.length,0);
    assert.equal(new Set(a.roots).size,16);
    assert.equal(a.leaves.length,16);
    assert(a.roots.every(id=>Number.isInteger(id)&&id>=0&&id<16));
  }
  const top=actions.at(-1);
  assert.equal(top.leaves.length,cert.stages.at(-1).classes);
  assert.equal(top.decisions.length,16);
  assert.equal(new Set(top.roots).size,16);
  report.routing=top.roots.map(id=>{
    assert(Number.isInteger(id)&&id<0);
    return top.decisions[-1-id];
  });
  const results=profiles.map(({state,requests})=>{
    const s=[state],saved=structuredClone(s);
    return requests.map(([key,t])=>{
      const wide=key.endsWith("Big");
      const q=p[key](s,wide?BigInt(t):Number(t));
      const {steps,folded,mode,rounds,partial}=q.work;
      assert.equal(mode,"quotient");
      assert.equal(steps+folded,q.elapsed);
      assert.deepEqual(s,saved);
      for(const v of [...q.counts,q.elapsed,rounds,partial,steps,folded])
        assert(wide?typeof v==="bigint"&&v>=0n:Number.isSafeInteger(v)&&v>=0);
      return {states:q.states,hits:q.hits,counts:q.counts,elapsed:q.elapsed,rounds,partial};
    });
  });
  const witnesses=extra.map(input=>{
    const q=p.measure([input],1);
    assert.equal(q.work.mode,"quotient");
    assert.equal(q.work.steps+q.work.folded,q.elapsed);
    assert.equal(q.work.rounds,1);
    assert.equal(q.work.partial,0);
    return {states:q.states,counts:q.counts,elapsed:q.elapsed,hits:q.hits};
  });
  return {report,results,witnesses};
}
const data=JSON.parse(fs.readFileSync(0,"utf8"));
process.stdout.write(JSON.stringify(data.map(test),(k,v)=>typeof v==="bigint"?String(v):v));
