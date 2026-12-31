"use strict";
const assert=require("node:assert/strict");
const {compile,Refusal}=require("../web/confluence.js");
const prior=require("../../context/web/context.js");
const {example,reference}=require("../../context/tests/orbits.js");
const {example:training}=require("../../context/train/fit.js");
const scalar=require("../../dispatch/web/compiler.js");
const {same}=require("../../weighted/tests/deep.js");
const stats={calls:0,intervals:0,probes:0,searches:0,stops:0,cycle:0,independent:0,adapted:0,guards:0};
function check(q,r,n,h){
  same(q,r);
  const w=q.work;
  assert.equal(w.mode,"confluence");
  assert.equal(w.rounds,n);
  assert.equal(w.partial,h);
  assert.equal(w.steps+w.folded,q.elapsed);
  assert(w.steps<=256&&w.probes<=17&&w.comparisons<=13);
  stats.calls++;
  stats.intervals=Math.max(w.intervals,stats.intervals);
  stats.probes=Math.max(w.probes,stats.probes);
  stats.searches=Math.max(w.comparisons,stats.searches);
}
for(let id=0;id<768;id++){
  const b=example(id),r=reference(b),s=[b.state],p=compile(b.devices,b.wires,"confluence");
  for(let j=0;j<r.records.length;j++){
    if(j>3&&j%37!==1&&j+1<r.records.length)continue;
    const expected=r.records[j];
    check(p.measure(s,j),expected,j,0);
    check(p.run(s,expected.elapsed),expected,j,0);
  }
  const target=10n**150n+BigInt(id);
  const wide=q=>({...q,elapsed:BigInt(q.elapsed),counts:q.counts.map(BigInt)});
  if(r.publicReply){
    const t=wide(r.publicReply),n=BigInt(r.records.length-Number(!r.whole)),h=BigInt(r.whole?0:r.steps);
    check(p.runBig(s,target),t,n,h);
    check(p.measureBig(s,target),t,n,h);
    check(p.runBig(s,t.elapsed),t,n,h);
    stats.stops++;
  }else{
    const first=wide(r.records[r.start]),last=wide(r.records.at(-1));
    const copies=(target-BigInt(r.start))/BigInt(r.length);
    const t=wide(r.records[Number(target-copies*BigInt(r.length))]);
    const elapsed=t.elapsed+copies*(last.elapsed-first.elapsed);
    const counts=t.counts.map((v,j)=>v+copies*(last.counts[j]-first.counts[j]));
    check(p.measureBig(s,target),{...t,elapsed,counts},target,0n);
    for(let k=0;k<=3;k++){
      const u=wide(r.p.run(t.states,k));
      check(p.runBig(s,elapsed+u.elapsed),{...u,elapsed:elapsed+u.elapsed,
        counts:counts.map((v,j)=>v+u.counts[j])},target,BigInt(k));
    }
    assert(["independent","cycle"].includes(p.info().tail));
    stats[p.info().tail]++;
  }
  for(let k=3;k>=0;k--){const u=r.p.run(s,k);check(p.run(s,k),u,0,u.elapsed)}
}
function deny(f,reason){
  assert.throws(f,e=>e instanceof Refusal&&e.message===reason);
  stats.guards++;
}
const b=training(8,3),s=[b.start],p=compile(b.devices,b.wires,"confluence"),c=p.diagram(s);
const answer=p.runBig(s,10n**72n);
c.actions[0].leaves[0].counts.fill(13);
c.actions[1].roots.fill(null);
c.stages[0].domains.fill(0);

b.devices[0].rom.fill(0);b.wires.at(-1).bias=3;
same(p.runBig(s,10n**72n),answer);
for(const m of [-1,2**48+1,1.1,1n,NaN,Infinity])assert.throws(()=>p.run(s,m),RangeError);
for(const m of [-1n,1,undefined])assert.throws(()=>p.measureBig(s,m),RangeError);
assert.throws(()=>p.certificate([{...s[0],ram:Array(16)}]),TypeError);
for(let i=0;i<6;i++){
  const b=training(8,1),s=[b.start];
  const a=compile(b.devices,b.wires,"auto");
  if(i===0){
    assert.equal(a.run(s,5).work.mode,"dense");
    assert.equal(a.measure(s,1).work.mode,"dense");
    assert.equal(a.runBig(s,123456789n).work.method,"rank");
    stats.adapted++;
    continue;
  }
  const d=b.devices[0],k=b.start.pc;
  if(i===1)d.rom[k]=0xf0;
  if(i===2){d.rom[k+1]=d.rom[k];d.rom[k]=0xa4}
  if(i===3)d.rom[k+1]=0xe2;
  if(i===4)d.watches[0].ram=[[b.wires[1].digit,1,1]];
  if(i===5)b.wires[0]={...b.wires[0],scale:1,digit:b.wires[1].digit};
  const f=compile(b.devices,b.wires,"confluence"),g=compile(b.devices,b.wires,"compiled");
  deny(()=>f.certificate(s),[null,"no local input","incoming register dependency","incoming flag dependency",
    "unowned RAM observation","unowned wire destination"][i]);
  const q=scalar.compile(b.devices,b.wires,"dense");
  for(const m of [0,10,4096]){
    const reply=g.run(s,m);
    assert(reply.work.confluenceRefusal);
    same(reply,q.run(s,m));
    stats.adapted++;
  }
}
const too=training(6,5,3),u=[too.start],forced=compile(too.devices,too.wires,"confluence");
const guest=10n**35n;
assert(forced.certificate(u).peak>32n);
deny(()=>forced.runBig(u,guest),"interaction index budget");
const expected=prior.compile(too.devices,too.wires).runBig(u,guest);
const actual=compile(too.devices,too.wires).runBig(u,guest);
assert.equal(actual.work.confluenceRefusal,"interaction index budget");
same(actual,expected);
same(forced.run(u,123),scalar.compile(too.devices,too.wires,"dense").run(u,123));
for(const n of Object.values(stats))assert(n>0);
console.log(JSON.stringify(stats));
