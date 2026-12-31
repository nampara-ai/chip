"use strict";
const fs=require("node:fs");
const {execFileSync}=require("node:child_process");
const assert=require("node:assert/strict");
const {methods,load,run,key,host,hash,stats,audit}=require("./race.js");
const metrics=["heapUsed","arrayBuffers","external","rss"];
function reading(timed,i){
  if(!timed)return {heapUsed:8192+[0,2048,16][i],arrayBuffers:0,external:1024,rss:16384};
  global.gc();
  global.gc();
  const memory=process.memoryUsage();
  return Object.fromEntries(metrics.map(k=>[k,memory[k]]));
}
function child(method,timed){
  const {cases,plans}=JSON.parse(fs.readFileSync(0));
  const charge=keep=>{
    for(const g of cases){
      const {body}=run(g,method,false,false,keep);
      assert.deepEqual(body,plans[key(g,method)]);
    }
  };
  const keep=[];
  charge(keep);
  keep.length=0;
  const initial=reading(timed,0);
  charge(keep);
  const retained=reading(timed,1);
  const live=keep.reduce((s,p,i)=>{
    const v=p.info();
    return s+(method==="quotient"?v.intervals+cases[i].oracle.lengths[2]:v.live);
  },0);
  const held=keep.length;
  keep.length=0;
  const released=reading(timed,2);
  return {initial,retained,released,live,held,method,machine:timed?host():null};
}
function order(){
  const items=[];
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)items.push(methods[(i+j)%3]);
  return items;
}
function trial(cases,ledger,timed){
  const input=JSON.stringify({cases,plans:ledger.data.plans});
  const rows=[];
  for(const method of order()){
    let entry;
    if(!timed)entry=rows.find(x=>x.method===method);
    if(!entry)entry=JSON.parse(execFileSync(process.execPath,["--expose-gc",__filename,timed?"sample":"dry",method],{input}));
    rows.push(entry);
  }
  const data={rows,ledger:ledger.digest,measured:timed};
  return {data,digest:hash(data)};
}
function validate(cases,ledger,result,timed){
  const {data,digest}=result;
  assert.equal(digest,hash(data));
  assert.equal(data.ledger,ledger.digest);
  assert.equal(data.measured,timed);
  assert.deepEqual(data.rows.map(x=>x.method),order());
  for(const row of data.rows){
    assert.equal(row.held,cases.length);
    assert.deepEqual(row.machine,timed?ledger.data.machine:null);
    assert.equal(row.live,cases.reduce((s,g)=>s+ledger.data.plans[key(g,row.method)].final.live,0));
    for(const v of [row.initial,row.retained,row.released]){
      for(const k of metrics)assert(Number.isSafeInteger(v[k])&&v[k]>=0);
      assert(v.arrayBuffers<=v.external);
    }
  }
}
function report(cases,ledger,result,timed){
  validate(cases,ledger,result,timed);
  const summary={};
  for(const m of methods){
    const rows=result.data.rows.filter(x=>x.method===m);
    summary[m]={};
    for(const k of metrics){
      const retained=stats(rows.map(x=>x.retained[k]-x.initial[k]));
      const drift=stats(rows.map(x=>x.released[k]-x.initial[k]));
      const released=stats(rows.map(x=>x.retained[k]-x.released[k]));
      summary[m][k]={retained,drift,released};
    }
  }
  let faults=0;
  function reject(f,seal=true){
    const x=structuredClone(result);
    f(x.data);
    if(seal)x.digest=hash(x.data);
    assert.throws(()=>validate(cases,ledger,x,timed),assert.AssertionError);
    faults++;
  }
  reject(d=>d.ledger="invalid");
  reject(d=>d.measured=!timed);
  reject(d=>d.rows.pop());
  reject(d=>d.rows[0].method="other");
  reject(d=>d.rows[0].held--);
  reject(d=>d.rows[1].live++);
  reject(d=>d.rows[1].released.rss=0.5);
  reject(d=>d.rows[1].initial.heapUsed=-1);
  reject(d=>d.rows[1].retained.arrayBuffers=d.rows[1].retained.external+1);
  reject(d=>d.rows[0].initial.heapUsed++,false);
  return {digest:result.digest,samples:result.data.rows.length,faults,summary};
}
function main(){
  const [mode,file,src]=process.argv.slice(2);
  if(mode==="sample"||mode==="dry")return child(file,mode==="sample");
  const cases=load();
  if(mode==="develop"){
    const plans={};
    for(const g of cases)for(const m of methods)plans[key(g,m)]=run(g,m).body;
    const ledger={data:{plans},digest:hash(plans)};
    const result=trial(cases,ledger,false);
    const {faults,summary}=report(cases,ledger,result,false);
    for(const m of methods)assert.equal(summary[m].heapUsed.retained.median,2048);
    return {faults};
  }
  const ledger=JSON.parse(fs.readFileSync(file));
  audit(cases,ledger,true);
  if(mode==="measure")return trial(cases,ledger,true);
  if(mode==="verify")return report(cases,ledger,JSON.parse(fs.readFileSync(src)),true);
  throw Error("mode");
}
console.log(JSON.stringify(main()));
