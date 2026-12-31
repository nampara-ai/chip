"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const Old=require("../../dispatch/web/model.js");
const {direct,tick,vector,random,mutate}=require("../../dispatch/tests/yard.js");
const html=fs.readFileSync(process.argv[2]||"Projection.html","utf8");
const scripts=Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g),m=>m[1]);
assert.equal(scripts.length,4);
function railway(change=""){
  const context=vm.createContext({performance,structuredClone});
  const marker='const a=run(Projection,this.policy),b=run(ID4,"dense");';
  assert.equal(scripts[2].split(marker).length,2);
  for(const source of scripts.slice(0,3))vm.runInContext(source.replace(marker,marker+change),context);
  return vm.runInContext("Railway",context);
}
const Train=railway(),plain=x=>JSON.parse(JSON.stringify(x));
const stats={intervals:0,seeks:0,imports:0,probes:0,offsets:0,corrupt:0};
function same(a,b){
  assert.equal(a.dump(),b.dump());
  assert.deepEqual(plain(a.states),b.states);
  const r=a.read(),s=b.read();
  assert.equal(r.beat,s.beat);
  assert.equal(r.end,s.end);
  assert.equal(r.visibility,s.visibility);
  assert.deepEqual(plain(r.stations),s.stations);
  assert.deepEqual(plain(r.moves),s.moves);
  for(const k of ["signals","events"])assert.equal(r.work[k],s.work[k]);
  const w=r.work;
  assert.ok(w.steps+w.compiled+w.folded>=w.clocks*a.states.length);
  if(!w.replays)assert.equal(w.steps+w.compiled+w.folded,w.clocks*a.states.length);
  if(w.compiled)assert.ok(w.projection);
}
function clearProbe(a,deadline){
  const before=a.dump(),ports=plain(a.states),sent=plain(a.sent),work=plain(a.read().work),plan=a.plan;
  const result=a.probe(deadline);
  assert.equal(a.dump(),before);
  assert.equal(a.plan,plan);
  assert.deepEqual(plain(a.states),ports);
  assert.deepEqual(plain(a.sent),sent);
  assert.deepEqual(plain(a.read().work),work);
  assert.equal(result.states.length,a.states.length);
  if(!deadline)assert.deepEqual(plain(result.states),ports);
  stats.probes++;
  return result;
}
const options=["project","auto","legacy"];
for(const policy of options){
  const a=new Train(policy),b=new Old();
  for(const deadline of [0,1,18,19,20,26,27,28,100001,2**20]){
    const r=clearProbe(a,deadline);
    assert.equal(r.clocks,deadline);
    assert.equal(r.signals,0);
    if(deadline<=19)assert.equal(r.transfers,deadline===19?6:0);
  }
  for(const view of ["switches","all"]){
    a.observe(view);b.observe(view);
    for(const deadline of [18,19,20,9999]){
      const r=clearProbe(a,deadline);
      assert.equal(r.clocks,Math.min(19,deadline));
      assert.equal(r.signals,deadline<19?0:view==="all"?6:2);
      assert.equal(r.transfers,deadline<19?0:6);
    }
    a.advance(2003);b.advance(2003);
    same(a,b);a.reset();b.reset();
  }
  for(const deadline of [-1,1.5,2**20+1])assert.throws(()=>a.probe(deadline));
  assert.throws(()=>a.select("wrong"));
  a.advance(100000);b.advance(100000);same(a,b);
  const w=a.read().work;
  if(policy==="legacy")assert.equal(w.compiled,0);
  else{
    assert.ok(w.compiled&&w.folded);
    assert.ok(w.projection.liveBits>0&&w.projection.liveBits<92*a.states.length);
    assert.ok(w.projection.constantBits+w.projection.liveBits<=92*a.states.length);
    assert.ok(w.projection.clocks>0&&w.projection.history>=0);
  }
  const d=direct();
  tick(d,100000);
  assert.deepEqual(plain(a.states),vector(d));
  assert.deepEqual(plain(a.sent),d.sent);
  const both={
    edit(i,e){a.edit(i,e);b.edit(i,e)},
    observe(v){a.observe(v);b.observe(v)}
  };
  const rng=random(98314);
  for(let i=0;i<84;i++){
    mutate(both,d,rng);
    const n=1+rng(i%7===0?1709:95);
    if(i%11===0){
      const before=a.dump();
      a.select(options[rng(3)]);
      assert.equal(a.dump(),before);
    }
    if(i%5===0)clearProbe(a,1223+rng(15004));
    a.advance(n);b.advance(n);
    tick(d,n);
    same(a,b);
    assert.deepEqual(plain(a.states),vector(d));
    assert.deepEqual(plain(a.sent),d.sent);
    assert.equal(a.read().work.events,d.events);
    assert.equal(a.read().work.signals,d.signals);
    stats.intervals++;
  }
  const start=a.dump(),end=a.end;
  for(const t of [0,100003,end-1,13,100000,end]){
    a.seek(t);b.seek(t);same(a,b);stats.seeks++;
    const prior=a.dump();
    a.select(policy);
    assert.equal(a.dump(),prior);
    const saved=new Train(policy),previous=new Old();
    saved.load(b.dump());previous.load(a.dump());
    same(saved,previous);
    assert.deepEqual(plain(saved.states),b.states);
    assert.equal(saved.policy,policy);
    stats.imports++;
    if(end-t<=100000&&end>t){
      saved.advance(end-t);previous.advance(end-t);same(saved,previous);
      assert.equal(saved.dump(),start);
    }
  }
  a.seek(99005);b.seek(99005);
  both.edit(5,{next:2});
  assert.equal(a.end,99005);
  assert.throws(()=>a.seek(end));
  a.advance(100000);b.advance(100000);same(a,b);
}
const sweep=new Train("project");
sweep.advance(37);
sweep.edit(5,{next:2});
sweep.edit(3,{dwell:9});
sweep.edit(1,{delta:1});
const width=sweep.clocksPerBeat;
for(let i=0;i<width;i++){
  const span=width*1009+i;
  const hit=clearProbe(sweep,span);
  assert.equal(hit.clocks,span);
  assert.equal(hit.mode,"project");
  stats.offsets++;
}
for(const [fault,expected] of [
  ["a.elapsed++;",/Clock/],["a.hits[4]^=1n<<63n;",/signal/],["a.counts[2]++;",/Transfer/],
  ["a.states[1].pc^=1;",/State/],["a.states[6].regs^=256;",/State/],
  ["a.states[7].flags^=8;",/State/],["a.states[3].ram[15]^=1;",/State/]
]){
  const Corrupt=railway(fault);
  assert.throws(()=>new Corrupt().probe(137),expected);
  stats.corrupt++;
}
const long=new Train();
for(let i=0;i<100;i++)long.advance(100000);
assert.equal(long.beat,10000000);
const older=new Old();
older.load(long.dump());
assert.deepEqual(plain(long.states),older.states);
assert.deepEqual(plain(long.sent),older.sent);
assert.throws(()=>long.advance(1));
console.log(JSON.stringify({...stats,limit:long.beat}));
