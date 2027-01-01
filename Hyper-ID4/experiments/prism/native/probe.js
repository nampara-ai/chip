"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const {compile}=require("../web/prism.js");
const cases=fs.readFileSync(process.argv[2],"utf8").trim().split("\n");
const small=x=>Number.isSafeInteger(x)&&x>=0;
fs.writeFileSync(1,String(cases.length)+"\n");
for(const line of cases){
  const {board,inputs,header}=JSON.parse(line);
  const {devices,wires}=board;
  for(const device of devices)device.publish=BigInt(device.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const original=structuredClone({board,inputs});
  const plan=compile(devices,wires,"prism");
  const output=[];
  function ask(s,kind,n){
    const wide=kind.endsWith("Big");
    const q=plan[kind]([s],wide?BigInt(n):n);
    const {states,hits,elapsed,counts,work}=q;
    const {rounds,partial,steps,folded}=work;
    assert.equal(work.mode,"prism");
    assert.equal(states.length,1);
    assert.equal(hits.length,1);
    assert.equal(typeof hits[0],"bigint");
    assert.equal(counts.length,wires.length);
    for(const v of [elapsed,rounds,partial,steps,folded,...counts])
      assert(wide?typeof v==="bigint"&&v>=0n:small(v));
    assert.equal(steps+folded,elapsed);
    const {pc,regs,flags,ram}=states[0];
    assert(small(pc)&&pc<256&&small(regs)&&regs<65536&&small(flags)&&flags<16);
    assert.equal(ram.length,16);
    let packed=0n;
    for(let j=15;j>=0;j--){
      assert(small(ram[j])&&ram[j]<16);
      packed=16n*packed+BigInt(ram[j]);
    }
    output.push([pc,regs,flags,packed,hits[0],elapsed,rounds,partial,...counts].join(" "));
    return Number(elapsed);
  }
  for(const s of inputs){
    const end=ask(s,"measure",2);
    assert(end>0&&end<=512);
    for(let t=0;t<=end+1;t++)ask(s,t%2?"runBig":"run",t);
  }
  for(let j=0;j<72;j++){
    const s=structuredClone(inputs[0]);
    if(j<64)s.ram[j>>2]^=1<<(j%4);
    else if(j<68)s.regs^=1<<(j-64);
    else s.flags^=1<<(j-68);
    const first=ask(s,"measure",1);
    assert(first>0&&first<=256);
    ask(s,"run",first-1);
    ask(s,"runBig",first+1);
    ask(s,"measureBig",33);
  }
  assert.deepEqual({board,inputs},original);
  fs.writeFileSync(1,header+output.join("\n")+"\n");
}
