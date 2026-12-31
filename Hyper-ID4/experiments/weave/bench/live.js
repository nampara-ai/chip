"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const {edit,load,key,host,hash,stats}=require("./race.js");
const Confluence=require("../../confluence/web/confluence.js");
const Weave=require("../web/weave.js");
const methods=["confluence","weave","dense","auto"];
function run(g,m,timed){
  const {devices,wires}=structuredClone(g.board);
  for(const d of devices)d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const engine=m==="confluence"?Confluence:Weave;
  const n=g.frames.length,answers=Array(n),inputs=Array(n);
  let state=structuredClone(g.start);
  const start=timed?process.hrtime.bigint():0n;
  const p=engine.compile(devices,wires,m,{uses:n});
  for(let j=0;j<n;j++){
    inputs[j]=edit(g,j,state,inputs);
    const r=answers[j]=p.measure([inputs[j]],1);
    state=r.states[0];
  }
  const ns=timed?Number(process.hrtime.bigint()-start):100*(methods.indexOf(m)+1);
  const routed={dense:0,weave:0,confluence:0};
  for(const [j,q] of answers.entries()){
    const {states,hits,counts,elapsed,work:w}=q;
    assert.deepEqual(inputs[j],g.frames[j].input);
    assert.deepEqual({states,hits:hits.map(String),counts:counts.map(String),elapsed:String(elapsed),
      rounds:String(w.rounds),partial:w.partial},g.frames[j].expected);
    assert.equal(w.steps+w.folded,elapsed);
    assert(Object.hasOwn(routed,w.mode));
    if(m!=="auto")assert.equal(w.mode,m);
    else assert.equal(w.mode,w.weavePlan.route);
    routed[w.mode]++;
  }
  return {body:{routed,digest:hash(answers)},ns};
}
function schedule(cases){
  const list=[];
  for(let trial=-1;trial<8;trial++){
    const ids=cases.map(g=>({g,h:hash([trial,g.id])})).sort((a,b)=>a.h<b.h?-1:1);
    for(const {g} of ids)for(const i of [0,1,3,2]){
      const offset=trial+parseInt(hash(g.id).slice(0,4),16)+4;
      list.push({g,m:methods[(i+offset)%4],trial});
    }
  }
  return list;
}
function collect(cases,timed){
  const machine=timed?host():null;
  const rows=schedule(cases).map(({g,m,trial})=>({key:key(g,m),trial,...run(g,m,timed)}));
  const data={machine,rows,inputs:hash(cases),measured:timed};
  return {data,digest:hash(data)};
}
function audit(cases,record,timed){
  assert.equal(record.digest,hash(record.data));
  const {machine,rows,inputs,measured}=record.data;
  assert.equal(inputs,hash(cases));
  assert.equal(measured,timed);
  if(timed){
    assert.match(machine.pin,/^[0-9]+$/);
    assert.equal(machine.omp,"1");
  }
  const seq=schedule(cases),results={};
  assert.equal(rows.length,seq.length);
  for(const [i,{g,m,trial}] of seq.entries()){
    const row=rows[i],k=key(g,m);
    assert.equal(row.key,k);
    assert.equal(row.trial,trial);
    assert(Number.isSafeInteger(row.ns)&&row.ns>0);
    const proof=results[k]??=run(g,m,false).body;
    assert.deepEqual(row.body,proof);
  }
  return results;
}
function report(cases,record,timed){
  const proof=audit(cases,record,timed);
  const scored=Object.fromEntries(methods.map(m=>{
    const part=cases.map(g=>stats(record.data.rows.filter(x=>x.key===key(g,m)&&x.trial>=0).map(x=>x.ns)));
    const sum=part.reduce((s,x)=>s+x.median,0);
    const dense=cases.reduce((s,g)=>s+proof[key(g,m)].routed.dense,0);
    return [m,{sum,dense,part}];
  }));
  const broken=structuredClone(record);
  broken.data.rows[0].body.digest="bad";
  broken.digest=hash(broken.data);
  assert.throws(()=>audit(cases,broken,timed),assert.AssertionError);
  return {digest:record.digest,measured:timed,episodes:record.data.rows.length,
    calls:record.data.rows.length*18,replayed:Object.keys(proof).length*18,scored};
}
const [mode,file]=process.argv.slice(2),cases=load().filter(g=>g.track==="live");
assert.equal(cases.length,8);
if(mode==="measure")console.log(JSON.stringify(collect(cases,true)));
else if(mode==="verify")console.log(JSON.stringify(report(cases,JSON.parse(fs.readFileSync(file)),true)));
else if(mode==="develop"){
  const x=report(cases,collect(cases,false),false);
  assert.deepEqual(methods.map(m=>x.scored[m].sum),[800,1600,2400,3200]);
  console.log(JSON.stringify(methods.map(m=>[m,x.scored[m].dense])));
}else throw Error("mode");
