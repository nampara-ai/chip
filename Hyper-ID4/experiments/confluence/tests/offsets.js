"use strict";
const fs=require("node:fs");
const {createRequire}=require("node:module");
const assert=require("node:assert/strict");
const {isDeepStrictEqual}=require("node:util");
const {example}=require("../../context/train/fit.js");
const prior=require("../../quotient/web/quotient.js");
const file=require.resolve("../web/confluence.js");
const src=fs.readFileSync(file,"utf8");
const clean=q=>({states:q.states,counts:q.counts,hits:q.hits,elapsed:q.elapsed,
  rounds:q.work.rounds,partial:q.work.partial});
function mutant(from,to){
  assert.equal(src.split(from).length,2,from);
  const m={exports:{}};
  new Function("module","require",src.replace(from,to))(m,createRequire(file));
  return m.exports;
}
const big=10n**132n+777n;
function compileInterior(b,s,join){
  const lib=require(file);
  const q=lib.compile(b.devices,b.wires,"confluence");
  q.runBig(s,big);
  assert(q.measure([join.state],1).work.joined);
  assert.deepEqual(q.info().join.donor,join.donor);
  return q;
}
function schedule(){
  const records=[],stats={boards:0,answers:0,positive:0,negative:0,unsafeClock:0,unsafeRound:0,ordinaryShared:0,isolated:0,rebasedToNumber:0};
  const active=require(file);
  for(const width of [6,10,14,16])for(const k of [3,5,7,11,15]){
    const b=example(width,k),s=[b.start],u=structuredClone(s);
    u[0].ram[((width-1)*5+width)&15]^=3;
    const a=active.compile(b.devices,b.wires,"confluence");
    const p=prior.compile(b.devices,b.wires,"quotient");
    a.runBig(s,big);
    assert.deepEqual(clean(a.runBig(u,big)),clean(p.runBig(u,big)));
    const {join,cycle}=a.info();
    if(!join){
      stats.isolated++;
      assert.deepEqual(clean(a.measureBig(u,big)),clean(p.measureBig(u,big)));
      continue;
    }
    const {source,donor}=join;
    const calls=[];
    for(const round of [false,true]){
      const f=round?"rounds":"clocks",kind=round?"measureBig":"runBig";
      const boundary=source[f],lap=cycle[f],huge=boundary+big*lap;
      if(donor[f]>BigInt(Number.MAX_SAFE_INTEGER))stats[round?"unsafeRound":"unsafeClock"]++;
      const at=round?cycle.start:p.measureBig(u,cycle.start).elapsed;
      const set=new Set([boundary-1n,boundary,boundary+1n,boundary+2n,at,at+1n,at+lap-1n,
        at+lap,at+lap+1n,huge-1n,huge,huge+1n,big]);
      for(const v of set)if(v>=0n)calls.push({kind,v});
      const limit=round?2**40:2**48;
      for(const v of [0,limit,limit-1])calls.push({kind:round?"measure":"run",v});
    }
    for(const q of calls){
      q.expected=clean(p[q.kind](u,q.v));
      const x=a[q.kind](u,q.v);
      assert.deepEqual(clean(x),q.expected);
      stats.answers++;
      if(x.work.shared&&typeof q.v==="number")stats.ordinaryShared++;
    }
    if(donor.clocks>BigInt(Number.MAX_SAFE_INTEGER)){
      const x=compileInterior(b,s,join);
      for(const v of [1,2,3,9,100_003,2**48-1]){
        const h=[join.state],got=x.run(h,v);
        assert(got.work.shared);
        assert.equal(got.work.built,0);
        assert.deepEqual(clean(got),clean(p.run(h,v)));
        stats.rebasedToNumber++;
      }
    }
    stats.positive+=Number(source.clocks>donor.clocks);
    stats.negative+=Number(source.clocks<donor.clocks);
    records.push({b,s,u,calls});
    stats.boards++;
  }
  assert(stats.positive&&stats.negative&&stats.unsafeClock&&stats.unsafeRound&&stats.ordinaryShared);
  assert.equal(stats.boards+stats.isolated,20);
  assert(stats.rebasedToNumber);
  return {records,stats};
}
function exercise(lib,records){
  let checked=0;
  for(const {b,s,u,calls} of records){
    const a=lib.compile(b.devices,b.wires,"confluence");
    a.runBig(s,big);
    for(const {kind,v,expected} of calls){
      const x=clean(a[kind](u,v));
      checked++;
      const diffs=Object.keys(x).filter(k=>!isDeepStrictEqual(x[k],expected[k]));
      if(diffs.length)return {checked,kind,diffs};
    }
  }
  return {checked};
}
const {records,stats}=schedule();
const changes=[
  ["round-base","end.rounds+(r.rounds-at.rounds)","r.rounds"],
  ["clock-base","end.clocks+(r.elapsed-at.clocks)","round?r.elapsed:end.clocks+(r.elapsed-at.clocks)"],
  ["rounded-history","end.counts[j]+(v-at.counts[j])","end.counts[j]+(v-BigInt(Number(at.counts[j])))"],
  ["missing-history","end.counts[j]+(v-at.counts[j])","v"],
  ["retain-source","end.counts[j]+(v-at.counts[j])","end.counts[j]+v"],
  ["collapse-wires","v-at.counts[j]","v-at.counts[0]"],
  ["wrong-slot","v-at.counts[j]","v-at.counts[(j+1)%at.counts.length]"],
  ["cross-units","end.counts[j]+(v-at.counts[j])","end.counts[j]+(v-at.rounds)"]
];
const baseline=exercise(require(file),records);
assert.deepEqual(baseline,{checked:stats.answers});
assert.deepEqual(exercise(mutant("v-at.counts[j]","-at.counts[j]+v"),records),baseline);
const witnesses=[];
for(const [label,from,to] of changes){
  const witness=exercise(mutant(from,to),records);
  assert(witness.diffs?.length,label);
  witnesses.push({label,...witness});
}
for(const to of ["at[weight]+remaining+1n","BigInt(Number(at[weight]))+remaining"])
  assert.throws(()=>exercise(mutant("at[weight]+remaining",to),records),/incomplete answer/);
console.log(JSON.stringify({stats,baseline,witnesses,rejectedIncomplete:2},null,2));
