"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const current=require("../web/quotient.js");
const prior=require("../../context/web/context.js");
function endpoint(q,wide){
  const {states,counts,hits,elapsed,work:{mode,rounds,partial,folded,steps}}=q;
  assert.equal(mode,"quotient");
  assert.equal(steps+folded,elapsed);
  assert(steps<=256);
  for(const v of [...counts,elapsed,rounds,partial,folded,steps])
    assert(wide?typeof v==="bigint"&&v>=0n:Number.isSafeInteger(v)&&v>=0);
  return {states,counts,hits,elapsed,rounds,partial};
}
function test({board,profiles}){
  const {devices,wires}=board;
  for(const d of devices)d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const old=prior.compile(devices,wires,"context");
  const p=current.compile(devices,wires,"quotient");
  const quiet=[{...devices[0],publish:0n}],mute=structuredClone(wires);
  mute[17].bias=0;
  const active=current.compile(quiet,wires,"quotient");
  const inactive=current.compile(quiet,mute,"quotient");
  return profiles.map(({start,requests,intervention,pair})=>{
    const original=structuredClone(start),s=[start];
    assert.throws(()=>old.certificate(s),e=>e instanceof prior.Refusal&&e.message==="handoff budget");
    const c=p.certificate(s);
    assert.equal(c.method,"quotient");
    const layout={rows:c.rows,peak:c.peak,branches:c.branches,classes:c.classes,stages:c.stages.map(a=>({
      pc:a.pc,digit:a.digit,product:a.product,rows:a.rows,domains:Array.from(a.domains),branches:a.branches,classes:a.classes,independent:a.independent
    }))};
    const answers=[];
    for(const [kind,target] of requests){
      const wide=kind.endsWith("Big");
      const q=p[kind](s,wide?BigInt(target):Number(target));
      assert.equal(q.work.rows,c.rows);
      for(const x of [q.work.probes,q.work.comparisons])assert(Number.isSafeInteger(x)&&x>=0);
      answers.push({...endpoint(q,wide),probes:q.work.probes,comparisons:q.work.comparisons});
      assert.deepEqual(s,[original]);
    }
    const {intervals,cycle,tail}=p.info();
    const {one,zero,rounds}=intervention;
    const probes=[];
    for(const [v,n] of [[one,1],[zero,1],[one,rounds]]){
      for(const plan of [active,inactive]){
        const input=structuredClone(v);
        probes.push(endpoint(plan.measure([input],n),false));
        assert.deepEqual(input,v);
      }
    }
    const paired=[];
    if(pair){
      for(const [start,n] of [[pair.a,1],[pair.b,1],[pair.a,pair.n],[pair.b,pair.n]]){
        const d=structuredClone(start);
        paired.push(endpoint(p.measure([d],n),false));
        assert.deepEqual(start,d);
      }
    }
    return {answers,probes,paired,layout,intervals,cycle,tail};
  });
}
const tasks=JSON.parse(fs.readFileSync(0,"utf8"));
process.stdout.write(JSON.stringify(tasks.map(test),(k,v)=>typeof v==="bigint"?String(v):v));
