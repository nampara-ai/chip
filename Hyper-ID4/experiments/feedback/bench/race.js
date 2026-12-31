"use strict";
const fs=require("node:fs");
const os=require("node:os");
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {fixtures}=require("./fixtures.js");
const engines={
  dense:require("../../dispatch/web/compiler.js"),
  cascade:require("../../cascade/web/cascade.js"),
  feedback:require("../web/feedback.js")
};
const orders=["012","021","102","120","201","210"];
const clean=x=>JSON.parse(JSON.stringify(x,(_,v)=>typeof v==="bigint"?v.toString():v));
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const natural=n=>Number.isSafeInteger(n)&&n>=0;
function groups(sets){
  return sets.flatMap(({b,inputs,data})=>data.map(g=>({...g,b,inputs})));
}
function schedule(sets){
  const result=[];
  for(let r=-1;r<orders.length;r++){
    for(let pos=0;pos<sets.length;pos++){
      const i=(pos+r+1)%sets.length,{data}=sets[i];
      for(let k=0;k<data.length;k++){
        const g=data[(r+1+i+k)%data.length];
        const order=g.k<2?orders[(r+1+i+g.k)%orders.length]:"2";
        for(const j of order)result.push([g.id,r,Object.keys(engines)[Number(j)]]);
      }
    }
  }
  return result;
}
function answer(q){
  assert.equal(q.hits.length,1);
  assert.equal(typeof q.hits[0],"bigint");
  const {states,elapsed,hits,counts}=q;
  return clean({states,elapsed,hits,counts});
}
function checkWork(g,j,m,w){
  const q=g.answers[j];
  const actual={dense:"dense",cascade:"weighted",feedback:"feedback"};
  assert.equal(w.mode,actual[m]);
  for(const f of ["steps","compiled","folded"])assert.ok(natural(w[f]));
  assert.equal(w.replays,0);
  assert.equal(w.steps+w.compiled+w.folded,q.elapsed);
  if(m==="dense"){
    assert.equal(w.steps,q.elapsed);
    return;
  }
  assert.equal(w.cuts,0);
  assert.ok(natural(w.rounds)&&natural(w.partial));
  if(!w.saturated){
    assert.equal(w.rounds,q.rounds);
    assert.equal(w.partial,q.partial);
  }
  if(m==="cascade"){
    assert.equal(w.refusal,g.b.mode==="store"?"nonlocal store":"nonlocal delivery");
    assert.equal(w.periodRounds,0);
    if(w.saturated){
      assert.equal(g.kind,"run");
      assert.ok(w.steps>0&&w.rounds<=q.rounds);
    }
    return;
  }
  if(g.b.mode==="ring"){
    assert.equal(w.method,"renewal");
    assert.equal(w.stages,g.b.width);
    assert.equal(w.rows,g.b.width*16);
    assert.equal(w.compiled,0);
    assert.equal(w.probes,0);
    assert.ok(natural(w.inspected)&&w.inspected);
    assert.ok(natural(w.skips));
    assert.ok(w.steps<=q.partial);
    assert.ok(w.folded>0);
    return;
  }
  assert.equal(w.method,"groups");
  assert.equal(w.stages,g.b.blocks.length);
  assert.equal(w.rows,g.b.blocks.reduce((s,t)=>s+16**(t.b-t.a+1),0));
  assert.equal(w.steps,q.partial);
  assert.equal(w.compiled,0);
  assert.ok(w.folded>0);
  assert.ok(natural(w.probes)&&natural(w.bracket));
  assert.ok(w.probes<=Math.ceil(Math.log2(w.bracket+1)));
  if(g.kind==="measure")assert.equal(w.bracket,0);
}
function execute(g,m,timed){
  const {inputs,b,answers,id,kind,t}=g,engine=engines[m];
  const start=clean([b.devices,b.wires,inputs]);
  const states=inputs.map(s=>[s]),budgets=answers.map(a=>m==="dense"?a.elapsed:t);
  const method=m==="dense"?"run":kind;
  const ns=Array(inputs.length+2),results=Array(inputs.length);
  if(timed)ns[0]=process.hrtime.bigint();
  const p=engine.compile(b.devices,b.wires,m);
  if(timed)ns[1]=process.hrtime.bigint();
  for(let j=0;j<inputs.length;j++){
    results[j]=p[method](states[j],budgets[j]);
    if(timed)ns[j+2]=process.hrtime.bigint();
  }
  assert.deepEqual(clean([b.devices,b.wires,inputs]),start);
  const digests=[],work=[];
  for(const [j,q] of results.entries()){
    const reply=answer(q);
    assert.deepEqual(reply,answer(answers[j]),id+" "+m+" "+j);
    const w=m==="dense"?{compiled:0,...q.work}:{...q.work};
    delete w.decision;
    checkWork(g,j,m,w);
    digests.push(hash(reply));
    work.push(w);
  }
  const row={id,m,digests,work};
  if(timed)row.ns=ns.map(n=>Number(n-ns[0]));
  return row;
}
function readHost(){
  const matched=fs.readFileSync("/proc/self/status","utf8").match(/Cpus_allowed_list:\s*(\d+)\s*$/m);
  assert.ok(matched);
  const host={pin:matched[1],cpu:os.cpus()[0].model,kernel:os.release(),node:process.version,omp:process.env.OMP_NUM_THREADS};
  assert.equal(host.omp,"1");
  return host;
}
function collect(sets){
  const host=readHost(),inputs=clean(sets),lookup=new Map(groups(sets).map(g=>[g.id,g]));
  const rows=schedule(sets).map(([id,r,m])=>({...execute(lookup.get(id),m,true),r}));
  assert.deepEqual(clean(sets),inputs);
  const data={host,inputs,rows};
  return {hash:hash(data),data};
}
function inspect(g,row,trial,method){
  assert.deepEqual([row.id,row.r,row.m],[g.id,trial,method]);
  assert.equal(row.ns.length,g.inputs.length+2);
  assert.equal(row.ns[0],0);
  for(let i=1;i<row.ns.length;i++)assert.ok(natural(row.ns[i])&&row.ns[i]>row.ns[i-1]);
  assert.equal(row.work.length,g.answers.length);
  assert.equal(row.digests.length,g.answers.length);
  for(const [j,q] of g.answers.entries()){
    assert.equal(row.digests[j],hash(answer(q)));
    checkWork(g,j,method,row.work[j]);
  }
}
function audit(sets,data){
  assert.deepEqual(data.inputs,clean(sets));
  assert.equal(data.host.omp,"1");
  assert.match(data.host.pin,/^[0-9]+$/);
  const lookup=new Map(groups(sets).map(g=>[g.id,g]));
  const order=schedule(sets),plans=new Map();
  assert.equal(data.rows.length,order.length);
  for(const [i,[id,r,m]] of order.entries()){
    const row=data.rows[i];
    inspect(lookup.get(id),row,r,m);
    const k=id+"."+m;
    if(plans.has(k))assert.deepEqual(row.work,plans.get(k));
    else plans.set(k,row.work);
  }
  return plans;
}
function corrupt(sets,ledger){
  let rejected=0;
  function check(action){
    assert.throws(action,assert.AssertionError);
    rejected++;
  }
  const {data}=ledger;
  for(const method of Object.keys(engines)){
    const g=groups(sets)[0],row=data.rows.find(x=>x.id===g.id&&x.m===method);
    const change=fn=>{
      const bad=structuredClone(row);
      fn(bad);
      check(()=>inspect(g,bad,row.r,method));
    };
    change(x=>x.r++);
    change(x=>x.m="bad");
    change(x=>x.id="bad");
    change(x=>x.ns.pop());
    change(x=>x.ns[1]=0);
    change(x=>x.ns[3]=x.ns[2]-1);
    change(x=>x.digests.pop());
    change(x=>x.digests[0]="bad");
    change(x=>x.work[0].steps++);
    change(x=>x.work[0].mode="bad");
    if(method==="cascade")change(x=>x.work[0].refusal="bad");
    if(method==="feedback"){
      change(x=>x.work[0].method="bad");
      change(x=>x.work[0].rows--);
      change(x=>x.work[0].stages--);
      change(x=>x.work[0].probes++);
      change(x=>x.work[0].bracket++);
      change(x=>x.work[0].rounds--);
      change(x=>x.work[0].partial++);
      change(x=>{x.work[0].steps++;x.work[0].folded--});
    }
  }
  check(()=>audit(sets,{...data,rows:data.rows.slice(1)}));
  const changed=structuredClone(data);
  changed.rows[0].ns[1]++;
  check(()=>assert.equal(hash(changed),ledger.hash));
  const expected=structuredClone(data.inputs);
  expected[0].data[2].answers[0].states[0].ram[0]^=1;
  check(()=>audit(sets,{...data,inputs:expected}));
  return rejected;
}
function median(list){
  const a=list.toSorted((x,y)=>x-y);
  assert.ok(a.length&&a.every(Number.isFinite));
  return (a[a.length>>1]+a[(a.length-1)>>1])/2;
}
function stats(values){
  const center=median(values);
  return {median:center,relativeMad:median(values.map(x=>Math.abs(x-center)))/center,
    min:Math.min(...values),max:Math.max(...values)};
}
function samples(row){
  const n=row.ns;
  return {setup:n[1],first:n[2]-n[1],fresh:n[2],same:n[3]-n[2],high:n[4]-n[3],
    low:n[5]-n[4],parameter:n[6]-n[5],total:n[6]};
}
function aggregate(values){
  return Object.fromEntries(Object.keys(values[0]).map(k=>[k,stats(values.map(v=>v[k]))]));
}
function summarize(g,rows){
  const times={},ratios={};
  const retrieve=m=>{
    const kept=rows.filter(r=>r.id===g.id&&r.m===m&&r.r>=0);
    assert.deepEqual(kept.map(r=>r.r),orders.map((_,i)=>i));
    return kept.map(samples);
  };
  const fb=retrieve("feedback");
  times.feedback=aggregate(fb);
  if(g.k<2)for(const m of ["cascade","dense"]){
    const batch=retrieve(m);
    times[m]=aggregate(batch);
    ratios[m]=aggregate(batch.map((v,j)=>Object.fromEntries(Object.keys(v).map(k=>[k,v[k]/fb[j][k]]))));
  }
  return {times,ratios};
}
function verify(sets,ledger){
  const {data}=ledger;
  assert.equal(hash(data),ledger.hash);
  const plans=audit(sets,data),timings={};
  for(const g of groups(sets))timings[g.id]=summarize(g,data.rows);
  return {hash:ledger.hash,host:data.host,plans:data.rows.length,responses:data.rows.reduce((s,r)=>s+r.work.length,0),
    unique:plans.size,controls:corrupt(sets,ledger),timings};
}
function replay(sets,ledger){
  let plans;
  if(ledger){
    assert.equal(hash(ledger.data),ledger.hash);
    plans=audit(sets,ledger.data);
  }
  const rows=[];
  for(const g of groups(sets)){
    const methods=g.k<2?Object.keys(engines):["feedback"];
    for(const m of methods){
      const row=execute(g,m,false);
      if(plans)assert.deepEqual(row.work,plans.get(g.id+"."+m));
      rows.push(row);
    }
  }
  const result={fixtures:hash(clean(sets)),replay:hash(rows),plans:rows.length,responses:rows.reduce((s,r)=>s+r.work.length,0)};
  if(!ledger){
    const fixture=schedule(sets).map(([id,r,m])=>({
      ...rows.find(row=>row.id===id&&row.m===m),r,ns:[0,1,2,3,4,5,6]
    }));
    const data={inputs:clean(sets),rows:fixture,host:{omp:"1",pin:"0"}};
    result.syntheticChecks=verify(sets,{hash:hash(data),data}).controls;
  }
  return result;
}
function main(){
  const [mode,file]=process.argv.slice(2);
  const sets=fixtures();
  if(mode==="measure")return collect(sets);
  if(mode==="develop")return replay(sets);
  const ledger=JSON.parse(fs.readFileSync(file,"utf8"));
  if(mode==="verify")return verify(sets,ledger);
  if(mode==="replay")return replay(sets,ledger);
  throw Error("unknown mode");
}
console.log(JSON.stringify(main()));
