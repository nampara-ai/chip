"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const os=require("node:os");
const {createHash}=require("node:crypto");
const {execFileSync}=require("node:child_process");
const {cases,build,force}=require("../../weighted/nonlinear/cases.js");
const {oracle}=require("../../weighted/nonlinear/oracle.js");
const original=require("../../weighted/nonlinear/results.json");
const weighted=require("../../weighted/web/weighted.js");
const dense=require("../../dispatch/web/compiler.js");
const methods=["dense","weighted","cascade","oracle"],far=methods.slice(2);
const clocks=[["round",2**16],["clock",2**19+1],["round",2**40],["clock",2**48]];
const stamp=process.hrtime.bigint;
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const nat=v=>Number.isSafeInteger(v)&&v>=0;
const json=x=>JSON.parse(JSON.stringify(x,(_,v)=>typeof v==="bigint"?v.toString():v));
const target=original.records.findIndex(r=>r.status==="work limit");
const progression=original.records[target];
assert.equal(target,4);
assert.equal(progression.trials.at(-1).target,2**24);
function legacy(b,state){
  const plan=oracle(b,state);
  return (kind,n)=>kind==="round"?plan.at(BigInt(n)):plan.clock(n);
}
function reply(q){
  const {states,elapsed,hits,counts}=q;
  assert.equal(hits.length,1);
  assert.equal(typeof hits[0],"bigint");
  return {states,elapsed,hits:hits.map(String),counts};
}
function fixture(i,k){
  const b=build(cases[i],i);
  const request=(kind,t,state,edit)=>{
    const q=legacy(b,state)(kind,t);
    if(kind==="round")assert.equal(q.rounds,t);
    else assert.equal(q.elapsed,t);
    return {kind,t,edit,states:[state],expected:reply(q),rounds:q.rounds,partial:q.partial};
  };
  assert.deepEqual(b.start,original.records[i].start);
  assert.deepEqual(b.order,original.records[i].order);
  const id=i+"."+k;
  if(k===clocks.length){
    assert.equal(i,target);
    const requests=progression.trials.map(p=>request(p.kind,p.target,structuredClone(b.start),false));
    return {id,b,requests,methods:["weighted","cascade"],track:true};
  }
  const [kind,t]=clocks[k];
  const hi=structuredClone(b.start),lo=structuredClone(b.start);
  hi.ram[b.order.at(-1)]^=9;
  lo.ram[b.order[0]]^=11;
  const states=[structuredClone(b.start),structuredClone(b.start),hi,lo,force(b,16)];
  const requests=states.map((s,j)=>request(kind,t,s,j>=2));
  assert.notDeepEqual(requests[0].expected.states,requests[2].expected.states);
  assert.ok(requests[4].expected.counts[15]>0);
  return {id,b,requests,methods:k<2?methods:far,track:false};
}
function all(){
  const groups=[];
  for(let i=0;i<cases.length;i++)for(let k=0;k<clocks.length;k++)groups.push(fixture(i,k));
  groups.push(fixture(target,clocks.length));
  return groups;
}
function schedule(){
  const rows=[],n=cases.length,h=clocks.length;
  for(let r=-1;r<8;r++)for(let a=0;a<n;a++)for(let b=0;b<h;b++){
    const i=(a+r+1)%n,k=(b+a+r+1)%h,list=k<2?methods:far;
    const order=list.length===4?[0,1,3,2]:[0,1];
    for(const j of order)rows.push([i+"."+k,r,list[(j+r+1+i+k)%list.length]]);
  }
  for(let r=0;r<4;r++)for(let j=0;j<2;j++)
    rows.push([target+"."+h,r,(j+r)%2?"cascade":"weighted"]);
  return rows;
}
function checkWork(g,j,m,w){
  if(m==="oracle"){assert.equal(w,null);return}
  const q=g.requests[j],n=q.expected.elapsed;
  assert.equal(w.mode,m);
  for(const k of ["steps","folded","compiled"])assert.ok(nat(w[k]));
  assert.equal(w.steps+w.folded+w.compiled,n);
  if(m==="dense"){
    assert.equal(w.steps,n);
    return;
  }
  assert.equal(w.rounds,q.rounds);
  assert.equal(w.partial,q.partial);
  assert.equal(w.cuts,0);
  if(m==="cascade"){
    assert.equal(w.compiled,0);
    assert.equal(w.steps,q.partial);
    assert.equal(w.stages,g.b.stages.length);
    assert.equal(w.rows,16*w.stages);
    assert.ok(nat(w.probes)&&nat(w.bracket));
    assert.ok(w.probes<=Math.ceil(Math.log2(w.bracket+1)));
    if(q.kind==="round")assert.equal(w.bracket,0);
    assert.ok(w.folded>0);
  }else{
    assert.equal(w.saturated,false);
    assert.equal(w.periodRounds,0);
    for(const k of ["builds","reuses","compositions","top"])assert.ok(nat(w[k]));
    if(g.track){
      const old=progression.trials[j];
      assert.equal(n,old.elapsed);
      for(const key of ["steps","folded","compiled","rounds","partial","top","builds","reuses","saturated"])
        assert.equal(w[key],old[key]);
    }
  }
}
function capture(m,q){
  if(m==="oracle")return null;
  const w=q.work,{mode,steps,folded,compiled=0,rounds,partial,cuts=0,stages,rows,probes}=w;
  const out={mode,steps,folded,compiled};
  if(m!=="dense")Object.assign(out,{rounds,partial,cuts});
  if(m==="cascade")Object.assign(out,{stages,rows,probes,bracket:w.bracket});
  if(m==="weighted"){
    const {periodRounds,builds,reuses,compositions,top}=w;
    Object.assign(out,{periodRounds,builds,reuses,compositions,top,saturated:!!w.saturated});
  }
  return out;
}
function measure(cascade,g,r,m){
  const {id,requests,b}=g,{devices,wires}=b;
  const before=json([devices,wires,requests]),times=Array(requests.length+2),answers=Array(requests.length);
  const engine=m==="weighted"?weighted:m==="cascade"?cascade:dense;
  times[0]=stamp();
  let plan=m==="oracle"?legacy(b,requests[0].states[0]):engine.compile(devices,wires,m);
  times[1]=stamp();
  for(let j=0;j<requests.length;j++){
    const q=requests[j];
    if(m==="oracle"){
      if(q.edit)plan=legacy(b,q.states[0]);
      answers[j]=plan(q.kind,q.t);
    }else if(m==="dense")answers[j]=plan.run(q.states,q.expected.elapsed);
    else answers[j]=q.kind==="round"?plan.measure(q.states,q.t):plan.run(q.states,q.t);
    times[j+2]=stamp();
  }
  assert.deepEqual(json([devices,wires,requests]),before);
  const work=[],digests=[];
  for(let j=0;j<answers.length;j++){
    const q=answers[j],a=reply(q);
    assert.deepEqual(a,requests[j].expected,[id,r,m,j].join("/"));
    if(m==="oracle"){
      assert.equal(q.rounds,requests[j].rounds);
      assert.equal(q.partial,requests[j].partial);
    }
    const w=capture(m,q);
    checkWork(g,j,m,w);
    work.push(w);
    digests.push(hash(a));
  }
  return {id,r,m,ns:times.map(t=>Number(t-times[0])),digests,work};
}
function inspect(g,row,r,m){
  assert.deepEqual([row.id,row.r,row.m],[g.id,r,m]);
  const {ns,digests,work}=row;
  assert.equal(ns.length,g.requests.length+2);
  assert.equal(ns[0],0);
  for(let j=1;j<ns.length;j++)assert.ok(nat(ns[j])&&ns[j]>ns[j-1]);
  assert.equal(digests.length,g.requests.length);
  assert.equal(work.length,g.requests.length);
  for(const [j,q] of g.requests.entries()){
    assert.equal(digests[j],hash(q.expected));
    checkWork(g,j,m,work[j]);
  }
}
function isolated(){
  const out=[];
  for(let r=0;r<4;r++)for(let j=0;j<2;j++)out.push([target+"."+(2+(r+j)%2),r,"cascade"]);
  return out;
}
function child([id,r,m]){
  const t=stamp();
  const bytes=execFileSync(process.execPath,[__filename,"child",id,String(r)]);
  const wall=Number(stamp()-t);
  const row=JSON.parse(bytes);
  assert.equal(row.m,m);
  return {...row,wall};
}
function run(cascade,groups){
  const lookup=new Map(groups.map(g=>[g.id,g]));
  const pinned=fs.readFileSync("/proc/self/status","utf8").match(/Cpus_allowed_list:\s*(\d+)\s*$/m);
  assert.ok(pinned);
  const host={cpu:os.cpus()[0].model,kernel:os.release(),node:process.version,
    omp:process.env.OMP_NUM_THREADS,pinned:pinned[1]};
  const inputs=json(groups);
  const rows=schedule().map(([id,r,m])=>measure(cascade,lookup.get(id),r,m));
  const children=isolated().map(child);
  assert.deepEqual(inputs,json(groups));
  return {host,inputs,rows,children};
}
function med(values){
  const v=values.slice().sort((a,b)=>a-b),mid=v.length>>1;
  assert.ok(v.length&&v.every(Number.isFinite));
  return (v[mid]+v[(v.length-1)>>1])/2;
}
function stats(values){
  const n=med(values);
  return {median:n,madFraction:med(values.map(v=>Math.abs(v-n)))/n,lo:Math.min(...values),hi:Math.max(...values)};
}
function spans(row){
  const {ns}=row;
  const out={setup:ns[1],first:ns[2]-ns[1],cold:ns[2],total:ns.at(-1),last:ns.at(-1)-ns.at(-2)};
  if(ns.length===7)for(const [i,k] of ["same","high","low","full"].entries())out[k]=ns[i+3]-ns[i+2];
  if(row.wall)out.process=row.wall;
  return out;
}
function aggregate(rows){
  const samples=rows.map(spans);
  return Object.fromEntries(Object.keys(samples[0]).map(k=>[k,stats(samples.map(s=>s[k]))]));
}
function ratio(a,b){
  assert.equal(a.length,b.length);
  const z=a.map((row,j)=>{
    const other=b[j];
    assert.equal(row.r,other.r);
    const x=spans(row),y=spans(other);
    return Object.fromEntries(Object.keys(x).map(k=>[k,x[k]/y[k]]));
  });
  return Object.fromEntries(Object.keys(z[0]).map(k=>[k,med(z.map(v=>v[k]))]));
}
function reduce(g,rows){
  const seen=m=>rows.filter(row=>row.m===m&&row.r>=0);
  const times={},relative={};
  for(const m of g.methods){
    const a=seen(m);
    assert.equal(a.length,g.track?4:8);
    times[m]=aggregate(a);
    if(m!=="cascade")relative[m]=ratio(a,seen("cascade"));
  }
  return {times,relative};
}
function across(data,k){
  const per=cases.map((_,i)=>data[i+"."+k]);
  const times={},relative={};
  for(const m of Object.keys(per[0].times)){
    times[m]={};
    if(m!=="cascade")relative[m]={};
    for(const name of Object.keys(per[0].times[m])){
      const sample=per.map(v=>v.times[m][name]);
      times[m][name]={median:med(sample.map(v=>v.median)),madFraction:med(sample.map(v=>v.madFraction))};
      if(m!=="cascade")relative[m][name]=med(per.map(v=>v.relative[m][name]));
    }
  }
  return {times,relative};
}
function makeLedger(cascade,groups){
  const data=run(cascade,groups);
  return {hash:hash(data),data};
}
function checkRows(groups,data){
  const lookup=new Map(groups.map(g=>[g.id,g])),first=new Map();
  assert.deepEqual(data.inputs,json(groups));
  assert.equal(data.host.omp,"1");
  assert.match(data.host.pinned,/^[0-9]+$/);
  for(const [part,order] of [["rows",schedule()],["children",isolated()]]){
    const rows=data[part];
    assert.equal(rows.length,order.length);
    for(const [j,[id,r,m]] of order.entries()){
      const row=rows[j];
      inspect(lookup.get(id),row,r,m);
      if(part==="children")assert.ok(nat(row.wall)&&row.wall>row.ns.at(-1));
      const k=id+"."+m;
      if(!first.has(k))first.set(k,row.work);
      assert.deepEqual(row.work,first.get(k));
    }
  }
  return first;
}
function faults(groups,ledger){
  const {rows,children}=ledger.data;
  let count=0;
  function reject(fn){
    assert.throws(fn,assert.AssertionError);
    count++;
  }
  for(const m of methods){
    const g=groups[0],source=rows.find(r=>r.id===g.id&&r.m===m);
    const bad=fn=>{
      const q=structuredClone(source);
      fn(q);
      reject(()=>inspect(g,q,source.r,m));
    };
    bad(q=>q.id="bad");
    bad(q=>q.r++);
    bad(q=>q.m="bad");
    bad(q=>q.ns[1]=0);
    bad(q=>q.ns[3]=q.ns[2]-1);
    bad(q=>q.ns.pop());
    bad(q=>q.digests[1]="bad");
    bad(q=>q.digests.pop());
    bad(q=>q.work.pop());
    if(m!=="oracle"){
      bad(q=>q.work[0].mode="bad");
      bad(q=>q.work[0].steps++);
    }
    if(m==="cascade"){
      bad(q=>q.work[0].stages--);
      bad(q=>q.work[0].rows--);
      bad(q=>q.work[0].probes=-1);
      bad(q=>q.work[0].bracket=-1);
      bad(q=>q.work[0].rounds--);
      bad(q=>q.work[0].partial++);
      bad(q=>{q.work[0].steps++;q.work[0].folded--});
    }
  }
  reject(()=>checkRows(groups,{...ledger.data,rows:rows.slice(1)}));
  reject(()=>checkRows(groups,{...ledger.data,children:children.slice(1)}));
  const other=structuredClone(ledger.data);
  other.rows[0].ns[1]++;
  reject(()=>assert.equal(hash(other),ledger.hash));
  const old=rows.find(r=>r.id===groups.at(-1).id&&r.m==="weighted");
  const broken=structuredClone(old);
  broken.work.at(-1).reuses++;
  reject(()=>inspect(groups.at(-1),broken,old.r,old.m));
  return count;
}
function verify(groups,ledger){
  assert.equal(hash(ledger.data),ledger.hash);
  const {host,rows,children}=ledger.data;
  const first=checkRows(groups,ledger.data);
  const perCase={},isolatedTimes={};
  for(const g of groups){
    perCase[g.id]=reduce(g,rows.filter(r=>r.id===g.id));
    const kids=children.filter(r=>r.id===g.id);
    if(kids.length)isolatedTimes[g.id]=aggregate(kids);
  }
  const plans=[...rows,...children];
  return {hash:ledger.hash,host,plans:plans.length,answers:plans.reduce((s,r)=>s+r.work.length,0),
    methods:first.size,controls:faults(groups,ledger),across:clocks.map((_,k)=>across(perCase,k)),isolatedTimes,perCase};
}
function replay(cascade,groups,ledger){
  assert.equal(hash(ledger.data),ledger.hash);
  const first=checkRows(groups,ledger.data);
  let answers=0,plans=0;
  for(const g of groups)for(const m of g.methods){
    const row=measure(cascade,g,0,m);
    inspect(g,row,0,m);
    assert.deepEqual(row.work,first.get(g.id+"."+m));
    plans++;
    answers+=row.digests.length;
  }
  return {inputs:hash(json(groups)),plans,answers};
}
function pilot(cascade,groups){
  let count=0;
  const cache=new Map();
  for(const g of groups)for(const m of g.methods){
    const row=measure(cascade,g,0,m);
    inspect(g,row,0,m);
    count+=row.work.length;
    cache.set(g.id+"."+m,row);
  }
  const rows=schedule().map(([id,r,m])=>({...cache.get(id+"."+m),r}));
  const children=isolated().map(child);
  const data={rows,children,inputs:json(groups),host:{omp:"1",pinned:"0"}};
  const result=verify(groups,json({hash:hash(data),data}));
  return {checked:count,children:children.length,controls:result.controls};
}
function main(){
  const [mode,file,arg]=process.argv.slice(2);
  const cascade=mode==="verify"?null:require("../web/cascade.js");
  if(mode==="child"){
    const [i,k]=file.split(".").map(Number);
    return measure(cascade,fixture(i,k),Number(arg),"cascade");
  }
  const groups=all();
  if(mode==="measure")return makeLedger(cascade,groups);
  if(mode==="pilot")return pilot(cascade,groups);
  const ledger=JSON.parse(fs.readFileSync(file,"utf8"));
  if(mode==="verify")return verify(groups,ledger);
  if(mode==="replay")return replay(cascade,groups,ledger);
  throw Error("mode");
}
console.log(JSON.stringify(main()));
