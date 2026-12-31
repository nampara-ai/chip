"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const {clean,hash,endpoint,traces,shuffle,stream}=require("../../bench/traces.js");
const candidate=require("../engine.js");
const engine=require("../../web/context.js");
const natural=n=>Number.isSafeInteger(n)&&n>=0;
const methods=["candidate","auto","dense","compiled"];
const orders={4:["0132","1203","2310","3021","0312","1023","2130","3201"]};
function design(seed,development){
  const parent=JSON.parse(fs.readFileSync(__dirname+"/../../bench/ledger.json","utf8"));
  assert.equal(parent.hash,hash(parent.data));
  const used=new Set(parent.data.stimuli.map(g=>hash(g.b.devices[0].rom)));
  assert.equal(used.size,26);
  const seeds=seed.split("\n");
  assert.equal(seeds.length,development?1:3);
  assert.equal(new Set(seeds).size,seeds.length);
  const sets=[];
  for(const [i,draw] of seeds.entries()){
    assert.notEqual(draw,parent.data.seed);
    for(const g of traces(draw)){
      if(g.track==="long"||g.known&&i)continue;
      const image=hash(g.b.devices[0].rom);
      if(!g.known){
        assert(!used.has(image));
        used.add(image);
      }else assert(used.has(image));
      sets.push({...g,id:(i+1)+"."+g.id,draw:i+1,methods});
    }
  }
  assert.equal(used.size,26+seeds.length*24);
  assert.equal(sets.length,4+seeds.length*24);
  return sets;
}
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
  assert(["dense","compiled","fallback"].includes(w.choice.decision));
  assert.equal(typeof w.choice.reason,"string");
  assert(w.choice.reason.length);
  if(m==="dense")assert.equal(w.choice.decision,"dense");
  if(m==="compiled")assert.notEqual(w.choice.decision,"dense");
  if(w.choice.decision==="dense"){
    assert.equal(w.mode,"dense");
    assert.equal(w.method,null);
    assert.equal(w.steps,q.want.elapsed);
  }else if(w.choice.decision==="compiled"){
    assert.equal(w.mode,"context");
    assert(["rank","context"].includes(w.method));
  }else{
    assert(["feedback","cascade","weighted"].includes(w.mode));
    assert([null,"renewal","groups"].includes(w.method));
  }
}
function execute(g,method,timed){
  const {devices,wires}=g.b,inputs=g.queries.map(q=>[q.s]);
  const api=method==="candidate"?candidate:engine;
  const policy=method==="candidate"?"auto":method;
  const options={uses:g.hint};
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
  for(const g of [sets.find(g=>g.family==="refusal"),sets.find(g=>g.family==="rank"&&!g.known)]){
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
      inject((r,v)=>v[0].w.choice.decision="invalid");
      inject((r,v)=>v[0].w.choice.reason="");
      inject((r,v)=>v[0].w.method="invalid");
      inject((r,v)=>v[0].w.mode="invalid");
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
  const changed=structuredClone(ledger),g=sets[0],m=g.methods[0],body=changed.data.plans[key(g,m)];
  body[0].w.full=hash(body[0].w.full);
  for(const row of changed.data.rows)if(row.id===g.id&&row.method===m)row.record=hash(body);
  changed.hash=hash(changed.data);
  audit(sets,seed,changed);
  test(()=>replay(sets,seed,changed));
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
  for(const m of g.methods.slice(1))paired[m]=stats(raw[m].map((t,j)=>t/raw.candidate[j]));
  const best=times.dense.total.median<times.compiled.total.median?"dense":"compiled";
  function strategy(m){
    const route=data.plans[key(g,m)].map(r=>r.w.choice.decision);
    const mode=route.every(d=>d==="dense")?"dense":route.every(d=>d!=="dense")?"compiled":"mixed";
    const regret=times[m].total.median/times[best].total.median;
    return {route,mode,regret};
  }
  const candidate=strategy("candidate"),auto=strategy("auto");
  return {times,paired,best,candidate,auto,same:candidate.route.join()===auto.route.join()};
}
function report(sets,seed,ledger){
  audit(sets,seed,ledger);
  const {data}=ledger,summary={};
  for(const g of sets)summary[g.id]=timings(g,data);
  const records=data.rows.length;
  const calls=data.rows.reduce((s,r)=>s+r.ns.length-2,0);
  const held=sets.filter(g=>!g.known);
  function score(group){
    const cases=group.map(g=>summary[g.id]);
    if(!cases.length)return null;
    const aggregate=Object.fromEntries(methods.map(m=>[m,cases.reduce((a,s)=>a+s.times[m].total.median,0)]));
    aggregate.best=cases.reduce((a,s)=>a+s.times[s.best].total.median,0);
    const paired=stats(cases.map(s=>s.paired.auto.median));
    const wins=cases.filter(s=>s.paired.auto.median>1).length;
    const relative=aggregate.candidate/aggregate.auto;
    const result={traces:cases.length,aggregate,relative,paired,wins};
    for(const m of ["candidate","auto"]){
      const aligned=cases.filter(s=>s.best===s[m].mode).length;
      const mixed=cases.filter(s=>s[m].mode==="mixed").length;
      result[m]={aligned,mixed,misses:cases.length-aligned-mixed,regret:stats(cases.map(s=>s[m].regret))};
    }
    return result;
  }
  function partition(pick){
    const tags=[...new Set(held.map(pick))];
    return Object.fromEntries(tags.map(t=>[t,score(held.filter(g=>pick(g)===t))]));
  }
  const overall=score(held),draw=partition(g=>g.draw),family=partition(g=>g.family);
  const hint=partition(g=>g.hint?"given":"unknown"),track=partition(g=>g.track);
  const same=score(held.filter(g=>summary[g.id].same)),changed=score(held.filter(g=>!summary[g.id].same));
  const controls=score(sets.filter(g=>g.known));
  return {hash:ledger.hash,host:data.host,records,calls,overall,draw,family,hint,track,same,changed,controls,
    mutations:faults(sets,seed,ledger),summary};
}
function replay(sets,seed,ledger){
  audit(sets,seed,ledger);
  let calls=0;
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
  const sets=design(seed,mode==="develop");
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
