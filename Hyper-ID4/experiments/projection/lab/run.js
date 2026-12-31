"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {compile}=require("../web/projection.js");

function visible(r){
  return {states:r.states,hits:r.hits.map(String),counts:r.counts,elapsed:r.elapsed};
}
function replay(plan,s,limit,cut){
  const first=plan.run(s,cut);
  if(first.hits.some(Boolean)||first.elapsed===limit)return visible(first);
  const check=structuredClone(first);
  const second=plan.run(first.states,limit-cut);
  assert.deepEqual(first,check);
  const out=visible(second);
  out.counts=out.counts.map((v,i)=>v+first.counts[i]);
  out.elapsed+=first.elapsed;
  return out;
}
function run(spec){
  const records={};
  for(const policy of ["project","auto"]){
    const {devices,wires,queries}=structuredClone(spec);
    for(const d of devices)d.publish=BigInt(d.publish);
    for(const w of wires)w.trigger=BigInt(w.trigger);
    const before=structuredClone({devices,wires});
    const plan=compile(devices,wires,policy);
    assert.deepEqual({devices,wires},before);
    for(const d of devices){
      d.rom.fill(0);
      d.publish=0n;
      for(const watch of d.watches){
        if(watch.op)watch.op[1]^=7;
        if(watch.ram)watch.ram[0][2]^=3;
      }
      d.watches.length=0;
    }
    for(const w of wires){w.scale*=0;w.bias=1;w.trigger=0n}
    wires.length=0;
    const rows=[];
    let safe=false;
    for(const [k,{states,limit,preflight}] of queries.entries()){
      assert.ok(limit<=65536||safe);
      const input=structuredClone(states);
      const r=plan.run(states,limit);
      assert.ok(r.hits.every(x=>typeof x==="bigint"));
      assert.deepEqual(states,input);
      const {mode,steps,compiled,folded,replays}=r.work;
      if(preflight){
        assert.ok(folded>0&&r.elapsed===limit);
        if(policy==="project")assert.ok(compiled>0);
        safe=true;
      }
      const row={...visible(r),mode,steps,compiled,folded,replays};
      if(policy==="project"&&preflight){
        const {clocks,liveBits,history,scratchBits}=plan.info().projection;
        row.projection={clocks,liveBits,history,scratchBits};
      }
      const before=structuredClone(r);
      if(limit>=2&&limit<=65536){
        const cut=1+(k*173+15)%(limit-1);
        assert.deepEqual(visible(r),replay(plan,states,limit,cut));
        assert.deepEqual(r,before);
        assert.deepEqual(states,input);
      }
      rows.push(row);
    }
    records[policy]=rows;
  }
  return records;
}

const inputs=JSON.parse(fs.readFileSync(0,"utf8"));
process.stdout.write(JSON.stringify(inputs.map(run)));
