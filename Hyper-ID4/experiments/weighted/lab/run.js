"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const {compile}=require("../web/weighted.js");
const answers=({states,hits,elapsed,counts})=>({states,hits:hits.map(String),elapsed,counts});
function compose(plan,states,limit,cut){
  const a=plan.run(states,cut);
  if(a.hits.some(Boolean))return answers(a);
  assert.equal(a.elapsed,cut);
  const copy=structuredClone(a);
  const b=plan.run(a.states,limit-cut);
  assert.deepEqual(a,copy);
  const c=answers(b);
  c.elapsed+=a.elapsed;
  c.counts=c.counts.map((x,j)=>x+a.counts[j]);
  return c;
}
function execute(spec,policy,legacy){
  const {devices,wires,queries}=structuredClone(spec);
  for(const d of devices)d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const copy=structuredClone({devices,wires});
  const p=compile(devices,wires,policy);
  assert.deepEqual({devices,wires},copy);
  for(const d of devices){
    d.rom.fill(0);d.watches.length=0;d.publish=0n;
  }
  for(const w of wires){w.scale=-128;w.bias=127;w.trigger=0n}
  wires.length=0;
  const records=[];
  let passed=false;
  for(const [j,q] of queries.entries()){
    const {limit,rounds,states}=q;
    const measured=rounds!==undefined;
    const far=measured?rounds>65536:limit>65536;
    assert.ok(!far||passed);
    const initial=structuredClone(states);
    const r=measured?p.measure(states,rounds):p.run(states,limit);
    assert.deepEqual(states,initial);
    assert.ok(r.hits.every(v=>typeof v==="bigint"));
    const {steps,compiled,folded,replays,mode}=r.work;
    if(policy==="weighted"||measured)assert.equal(mode,"weighted");
    if(q.preflight){
      assert.equal(r.elapsed,limit);
      assert.ok(folded>0);
      if(!legacy&&policy==="weighted")assert.ok(mode==="weighted"&&(compiled>0||r.work.reuses>0));
      passed=true;
    }
    const row={...answers(r),steps,compiled,folded,replays,mode};
    if(mode==="weighted"){
      for(const k of ["rounds","partial","cuts","reuses","compositions","skippedRounds"]){
        assert.ok(Number.isSafeInteger(r.work[k])&&r.work[k]>=0,k);
        row[k]=r.work[k];
      }
      assert.ok(row.skippedRounds<=row.rounds&&row.reuses<=row.skippedRounds);
      assert.ok(row.rounds+row.partial<=r.elapsed&&r.elapsed<=row.rounds*256+row.partial);
      assert.ok(row.cuts<=1&&(row.cuts===0||row.partial>=256));
    }
    const saved=structuredClone(r);
    if(measured){
      assert.deepEqual(answers(r),answers(p.run(states,r.elapsed)));
    }else if(!legacy&&limit>=2){
      const cut=q.split??1+((j+1)*79)%(limit-1);
      assert.deepEqual(answers(r),compose(p,states,limit,cut));
    }
    assert.deepEqual(states,initial);
    assert.deepEqual(r,saved);
    records.push(row);
  }
  return records;
}
const {specs,legacy}=JSON.parse(fs.readFileSync(0,"utf8"));
const rows=[];
for(const [i,spec] of specs.entries()){
  const report={};
  for(const policy of legacy?["weighted"]:["weighted","auto"]){
    try{report[policy]=execute(spec,policy,legacy)}
    catch(e){console.error("Configuration",i,policy);throw e}
  }
  rows.push(report);
}
process.stdout.write(JSON.stringify(rows));
