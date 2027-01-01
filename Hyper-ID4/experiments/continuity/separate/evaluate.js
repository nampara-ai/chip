"use strict";
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {createHash}=require("node:crypto");
const {compile}=require("../web/continuity.js");
const direct=require("../../dispatch/web/compiler.js");
const {reference,edges,native}=require("./measurements.json");
const bytes=readFileSync(__dirname+"/../../../build/continuity/separate/nested.rom");
assert.equal(createHash("sha256").update(bytes).digest("hex"),reference.rom);
const d=[{rom:[...bytes],watches:[],publish:0n}],reset=[{pc:0,regs:0,flags:0,ram:Array(16).fill(0)}];
const t=reference.cycles,rows=reference.rows,slow=direct.compile(d,[],"dense");
const span=rows.map((row,i)=>rows.slice(i).reduce((n,r)=>n+r.ticks,0)/row.initializations);
assert(span.every(Number.isSafeInteger));assert.equal(span[0]+2,t);
function check(r,target){
  assert.equal(r.complete,true);assert.equal(r.status,"deadline");
  assert.equal(r.elapsed,target);assert.equal(r.work.steps+r.work.folded,target);
  assert.deepEqual(r.counts,[]);assert.deepEqual(r.hits,[0n]);
}
function fields(row){
  return {pc:row.pc,regs:row.registers,flags:row.flags,ram:[...row.ram].reverse().map(x=>parseInt(x,16))};
}
function referenceAt(n){
  let s=structuredClone(reset[0]);
  while(n>0&&s.pc!==reference.halt){
    const level=(s.pc-2)/19;
    if(Number.isInteger(level)&&level>=0&&level<rows.length&&span[level]<=n){
      s.pc=level?s.pc-13:reference.halt;
      s.ram.fill(15,0,2*(rows.length-level));s.regs=31;s.flags=4;
      n-=span[level];
    }else{
      s=slow.run([s],1).states[0];n--;
    }
  }
  return s;
}
function verify(){
  const p=compile(d,[]);
  const targets=new Set([0,1,2,t,t-1,t-2,t+1]);
  for(const row of [native[0],...edges])assert.deepEqual(referenceAt(row.cycles),fields(row));
  for(const k of span)for(const h of [-1,0,1])targets.add(t-k+h);
  for(let j=0;j<512;j++){
    const b=createHash("sha256").update(bytes).update(String(j)).digest().readBigUInt64LE();
    targets.add(Number(b%BigInt(t+1)));
  }
  const digest=createHash("sha256");
  let split=0,extra=0;
  for(const n of targets){
    const s=referenceAt(n);
    const q=p.run(reset,n);
    check(q,n);assert.deepEqual(q.states,[s]);digest.update(JSON.stringify(s));
    if(n<100000){assert.deepEqual(slow.run(reset,n).states,[s]);extra++}
    if(n<t&&split<96){
      const tail=BigInt(t-n),answer=p.runBig(q.states,tail);
      check(answer,tail);assert.deepEqual(answer.states,[fields(native[0])]);split++;
    }
  }
  for(let i=0;i<16;i++){
    const a=structuredClone(reset);a[0].ram[i]=15;
    const r=p.run(a,t);check(r,t);assert.deepEqual(r.states,[fields(native[0])]);
  }
  return {checkpoints:targets.size,resumptions:split,scalar:extra,initialEdits:16,digest:digest.digest("hex")};
}
function packet(r){
  const {mode,steps,folded,reused,entries,largest}=r.work;
  return {mode,steps,folded,reused,entries,largest:Number(largest),end:r.states[0]};
}
function race(){
  const samples=[],now=process.hrtime.bigint;
  for(let i=0;i<17;i++){
    const a=now(),p=compile(d,[]),r=p.run(reset,t),b=now(),q=p.run(reset,t),c=now();
    for(const v of [r,q]){check(v,t);assert.equal(v.work.mode,"segments");assert.deepEqual(v.states,[fields(native[0])])}
    samples.push({fresh:Number(b-a),repeat:Number(c-b),a:packet(r),b:packet(q)});
  }
  return samples;
}
function audit(data){
  assert.equal(data.samples.length,17);
  const p=compile(d,[]),a=p.run(reset,t),b=p.run(reset,t);
  for(const sample of data.samples){
    assert.deepEqual(sample.a,packet(a));assert.deepEqual(sample.b,packet(b));
    for(const k of ["fresh","repeat"])assert(Number.isSafeInteger(sample[k])&&sample[k]>0);
  }
  assert.deepEqual(data.checks,verify());
  for(const k of ["fresh","repeat"]){
    const v=data.samples.map(x=>x[k]).sort((a,b)=>a-b);
    console.error(k,v[0],v[8],v[16]);
  }
}
if(process.argv[2]==="race"){
  const samples=race();
  const data={samples,checks:verify(),node:process.version};
  audit(data);console.log(JSON.stringify(data,null,2));
}else if(process.argv[2]==="check")audit(require(process.argv[3]||"./evaluation.json"));
else console.log(verify());
