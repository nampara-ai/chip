"use strict";
const {readFileSync}=require("node:fs");
const {resolve}=require("node:path");
const {createHash}=require("node:crypto");
const assert=require("node:assert/strict");
const os=require("node:os");
const [mode,key,...files]=process.argv.slice(2);
if(mode==="--help"){
  console.log("node lift/trial.js run KEY\nnode lift/trial.js check KEY FILE1 FILE2 FILE3\nUse 32 lowercase hexadecimal digits. Pin run to one CPU and set OMP_NUM_THREADS=1.");
  process.exit(0);
}
assert.match(key??"",/^[a-f0-9]{32}$/);
assert(mode==="run"&&files.length===0||mode==="check"&&files.length===3);
const source=readFileSync(resolve(__dirname,"../transfer/check.js"),"utf8");
const sha=createHash("sha256").update(source).digest("hex");
assert.equal(sha,"4a3131126c83bfcaacaca7bbe4d543e961cbdca4d6d7a2daafc5e7cfff2d1fde");
const start=source.indexOf("const sha="),end=source.indexOf("function trial(");
assert(start>0&&end>start);
const oracle=new Function("KEY","createHash","assert",'"use strict";\n'+source.slice(start,end)+
  "return {design,fibonacci,calendar,reference,digest,json,wide,deep};")(key,createHash,assert);
const {design,fibonacci,calendar,reference,digest,json,wide,deep}=oracle;
const {compile}=require("./compile.js");
const now=()=>process.hrtime.bigint();
const host={cpu:os.cpus()[0].model,node:process.version,os:os.release(),threads:process.env.OMP_NUM_THREADS||"",
  affinity:readFileSync("/proc/self/status","utf8").match(/^Cpus_allowed_list:\s*(\S+)$/m)[1]};
const families=["fib","sparse","dense"],deadlines=[wide,wide+1n,deep];
const names=["first","plus","deep"];
const rows=[];
let faults=0;
function inspect(result,x,input,expected){
  assert.deepEqual(x,input);
  assert.deepEqual(result.state,expected.state);
  assert.deepEqual(result.hit,expected.hit);
  const route=result.work.route;
  assert.equal(route,"feedback");
  return route;
}
function controls(answer,input,expected){
  for(const edit of [
    a=>a.state.t++,a=>a.state.parts[0].age++,a=>a.state.parts[0].q++,a=>a.state.parts[0].x[0]^=1,
    a=>a.state.parts.at(-1).pulses++,a=>a.state.parts[0].rounds++,a=>a.state.counts[0]++,
    a=>a.state.calls++,a=>a.state.clocks++,a=>a.hit={},a=>a.work.route="prefix",
    a=>a.work.route="cached",(_,s)=>s.parts[0].x[0]^=1
  ]){
    const a=structuredClone(answer),s=structuredClone(input);
    edit(a,s);
    assert.throws(()=>inspect(a,s,input,expected),assert.AssertionError);
    faults++;
  }
}
function trial(family,i){
  const g=design(family,i),{spec,s}=g,input=digest([spec,s]);
  const ref=family==="fib"?fibonacci(g):calendar(g);
  const expected=deadlines.map(t=>reference(g,ref,t));
  const answers=digest([deadlines,expected]);
  const inputs=deadlines.map(()=>structuredClone(s));
  const t0=now();
  const p=compile(spec);
  const t1=now();
  const law=p.feedback(s);
  const t2=now();
  const cost=law.cost(),accepted=cost.accepted;
  assert.equal(typeof accepted,"boolean");
  const ns={compile:Number(t1-t0),feedback:Number(t2-t1)};
  const routes=[];
  let type=null,reason=null;
  if(accepted){
    const output=[];
    for(let j=0;j<deadlines.length;j++){
      const t=deadlines[j],x=inputs[j];
      const before=now();
      const y=law.advance(x,t);
      const after=now();
      ns[names[j]]=Number(after-before);
      if(j===0)ns.paid=Number(after-t0);
      output.push(y);
    }
    type=law.info().local[0].type;
    assert(typeof type==="string"&&type.length);
    for(const [j,y] of output.entries())routes.push(inspect(y,inputs[j],s,expected[j]));
    if(mode==="check"&&!faults)controls(output[0],s,expected[0]);
  }else{
    reason=law.info().reason||cost.reason;
    assert(typeof reason==="string"&&reason.length);
  }
  assert.equal(digest([spec,s]),input);
  return {facts:{family,i,input,answers,accepted,type,reason,routes},ns};
}
function summary(data){
  const stats={};
  for(const f of ["all",...families]){
    const panel=data.filter(r=>f==="all"||r.facts.family===f);
    const ok=panel.filter(r=>r.facts.accepted);
    const no=panel.filter(r=>!r.facts.accepted);
    const types=Object.create(null);
    for(const r of ok)types[r.facts.type]=(types[r.facts.type]||0)+1;
    const medianNs={};
    for(const k of ["compile","feedback","first","paid","plus","deep"]){
      const times=ok.map(r=>r.ns[k]).sort((a,b)=>a-b);
      const n=times.length;
      medianNs[k]=n?(times[(n-1)>>1]+times[n>>1])/2:null;
    }
    stats[f]={graphs:panel.length,accepted:ok.length,types:{...types},
      refused:no.map(r=>[r.facts.family,r.facts.i,r.facts.reason]),
      references:panel.length*3,checked:ok.length*3,medianNs,
      maxPaidNs:ok.length?Math.max(...ok.map(r=>r.ns.paid)):null,
      atLeastOneSecond:ok.filter(r=>r.ns.paid>=1e9).map(r=>[r.facts.family,r.facts.i])};
  }
  return stats;
}
function validate(data){
  const fields=(o,keys)=>assert.deepEqual(Object.keys(o).sort(),keys.slice().sort());
  fields(data,["key","sha","host","deadlines","rows","summary"]);
  assert.equal(data.key,key);
  assert.equal(data.sha,sha);
  assert.deepEqual(data.deadlines,deadlines.map(String));
  fields(data.host,Object.keys(host));
  assert(Object.values(data.host).every(v=>typeof v==="string"&&v));
  assert.equal(data.host.threads,"1");
  assert.match(data.host.affinity,/^\d+$/);
  assert(Array.isArray(data.rows)&&data.rows.length===24);
  for(const [j,r] of data.rows.entries()){
    fields(r,["facts","ns"]);
    assert.deepEqual(r.facts,rows[j].facts);
    const ns=r.ns;
    fields(ns,r.facts.accepted?["compile","feedback","first","paid","plus","deep"]:["compile","feedback"]);
    assert(Object.values(ns).every(v=>Number.isSafeInteger(v)&&v>0));
    if(r.facts.accepted)assert(ns.paid>=ns.compile+ns.feedback+ns.first);
  }
  assert.deepEqual(data.summary,summary(data.rows));
}
function main(){
  if(mode==="run"){
    assert.equal(host.threads,"1");
    assert.match(host.affinity,/^\d+$/);
  }
  for(const family of families)for(let i=0;i<8;i++){
    try{rows.push(trial(family,i))}
    catch(e){console.error({key,family,i});throw e}
  }
  if(mode==="run"){
    const data={key,sha,host,deadlines:deadlines.map(String),rows,summary:summary(rows)};
    validate(structuredClone(data));
    console.log(json(data));
    return;
  }
  const edits=[
    d=>d.key+="a",d=>d.sha="",d=>d.host.affinity="1-4",d=>d.host.threads="2",d=>d.deadlines.pop(),
    d=>d.rows.pop(),d=>d.rows.reverse(),d=>d.rows[0].facts.input="",d=>d.rows[8].facts.answers="",
    d=>d.rows[16].facts.accepted=!d.rows[16].facts.accepted,d=>d.rows[15].facts.type="invalid",
    d=>d.rows[7].facts.reason="invalid",d=>d.rows[3].facts.routes.push("cached"),
    d=>d.rows[20].ns.feedback=0,d=>d.rows[0].ns.compile=2**54,d=>delete d.rows[2].ns.feedback,
    d=>d.summary.all.checked++,d=>d.summary.fib.accepted++,d=>d.summary.dense.medianNs.paid=-1,
    d=>d.summary.sparse.refused.push([])
  ];
  const j=rows.findIndex(r=>r.facts.accepted);
  if(j>=0)edits.push(d=>d.rows[j].ns.paid=1,d=>d.rows[j].ns.deep=-1,d=>delete d.rows[j].ns.plus);
  const seen=new Set(),reports=[];
  let first;
  for(const file of files){
    const doc=JSON.parse(readFileSync(file,"utf8"));
    validate(doc);
    first??=doc.host;
    assert.deepEqual(doc.host,first);
    assert(!seen.has(digest(doc.rows)));
    seen.add(digest(doc.rows));
    for(const edit of edits){
      const copy=structuredClone(doc);
      edit(copy);
      assert.throws(()=>validate(copy),assert.AssertionError);
    }
    reports.push(doc.summary.all);
  }
  console.log(json({key,ledgers:seen.size,answerFaults:faults,ledgerFaultsEach:edits.length,reports}));
}
main();
