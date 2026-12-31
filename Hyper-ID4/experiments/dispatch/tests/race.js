"use strict";
const {direct,tick,check,vector}=require("./yard.js");
const Railway=require("../web/model.js");
const assert=require("node:assert/strict");
const crypto=require("node:crypto");
const fs=require("node:fs");
const os=require("node:os");
const time=process.hrtime.bigint;
const methods=["direct","auto","dense","sparse"];
const cases=[[1,"quiet"],[100,"quiet"],[10000,"quiet"],[100000,"quiet"],[10000,"switches"],[10000,"all"]];
const order=[];
for(let round=0;round<=5;round++)for(const [i,[beats,view]] of cases.entries())
  for(let j=0;j<4;j++)order.push({round,beats,view,method:methods[(round+i+j)%4]});

function witness(states,sent,work){
  const digest=crypto.createHash("sha256").update(JSON.stringify([states,sent])).digest("hex");
  return {digest,events:work.events,signals:work.signals,transfers:sent.reduce((a,b)=>a+b,0)};
}
const refs=cases.map(([beats,view])=>{
  const ref=direct(view);
  tick(ref,beats);
  return {beats,view,ref,result:witness(vector(ref),ref.sent,ref)};
});
const lookup=({beats,view})=>refs.find(r=>r.beats===beats&&r.view===view);

function run(task){
  const {method,view,beats}=task;
  const {ref,result}=lookup(task);
  let start,ready,end,got,work=null;
  if(method==="direct"){
    start=time();
    const d=direct(view);
    ready=time();
    tick(d,beats);
    const states=vector(d);
    end=time();
    assert.deepEqual(d,ref);
    got=witness(states,d.sent,d);
  }else{
    start=time();
    const sim=new Railway(method);
    if(view!=="quiet")sim.observe(view);
    ready=time();
    const r=sim.advance(beats);
    end=time();
    check(sim,ref);
    got=witness(sim.states,sim.sent,r.work);
    work=r.work;
  }
  assert.deepEqual(got,result);
  return {...task,setup:Number(ready-start),run:Number(end-ready),total:Number(end-start),...got,work};
}
function validate(row,id){
  const {round,beats,view,method,setup,run,total,work,...got}=row;
  assert.deepEqual({round,beats,view,method},order[id]);
  assert.deepEqual(got,lookup(row).result);
  for(const x of [setup,run,total])assert.ok(Number.isSafeInteger(x)&&x>=0);
  assert.equal(total,setup+run);
  if(method==="direct"){assert.equal(work,null);return}
  const {clocks,steps,folded,replays,groups,switches,events,signals,mode,...extra}=work;
  assert.deepEqual(extra,{});
  for(const x of [clocks,steps,folded,replays,groups,switches,events,signals])assert.ok(Number.isSafeInteger(x)&&x>=0);
  assert.equal(clocks,beats*27);
  assert.equal(groups,{quiet:2,switches:2,all:8}[view]);
  assert.equal(events,got.events);
  assert.equal(signals,got.signals);
  assert.ok(["dense","sparse"].includes(mode));
  assert.ok(steps>=8&&steps+folded>=clocks*8&&folded<clocks*8);
  if(!replays)assert.equal(steps+folded,clocks*8);
  if(method!=="auto"){
    assert.equal(switches,0);
    assert.equal(mode,method);
  }
  if(method==="dense")assert.equal(folded+replays,0);
}
function analyze(doc){
  const rows=doc.rows;
  assert.equal(rows.length,order.length);
  rows.forEach(validate);
  let rejected=0;
  function reject(i,mutate){
    const r=structuredClone(rows[i]);
    mutate(r);
    assert.throws(()=>validate(r,i),assert.AssertionError);
    rejected++;
  }
  for(const [i,r] of rows.entries()){
    for(const k of ["round","beats","total","setup","run","signals","events","transfers"])reject(i,x=>x[k]++);
    for(const k of ["digest","view","method"])reject(i,x=>x[k]="?");
    if(r.work){
      for(const k of ["clocks","events","signals","groups"])reject(i,x=>x.work[k]++);
      reject(i,x=>x.work.steps=-1);
      reject(i,x=>x.work.mode="unknown");
    }
  }
  function median(set,k){
    assert.equal(set.length,5);
    return set.map(x=>x[k]).sort((a,b)=>a-b)[2];
  }
  const results=refs.map(({beats,view,result})=>{
    const out={beats,view,events:result.events,signals:result.signals,transfers:result.transfers};
    for(const method of methods){
      const samples=rows.filter(x=>x.method===method&&x.beats===beats&&x.view===view&&x.round);
      const total=samples.map(r=>r.total);
      const entry={setup:median(samples,"setup"),run:median(samples,"run"),total:median(samples,"total"),
        min:Math.min(...total),max:Math.max(...total)};
      if(method!=="direct"){
        const work=samples.map(x=>x.work);
        entry.steps=median(work,"steps");entry.folded=median(work,"folded");
        entry.replays=median(work,"replays");
      }
      out[method]=entry;
    }
    return out;
  });
  return {samples:rows.length,rejected,results};
}
if(process.argv[2]){
  const summary=analyze(JSON.parse(fs.readFileSync(process.argv[2],"utf8")));
  console.log(JSON.stringify(summary,null,2));
}else{
  const meta={node:process.version,platform:process.platform,arch:process.arch,cpu:os.cpus()[0].model,
    affinity:fs.readFileSync("/proc/self/status","utf8").match(/^Cpus_allowed_list:\s*(.*)$/m)[1],unit:"ns"};
  const rows=order.map(run);
  const doc={meta,rows};
  analyze(doc);
  console.log(JSON.stringify(doc,null,2));
}
