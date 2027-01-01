"use strict";
const assert=require("node:assert/strict");
const {compile,Refusal}=require("../web/select.js");
const Dispatch=require("../../dispatch/web/compiler.js");
const {panels,trial,validate,summarize}=require("../lab/selector.js");
const devices=(rom,watches=[],publish=0n)=>[{rom,watches,publish}];
const state=(pc=0,regs=16)=>[{pc,regs,flags:0,ram:Array(16).fill(0)}];
const statistics={direct:0,wide:0,split:0,segments:0,checkpoint:0,charges:0};
function compare(q,r){
  assert.equal(q.complete,true);
  assert.deepEqual(q.states,r.states);
  assert.deepEqual(q.hits,r.hits);
  assert.equal(q.status,r.hits.some(Boolean)?"published":"deadline");
  assert.deepEqual(q.counts.map(BigInt),r.counts.map(BigInt));
  assert.equal(BigInt(q.elapsed),BigInt(r.elapsed));
  if(q.states.length===1)assert.equal(q.work.steps+q.work.folded,q.elapsed);
  if(q.work.mode==="segments")statistics.segments++;
  if(q.work.mode==="checkpoint")statistics.checkpoint++;
}
function check(plan,dense,s,n,wide=false){
  const input=structuredClone(s);
  const q=wide?plan.runBig(s,BigInt(n)):plan.run(s,n);
  const r=dense.run(input,n);
  assert.equal(r.work.steps,Number(r.elapsed)*input.length);
  assert.deepEqual(input,s);
  assert.equal(typeof q.elapsed,wide?"bigint":"number");
  compare(q,r);
  statistics.direct++;
  if(wide)statistics.wide++;
  return q;
}
function history(){
  const board=devices([0,255]);
  const p=compile(board,[],{native:false,uses:10});
  const d=Dispatch.compile(board,[],"dense"),s=state();
  board[0].rom.fill(0);
  const original=check(p,d,s,4097);
  const expected=structuredClone(original.states);
  original.states[0].ram.fill(12);
  original.states[0].pc=100;
  original.work.chronicleSelection.cap=1;
  const q=check(p,d,s,4097,true);
  assert.deepEqual(q.states,expected);
  assert.equal(q.work.mode,"checkpoint");
  assert.equal(q.work.steps,0n);
  assert.equal(check(p,d,s,4098).work.steps,1);
  assert.equal(check(p,d,s,4096).work.chronicleSelection.visits,4);
  for(const k of ["regs","flags","pc","ram"]){
    const max=k==="ram"?16:1;
    for(let i=0;i<max;i++){
      const changed=structuredClone(s);
      if(k==="ram")changed[0].ram[i]=1;
      else changed[0][k]^=1;
      const r=check(p,d,changed,4097,i%2===0);
      assert.equal(r.work.chronicleSelection.visits,1);
      assert.notEqual(r.work.mode,"checkpoint");
      assert.notDeepEqual(r.states,expected);
    }
  }
  const {selector:t}=p.info();
  assert.equal(t.profiles,8);assert(t.evictions>0);
  assert(t.checkpoints<=8*8);
  t.profiles=0;
  assert.equal(p.info().selector.profiles,8);
  const never=compile(devices([240]),[],{checkpoints:0,probeLimit:0,native:false});
  const first=never.runBig(s,1n<<128n);
  assert.deepEqual(first.states,s);
  assert.equal(never.runBig(s,(1n<<128n)+1n).work.chronicleSelection.probeUnits,0);
  assert.equal(never.info().selector.checkpoints,0);
  const simple=compile(devices([240]),[],{native:false,uses:10});
  const large=(1n<<512n)+17n;
  assert.deepEqual(simple.runBig(s,large).states,s);
  const second=simple.runBig(s,large+1n);
  assert.equal(second.work.mode,"checkpoint");
  assert.equal(second.work.folded,large);
  assert.equal(second.work.steps,1n);
  assert.deepEqual(second.states,s);
  assert.throws(()=>simple.run(s,2**49),RangeError);
  assert.throws(()=>simple.runBig(s,-1n),RangeError);
  assert.throws(()=>simple.run(s,1n),RangeError);
  assert.throws(()=>simple.runBig(s,1),RangeError);
  assert.throws(()=>simple.run([{...s[0],ram:[1]}],1),TypeError);
  assert.throws(()=>simple.run([{...s[0],flags:16}],1),RangeError);
  for(const opt of [{checkpoints:65},{probeWeight:0},{probeLimit:-1},{probeLimit:0.5}])
    assert.throws(()=>compile(devices([240]),[],opt),RangeError);
}
function externallyVisible(){
  const base=state();
  const x=devices([192,193,254],[{op:[255,192]},{op:[255,193]}],2n);
  const w=[{source:0,target:0,index:0,digit:1,trigger:2n,field:"ram",mode:"add",scale:1,bias:2}];
  for(const [devices,wires,s] of [[x,w,base],[x,[],base],[x.concat(x),[],base.concat(base)],
    [[{...x[0],publish:0n}],w,base]]){
    const p=compile(devices,wires,{native:false,uses:32}),d=Dispatch.compile(devices,wires,"dense");
    for(const t of [0,1,2,5,1024,2048,4096]){
      const q=check(p,d,s,t,t%2===0);
      assert(!q.work.chronicleSelection);
    }
    assert.equal(p.info().selector.profiles,0);
  }
  const slow=devices([0,17,210,254]),plan=compile(slow,[],{native:false});
  const ref=Dispatch.compile(slow,[],"dense").run(base,300);
  for(const q of [plan.measure(base,1),plan.measureBig(base,1n)])compare(q,ref);
  assert.equal(plan.info().selector.delegated,2);
  assert.throws(()=>compile(devices([0,240]),[]).measure(base,1),Refusal);
}
function directSuite(){
  let z=101;
  function draw(limit){
    z=(Math.imul(z,1664525)+1013904223)>>>0;
    return Math.floor(z*limit/2**32);
  }
  for(let m=0;m<32;m++){
    const bytes=Array.from({length:256},()=>draw(256)),pc=m<8?256-m-1:draw(256);
    const s=state(pc,draw(65536));
    const size=3+draw(6);
    for(let j=0;j<size-1;j++)bytes[(pc+j)&255]=draw(208);
    bytes[(pc+size-1)&255]=257-size;
    const board=devices(bytes),p=compile(board,[],{native:false,uses:128});
    const dense=Dispatch.compile(board,[],"dense");
    s[0].flags=draw(16);s[0].ram=s[0].ram.map(()=>draw(16));
    for(const n of [0,1,2,15,31,63,127,257,513,1024,2049,2050,2060,2100,4096,8192]){
      const q=check(p,dense,s,n,draw(2)===0);
      const k=draw(n+1);
      const x=check(p,dense,s,k,true);
      const y=check(p,dense,x.states,n-k,false);
      assert.deepEqual(y.states,q.states);
      statistics.split++;
    }
  }
}
function bounded(){
  const s=state(),board=devices([176,17,192,253]);
  const options={probeLimit:1,uses:10,native:false,checkpoints:0};
  const p=compile(board,[],options),d=Dispatch.compile(board,[],"dense");
  let units=0,nanos=0;
  for(const t of [3072,3073,3079,3080]){
    const q=check(p,d,s,t);
    const b=q.work.chronicleSelection;
    if(b.discarded){
      statistics.charges++;
      assert.equal(b.probeUnits,b.cap);
      units+=b.probeUnits;nanos+=b.probeNs;
    }
    if(t===3072)assert(b.discarded);
    if(t===3073||t===3079)assert(!b.cap);
  }
  const stats=p.info().selector;
  assert.equal(stats.discardedUnits,units);
  assert.equal(stats.discardedNs,nanos);
  assert.equal(stats.overruns,statistics.charges);
  assert(stats.overruns>=1);
}
function campaigns(){
  for(const panel of panels()){
    const a=trial(panel,"auto").totals,b=trial(panel,"adaptive").totals;
    assert.equal(a.steps+a.folded,b.steps+b.folded);
    if(panel.name==="arrival"){
      assert(b.probes>0&&b.steps<a.steps&&b.modes.checkpoint>0&&b.modes.segments>0);
      statistics.arrival={calls:panel.truth.length,auto:a.steps,selected:b.steps};
    }
    if(panel.name==="changing")assert(b.overruns>0&&b.discarded>0);
    if(panel.name==="edits")assert.equal(b.probes,0);
  }
  const row={elapsed:100,build:5,initial:10,probe:8,discarded:5};
  const rows=[...Array(2)].map(()=>({auto:row,fixed:row,probe:row,adaptive:{...row,elapsed:50}}));
  assert.equal(summarize(rows).adaptive.pairedAutoRatio,2);
  const bad=structuredClone(rows[0]);
  bad.adaptive.probe=1;
  assert.throws(()=>validate([bad],1),assert.AssertionError);
}
history();
externallyVisible();
bounded();
directSuite();
campaigns();
console.log(JSON.stringify(statistics));
