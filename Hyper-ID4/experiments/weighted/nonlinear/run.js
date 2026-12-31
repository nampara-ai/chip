"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {cases,build,force}=require("./cases.js");
const {oracle}=require("./oracle.js");
const {compile}=require("../web/weighted.js");
const limit=process.argv.includes("--pilot")?4096:262144;
let calls=0,scalar=0;
const plan=b=>compile(b.devices,b.wires,"weighted");
function fields(q,r){
  for(const key of ["elapsed","states","counts","hits"])assert.deepEqual(q[key],r[key],key);
}
function compare(q,r){
  fields(q,r);
  const w=q.work;
  assert.equal(w.compiled+w.steps+w.folded,q.elapsed);
  if(!w.saturated){
    assert.equal(w.rounds,r.rounds);
    assert.equal(w.partial,r.partial);
  }
  assert.equal(w.cuts,0);
  assert.equal(w.periodRounds,0);
  calls++;
}
function direct(o,start,q){
  fields(q,o.scalar(start,q.elapsed));
  scalar++;
}
function short(b){
  const p=plan(b);
  for(let depth=1;depth<=16;depth++){
    const s=force(b,depth),o=oracle(b,s);
    const first=o.at(1n);
    assert.equal(first.elapsed,6+(depth-1)*7);
    for(let t=0;t<=first.elapsed+1;t++){
      const q=p.run([s],t);
      compare(q,o.clock(t));direct(o,s,q);
    }
    const q=p.measure([s],1);
    compare(q,first);direct(o,s,q);
  }
  const o=oracle(b,b.start);
  for(const t of [0,1,31,255,256,4097,65536]){
    const q=p.run([b.start],t);
    compare(q,o.clock(t));direct(o,b.start,q);
  }
}
function record(q,kind,n){
  const w=q.work;
  return {kind,target:n,elapsed:q.elapsed,rounds:w.rounds,partial:w.partial,compiled:w.compiled,
    folded:w.folded,steps:w.steps,builds:w.builds,reuses:w.reuses,top:w.top,saturated:!!w.saturated};
}
function study(spec,i){
  const b=build(spec,i),s=b.start,o=oracle(b,s),p=plan(b);
  const full=o.schedule(2n**64n);
  const r={spec,order:b.order,start:s,subtractions:b.stages.map(x=>Number(x.subtract)),
    increments:b.stages.map(x=>x.operand),bitFailures:o.tables.map(x=>x.bit),ringFailures:o.tables.map(x=>x.ring),
    events:o.tables.slice(0,-1).map(t=>Number(t.prefix[16])),periodClocks:String(full.clocks),trials:[]};
  for(let j=0;j<16;j++)assert.equal(full.visits[j]%16n,0n);
  short(b);
  const probes=[["clock",65536]];
  for(let e=8;e<=40;e+=2)probes.push(["round",2**e]);
  for(let e=44;e<=48;e+=2)probes.push(["clock",2**e]);
  for(const [kind,n] of probes){
    const measure=kind==="round";
    const q=measure?p.measure([s],n):p.run([s],n);
    const expected=measure?o.at(BigInt(n)):o.clock(n);
    compare(q,expected);
    const current=record(q,kind,n);
    r.trials.push(current);
    if(current.saturated||current.builds+current.reuses>limit){
      r.status=current.saturated?"saturation":"work limit";
      return r;
    }
    if(n===2**40||n===2**48){
      assert(current.top>0&&current.folded>0&&current.steps===0);
      current.state=q.states[0];current.counts=q.counts;
    }
  }
  r.offsets=0;
  for(const rounds of [1n<<16n,1n<<32n,1n<<40n]){
    for(const delta of [-1n,0n,1n]){
      const boundary=o.at(rounds+delta).elapsed;
      for(const k of [-1,0,1]){
        const t=boundary+k;
        compare(p.run([s],t),o.clock(t));r.offsets++;
      }
    }
  }
  r.status="complete";
  return r;
}
const records=[];
for(const [i,s] of cases.entries()){
  const result=study(s,i);
  records.push(result);
  const last=result.trials.at(-1);
  console.error("Case",i,result.status,last.kind,last.target,last.builds+last.reuses);
}
const output=JSON.stringify({limit,calls,scalar,records},null,2)+"\n";
const file=process.argv.slice(2).find(f=>!f.startsWith("--"));
if(file)assert.equal(output,fs.readFileSync(file,"utf8"));
else process.stdout.write(output);
console.error("Compared",calls,"compiler results and",scalar,"independent dense executions");
