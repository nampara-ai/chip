"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const {clean,hash,endpoint,traces,shuffle,stream}=require("./traces.js");
const legacy=require("../../feedback/web/feedback.js");
const engine=require("../web/context.js");
const natural=n=>Number.isSafeInteger(n)&&n>=0;
const orders={
  2:["01","10","10","01","01","10"],
  3:["012","021","102","120","201","210"],
  4:["0132","1203","2310","3021","0312","1023","2130","3201"]
};
function schedule(sets,seed){
  const result=[];
  const offsets=sets.map(g=>stream(seed,g.id+"/offset")(orders[g.methods.length].length));
  for(let trial=-1;trial<8;trial++){
    const positions=shuffle(sets.map((_,i)=>i),stream(seed,"block/"+trial));
    for(const i of positions){
      const g=sets[i],table=orders[g.methods.length];
      if(trial>=table.length)continue;
      const permutation=table[(trial+offsets[i]+table.length)%table.length];
      for(const digit of permutation)result.push({g,trial,method:g.methods[Number(digit)]});
    }
  }
  return result;
}
function key(g,m){
  return g.id+"."+m;
}
function host(){
  const pin=fs.readFileSync("/proc/self/status","utf8").match(/Cpus_allowed_list:\s*(\d+)\s*$/m);
  assert(pin&&process.env.OMP_NUM_THREADS==="1");
  return {cpu:os.cpus()[0].model,node:process.version,linux:os.release(),pin:pin[1],omp:"1"};
}
function preflight(sets){
  for(const g of sets)if(g.track==="long"){
    const p=engine.compile(g.b.devices,g.b.wires,"compiled");
    for(const {s} of g.queries){
      const c=p.certificate([s]);
      assert.equal(c.method,g.family==="rank"?"rank":"context");
    }
  }
}
function evidence(w){
  const fixed={...w};
  delete fixed.decision;
  const choice=w.selection?{decision:w.selection.decision,reason:w.selection.reason}:null;
  return {mode:w.mode,method:w.method??null,steps:w.steps,folded:w.folded,compiled:w.compiled??0,
    choice,full:hash(clean(fixed))};
}
function validate(g,m,w,q){
  assert.ok([w.steps,w.folded,w.compiled].every(natural));
  assert.equal(w.steps+w.folded+w.compiled,q.want.elapsed);
  assert.match(w.full,/^[a-f0-9]{64}$/);
  if(m==="prior"){
    assert.equal(w.choice,null);
    assert(["weighted","cascade","feedback"].includes(w.mode));
  }else{
    assert(["dense","compiled","fallback"].includes(w.choice.decision));
    assert.equal(typeof w.choice.reason,"string");
    assert(w.choice.reason.length);
    assert.equal(w.mode==="dense",w.choice.decision==="dense");
    if(m==="dense")assert.equal(w.mode,"dense");
    if(m==="compiled")assert.notEqual(w.choice.decision,"dense");
  }
  if(w.mode==="dense")assert.equal(w.steps,q.want.elapsed);
  if(g.track==="long"){
    if(m==="prior"){
      assert.equal(g.family,"rank");
      assert.equal(w.method,"renewal");
    }else{
      assert.equal(w.mode,"context");
      assert.equal(w.method,g.family==="rank"?"rank":"context");
      assert.equal(w.choice.decision,"compiled");
    }
  }
}
function execute(g,method,timed){
  const {devices,wires}=g.b,inputs=g.queries.map(q=>[q.s]);
  const api=method==="prior"?legacy:engine;
  const policy=method==="prior"?"feedback":method;
  const options=method==="prior"?{}:{uses:g.hint};
  const replies=Array(inputs.length),ns=Array(replies.length+2);
  if(timed)ns[0]=process.hrtime.bigint();
  const p=api.compile(devices,wires,policy,options);
  if(timed)ns[1]=process.hrtime.bigint();
  for(let j=0;j<replies.length;j++){
    const q=g.queries[j];
    replies[j]=p[q.kind](inputs[j],q.n);
    if(timed)ns[j+2]=process.hrtime.bigint();
  }
  const body=replies.map((a,j)=>{
    const q=g.queries[j];
    assert.deepEqual(inputs[j],[q.s]);
    assert.deepEqual(endpoint(a),q.want,g.id+" "+method+" "+j);
    const w=evidence(a.work);
    validate(g,method,w,q);
    return {answer:hash(clean(endpoint(a))),w};
  });
  return {body:clean(body),ns:timed?ns.map(t=>Number(t-ns[0])):Array.from(ns,(_,i)=>i)};
}
function plan(sets,seed,timed){
  const info=timed?host():{cpu:"synthetic",omp:"1",pin:"0"};
  const inputs=hash(clean(sets));
  preflight(sets);
  const rows=[],plans={};
  for(const {g,trial,method} of schedule(sets,seed)){
    const k=key(g,method),prior=plans[k];
    const r=timed||!prior?execute(g,method,timed):{body:prior};
    if(prior)assert.deepEqual(r.body,prior);else plans[k]=r.body;
    const ns=timed?r.ns:Array.from({length:g.queries.length+2},(_,i)=>i);
    rows.push({id:g.id,trial,method,ns,record:hash(r.body)});
  }
  assert.equal(hash(clean(sets)),inputs);
  const data={seed,host:info,inputs,stimuli:clean(sets),plans,rows};
  return {hash:hash(data),data};
}
function inspect(g,m,trial,row,body){
  assert.deepEqual([row.id,row.method,row.trial],[g.id,m,trial]);
  assert.equal(row.ns.length,g.queries.length+2);
  assert.equal(row.ns[0],0);
  for(let i=1;i<row.ns.length;i++)assert(natural(row.ns[i])&&row.ns[i]>row.ns[i-1]);
  assert.equal(row.record,hash(body));
  assert.equal(body.length,g.queries.length);
  for(const [i,q] of g.queries.entries()){
    assert.equal(body[i].answer,hash(clean(q.want)));
    validate(g,m,body[i].w,q);
  }
}
function audit(sets,seed,ledger){
  const {data}=ledger;
  assert.equal(hash(data),ledger.hash);
  assert.equal(data.seed,seed);
  assert.equal(hash(clean(sets)),data.inputs);
  assert.deepEqual(data.stimuli,clean(sets));
  assert.match(data.host.pin,/^[0-9]+$/);
  assert.equal(data.host.omp,"1");
  assert.deepEqual(Object.keys(data.plans).sort(),sets.flatMap(g=>g.methods.map(m=>key(g,m))).sort());
  const order=schedule(sets,seed);
  assert.equal(order.length,data.rows.length);
  for(const [i,{g,trial,method}] of order.entries())inspect(g,method,trial,data.rows[i],data.plans[key(g,method)]);
}
function faults(sets,seed,ledger){
  let rejects=0;
  const test=fn=>{assert.throws(fn,assert.AssertionError);rejects++};
  for(const g of [sets.find(g=>g.family==="refusal"),sets.find(g=>g.track==="long"&&g.family==="rank")]){
    for(const m of g.methods){
      const sample=ledger.data.rows.find(q=>q.id===g.id&&q.method===m);
      const inject=f=>{
        const row=structuredClone(sample);
        const body=structuredClone(ledger.data.plans[key(g,m)]);
        f(row,body);
        row.record=hash(body);
        test(()=>inspect(g,m,sample.trial,row,body));
      };
      inject(r=>r.id="wrong");
      inject(r=>r.trial++);
      inject(r=>r.method="unknown");
      inject(r=>r.ns.pop());
      inject(r=>r.ns[2]=r.ns[1]);
      inject(r=>r.ns[1]=-1);
      inject((r,v)=>v.pop());
      inject((r,v)=>v[0].answer="damaged");
      inject((r,v)=>v[0].w.steps++);
      inject((r,v)=>v[0].w.folded++);
      if(m!=="prior"){
        inject((r,v)=>v[0].w.choice.decision="invalid");
        inject((r,v)=>v[0].w.choice.reason="");
      }
      if(g.track==="long")inject((r,v)=>v[0].w.method="invalid");
    }
  }
  function alter(f,rehash=true){
    const bad=structuredClone(ledger);
    f(bad.data);
    if(rehash)bad.hash=hash(bad.data);
    test(()=>audit(sets,seed,bad));
  }
  alter(d=>d.rows.pop());
  alter(d=>d.rows.reverse());
  alter(d=>d.inputs="altered");
  alter(d=>d.stimuli[0].queries[0].want.states[0].flags^=1);
  alter(d=>d.host.omp="2");
  alter(d=>d.rows[0].ns[2]++,false);
  alter(d=>d.rows[1].record="invalid");
  alter(d=>d.seed="unknown");
  return rejects;
}
function median(list){
  const a=list.toSorted((x,y)=>x-y);
  assert(a.length&&a.every(Number.isFinite));
  return (a[(a.length-1)>>1]+a[a.length>>1])/2;
}
function stats(values){
  const center=median(values);
  return {median:center,relativeMad:median(values.map(x=>Math.abs(x-center)))/center,
    min:Math.min(...values),max:Math.max(...values)};
}
function timings(g,data){
  const rows=data.rows.filter(r=>r.id===g.id&&r.trial>=0);
  const times={},raw={},paired={};
  for(const m of g.methods){
    const list=rows.filter(r=>r.method===m),samples=list.map(r=>r.ns);
    assert.equal(list.length,orders[g.methods.length].length);
    raw[m]=samples.map(x=>x.at(-1));
    times[m]={total:stats(raw[m]),build:stats(samples.map(x=>x[1])),fresh:stats(samples.map(x=>x[2]))};
    if(g.queries.length>1)times[m].second=stats(samples.map(x=>x[3]-x[2]));
  }
  for(const m of g.methods.slice(1))paired[m]=stats(raw[m].map((t,j)=>t/raw.auto[j]));
  const routing=data.plans[key(g,"auto")].map(r=>r.w.choice.decision);
  const mode=routing.every(d=>d==="dense")?"dense":routing.every(d=>d!=="dense")?"compiled":"mixed";
  const best=times.dense&&times.dense.total.median<times.compiled.total.median?"dense":"compiled";
  const regret=times.dense?times.auto.total.median/times[best].total.median:null;
  return {times,paired,routing,mode,best:regret?best:null,regret};
}
function report(sets,seed,ledger){
  audit(sets,seed,ledger);
  const {data}=ledger,summary={};
  for(const g of sets)summary[g.id]=timings(g,data);
  const records=data.rows.length;
  const calls=data.rows.reduce((s,r)=>s+r.ns.length-2,0);
  const shorts=sets.filter(g=>!g.known&&g.track!=="long").map(g=>summary[g.id]);
  const aligned=shorts.filter(s=>s.best===s.mode).length,mixed=shorts.filter(s=>s.mode==="mixed").length;
  const aggregate=Object.fromEntries(["auto","dense","compiled","prior"].map(m=>[m,shorts.reduce((a,s)=>a+s.times[m].total.median,0)]));
  aggregate.best=shorts.reduce((a,s)=>a+s.times[s.best].total.median,0);
  const blind={traces:shorts.length,aligned,mixed,misses:shorts.length-mixed-aligned,
    regrets:stats(shorts.map(s=>s.regret)),aggregate};
  for(const hinted of [false,true]){
    const bucket=sets.filter(g=>!g.known&&g.track!=="long"&&!!g.hint===hinted).map(g=>summary[g.id]);
    blind[hinted?"hinted":"unknown"]={traces:bucket.length,median:median(bucket.map(s=>s.regret)),
      aligned:bucket.filter(s=>s.mode===s.best).length,mixed:bucket.filter(s=>s.mode==="mixed").length};
  }
  return {hash:ledger.hash,host:data.host,records,calls,blind,mutations:faults(sets,seed,ledger),summary};
}
function replay(sets,seed,ledger){
  audit(sets,seed,ledger);
  let calls=0;
  preflight(sets);
  for(const g of sets)for(const m of g.methods){
    const {body}=execute(g,m,false);
    assert.deepEqual(body,ledger.data.plans[key(g,m)]);
    calls+=body.length;
  }
  assert.equal(hash(clean(sets)),ledger.data.inputs);
  return {inputs:ledger.data.inputs,plans:Object.keys(ledger.data.plans).length,calls,outputs:hash(ledger.data.plans)};
}
function run(){
  const [mode,file,path]=process.argv.slice(2);
  const seed=mode==="develop"?"0".repeat(64):fs.readFileSync(file,"utf8").trim();
  const sets=traces(seed);
  if(mode==="measure")return plan(sets,seed,true);
  if(mode==="develop"){
    const ledger=plan(sets,seed,false);
    return {plans:Object.keys(ledger.data.plans).length,mutations:report(sets,seed,ledger).mutations};
  }
  const ledger=JSON.parse(fs.readFileSync(path,"utf8"));
  if(mode==="replay")return replay(sets,seed,ledger);
  if(mode==="verify")return report(sets,seed,ledger);
  throw Error("unknown mode");
}
console.log(JSON.stringify(run()));
