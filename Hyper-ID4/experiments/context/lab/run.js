"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const context=require("../web/context.js");
const feedback=require("../../feedback/web/feedback.js");
function test({board,profiles,control}){
  const {devices,wires}=board;
  for(const d of devices)d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const old=feedback.compile(devices,wires);
  const p=context.compile(devices,wires,control?"compiled":"context");
  return profiles.map(({start,requests,intervention})=>{
    const original=structuredClone(start),s=[start];
    assert.throws(()=>old.certificate(s),feedback.Refusal);
    const out={answers:[]};
    if(control){
      assert.throws(()=>p.certificate(s),e=>e instanceof context.Refusal&&e.message==="handoff budget");
      assert.throws(()=>context.compile(devices,wires,"context").run(s,1),context.Refusal);
      assert.throws(()=>p.runBig(s,1n),context.Refusal);
    }else{
      const cert=p.certificate(s);
      assert.equal(cert.method,"context");
      assert.equal(cert.phase,255);
      out.layout=cert.stages.map(({digits,contexts,pc,rows})=>{
        assert.equal(rows.length,16*contexts.length);
        return {digits,contexts,pc};
      });
      out.orbit=p.orbit(s);
      out.bounds=p.bounds(s);
    }
    for(const [kind,target] of requests){
      const wide=kind.endsWith("Big");
      const q=p[kind](s,wide?BigInt(target):Number(target));
      const reply={states:q.states,counts:q.counts,hits:q.hits,elapsed:q.elapsed};
      assert.deepEqual(s,[original]);
      if(control){
        assert.equal(q.work.selection.decision,"fallback");
        assert.equal(q.work.selection.reason,"handoff budget");
      }else{
        const {mode,method,rounds,partial,folded,steps,inspected,skips}=q.work;
        assert.equal(mode,"context");
        assert.equal(method,"context");
        assert.equal(folded+steps,q.elapsed);
        assert.ok(steps>=0&&steps<=256&&folded>=0);
        for(const v of [...q.counts,q.elapsed,rounds,partial,folded,steps,skips])
          assert(wide?typeof v==="bigint"&&v>=0n:Number.isSafeInteger(v)&&v>=0);
        assert(Number.isSafeInteger(inspected)&&inspected>=0);
        Object.assign(reply,{rounds,partial,steps,inspected,skips});
      }
      out.answers.push(reply);
    }
    if(intervention){
      const {one,zero,rounds}=intervention;
      const quiet=[{...devices[0],publish:0n}],mute=structuredClone(wires);
      mute[17].bias=0;
      const active=context.compile(quiet,wires,"context");
      const inactive=context.compile(quiet,mute,"context");
      out.probes=[];
      for(const [v,n] of [[one,1],[zero,1],[one,rounds]]){
        for(const plan of [active,inactive]){
          const input=structuredClone(v);
          const {states,counts,hits,elapsed,work}=plan.measure([input],n);
          assert.deepEqual(input,v);
          assert.equal(work.mode,"context");
          assert.equal(work.method,"context");
          out.probes.push({states,counts,hits,elapsed,rounds:work.rounds,partial:work.partial});
        }
      }
    }
    return out;
  });
}
const tasks=JSON.parse(fs.readFileSync(0,"utf8"));
process.stdout.write(JSON.stringify(tasks.map(test),(k,v)=>typeof v==="bigint"?String(v):v));
