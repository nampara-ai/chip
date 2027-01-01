"use strict";
const fs=require("node:fs"),os=require("node:os");
const {execFileSync}=require("node:child_process");
const assert=require("node:assert/strict");
const F=require("../web/foundry.js");
const C=require("../../chronicle/web/chronicle.js");
const old=require("../../chronicle/evidence/period.json");
const {reference}=require("../tests/oracle.js");
const {generate,search,deadline}=require("./long.js");
const {pack}=require("../web/packet.js");
const {generator}=require("./discovery.js");
const digest=x=>require("node:crypto").createHash("sha256").update(JSON.stringify(x)).digest("hex");
const now=()=>process.hrtime.bigint();
const elapsed=t=>Number(now()-t);
const read=name=>fs.readFileSync("evidence/"+name,"utf8");
const trials=12,batch=128;
function median(xs){
  const v=xs.slice().sort((a,b)=>a-b);
  return (v[5]+v[6])/2;
}
function samples(x,n=trials){
  assert(Array.isArray(x)&&x.length===n&&x.every(t=>Number.isSafeInteger(t)&&t>0));
}
function score(row){
  const {native,queries}=row;
  samples([native.scan,native.build,native.load],3);
  samples(native.jit,13);samples(native.kernel,13);
  assert.deepEqual(Object.keys(queries),row.index===null?["foundry","inferred","chronicle"]:["foundry","inferred"]);
  const out={jit:median(native.jit.slice(1)),kernel:median(native.kernel.slice(1))};
  for(const [mode,record] of Object.entries(queries)){
    const {compile,first,warm,panels}=record;
    for(const x of [compile,first,warm])samples(x);
    const times={build:median(compile),first:median(first),total:median(compile.map((x,i)=>x+first[i])),warm:median(warm)};
    assert.deepEqual(Object.keys(panels),mode==="inferred"?[]:["fixed","variable","churn"]);
    for(const [key,values] of Object.entries(panels)){
      samples(values);
      times[key]=median(values)/batch;
    }
    out[mode]=times;
  }
  return out;
}
function native(a,s,extra){
  const bytes=pack(a.proof);
  const input=Buffer.concat([bytes,Buffer.from(s[0].ram),Buffer.from(deadline+"\n"+extra.map(x=>x.n+" "+x.state[0].ram.reduceRight((v,y)=>v*16n+BigInt(y),0n)).join("\n")+"\n")]);
  const lines=execFileSync("../../build/foundry/race",[],{input,encoding:"utf8",timeout:180000}).trim().split("\n");
  function unpack(line){
    const [pc,regs,flags,bits]=line.split(" ").map(BigInt);

    return [{pc:Number(pc),regs:Number(regs),flags:Number(flags),
    ram:Array.from({length:16},(_,i)=>Number(bits>>BigInt(i*4)&15n))}];
  }
  const states=unpack(lines.shift());
  const [scan,build,load]=lines.shift().split(" ").map(Number);
  const data=lines.splice(0,13).map(s=>s.split(" ").map(Number));
  assert.equal(lines.length,extra.length);
  for(const x of extra)x.expected=unpack(lines.shift());
  return {states,scan,build,load,varied:digest(extra.map(x=>x.expected)),jit:data.map(x=>x[0]),kernel:data.map(x=>x[1])};
}
function assemble(seed,index){
  const {source,s}=index===null?old:generate(seed,index);
  const a=(index===null?C:F).build(source);
  return {a,s,source};
}
function panel(seed,index,s,source,kind){
  const rng=generator(seed+kind,index??-1),slots=source.controls??[source.control];
  return Array.from({length:batch},(_,j)=>{
    if(kind==="fixed")return {state:s,n:deadline};
    const ram=s[0].ram.map((x,i)=>slots.includes(i)?x:rng(16));
    if(kind==="churn")ram[slots[0]]=(ram[slots[0]]+j)&15;
    return {state:[{...s[0],ram}],n:deadline-rng(500000000)};
  });
}
function run(seed,index){
  const {a,s,source}=assemble(seed,index),{devices,wires,proof}=a;
  const panels=["fixed","variable","churn"].map(k=>panel(seed,index,s,source,k));
  const raw=native(a,s,panels[1].concat(panels[2]));
  const methods=["foundry","inferred"];
  if(index===null)methods.push("chronicle");
  const queries=Object.fromEntries(methods.map(k=>[k,{compile:[],first:[],warm:[],panels:{}}]));
  const plans={};
  function check(x,expected,n,k){
    assert.equal(x.work.mode,k==="chronicle"?"law":"native-law");
    assert(x.complete&&x.status==="deadline"&&x.hits[0]===0n&&x.elapsed===n&&x.work.steps+x.work.folded===n);
    assert.deepEqual(x.states,expected);
  }
  for(let i=0;i<trials;i++)for(let j=0;j<methods.length;j++){
    const k=methods[(i+j)%methods.length],r=queries[k];
    const start=now();
    const plan=k==="inferred"?F.infer(devices,wires,s):(k==="chronicle"?C:F).compile(devices,wires,proof);
    const build=elapsed(start);
    const t=now(),first=plan.run(s,deadline),cold=elapsed(t);
    const t2=now(),again=plan.run(s,deadline),warm=elapsed(t2);
    check(first,raw.states,deadline,k);check(again,raw.states,deadline,k);
    assert.equal(again.work.built,0);
    r.compile.push(build);r.first.push(cold);r.warm.push(warm);
    plans[k]=plan;
  }
  const work=plans.foundry.run(s,deadline).work;
  const nativeBytes=plans.foundry.info().nativeBytes;
  const selected=methods.filter(k=>k!=="inferred");
  for(const kind of ["fixed","variable","churn"]){
    const cases=panels.shift();
    const expected=cases.map(x=>kind==="fixed"?raw.states:x.expected);
    for(const k of selected)queries[k].panels[kind]=[];
    for(let i=-1;i<trials;i++)for(let j=0;j<selected.length;j++){
      const k=selected[(i+1+j)%selected.length],p=plans[k],out=new Array(batch);
      const start=now();
      for(let m=0;m<batch;m++)out[m]=p.run(cases[m].state,cases[m].n);
      const ns=elapsed(start);
      if(i>=0)queries[k].panels[kind].push(ns);
      for(let m=0;m<batch;m++)check(out[m],expected[m],cases[m].n,k);
    }
  }
  const row={index,source,s,native:raw,work,nativeBytes,queries};
  row.ns=score(row);
  return row;
}
function check(data,seed){
  assert.equal(data.seed,seed);
  assert.equal(data.deadline,deadline);
  assert.equal(data.batch,batch);
  const screening=search(seed,3);
  assert.deepEqual(data.screening,screening);
  assert.deepEqual(data.rows.map(row=>row.index),[null,...screening.accepted]);
  for(const row of data.rows){
    const {a,s,source}=assemble(seed,row.index);
    assert.deepEqual(row.source,source);assert.deepEqual(row.s,s);
    const p=F.compile(a.devices,[],a.proof);
    const first=p.run(s,deadline),again=p.run(s,deadline);
    assert.equal(first.work.lead,0);assert(first.work.folded>0);
    assert.deepEqual(again.states,row.native.states);
    assert.deepEqual(again.work,row.work);
    assert.equal(row.nativeBytes,p.info().nativeBytes);
    assert.equal(row.work.steps+row.work.folded,deadline);
    assert.deepEqual(row.ns,score(row));
    const varied=["variable","churn"].flatMap(k=>panel(seed,row.index,s,source,k));
    assert.equal(row.native.varied,digest(varied.map(x=>p.run(x.state,x.n).states)));
    const expected=reference(a,s,BigInt(deadline),source.controls??[source.control]);
    assert.deepEqual(row.native.states,expected.states);
    assert.equal(row.work.rounds,Number(expected.rounds));
    if(row.index===null)assert.deepEqual(row.native.states,old.state);
  }
  const a=data.rows[0];
  const mutate=[
    x=>x.native.jit.pop(),x=>x.native.kernel[2]=0,x=>x.queries.foundry.warm[3]=-1,
    x=>x.queries.chronicle.panels.fixed.pop(),x=>x.queries.inferred.first.pop(),
    x=>x.ns.foundry.fixed++,x=>x.ns.jit++
  ];
  for(const fn of mutate){
    const b=structuredClone(a);fn(b);
    assert.throws(()=>assert.deepEqual(b.ns,score(b)),assert.AssertionError);
  }
  return {verified:data.rows.length,mutations:mutate.length};
}
function race(seed,count){
  const screening=search(seed,count);
  const rows=[null,...screening.accepted].map(i=>run(seed,i));
  return {seed,deadline,batch,screening,rows,node:process.version,cpu:os.cpus()[0].model,arch:os.arch(),
    affinity:fs.readFileSync("/proc/self/status","utf8").match(/Cpus_allowed_list:\s*([^\n]+)/)[1],
    compiler:execFileSync("gcc",["--version"],{encoding:"utf8"}).split("\n")[0]};
}
if(require.main===module){
  const dev=process.argv[2]==="dev";
  const seed=dev?"dev":Number(read("SEED"));
  const result=process.argv[2]==="check"?check(JSON.parse(read("race.json")),seed):race(seed,dev?1:3);
  console.log(JSON.stringify(result));
}
