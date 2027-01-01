"use strict";
const assert=require("node:assert/strict");
const {spawnSync}=require("node:child_process");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {sample,random}=require("./generate.js");
const {build,parse}=require("../web/source.js");
const Engine=require("../web/engine.js"),Frozen=require("../../continuity/web/continuity.js");
const {discover}=require("../web/check.js");
const ns=()=>process.hrtime.bigint();
const elapsed=start=>Number(ns()-start);
const median=xs=>{
  const a=xs.slice().sort((x,y)=>x-y),n=a.length;
  return (a[n>>1]+a[(n-1)>>1])/2;
};
const pack=ram=>ram.reduceRight((x,d)=>x*16n+BigInt(d),0n);
const unpack=x=>Array.from({length:16},(_,i)=>Number((x>>BigInt(4*i))&15n));
const policies=["frozen","stripped","inferred","verified"];
function header(input){
  const {entry,control:q,step,double,body}=parse(input);
  const lines=["#define ENTRY "+entry,"#define CONTROL "+q,"static inline void update(unsigned *x){",
    "x["+q+"]=(x["+q+"]*"+(double?2:1)+"+"+step+")&15;"];
  function action([op,i,j]){
    if(op==="repeat"){
      for(let k=0;k<i;k++)j.forEach(action);
    }else if(op==="unless"||op==="below"){
      lines.push("if(x["+q+"]"+(op==="unless"?"!=":"<")+i+"){");
      action(j);lines.push("}");
    }else if(op!=="wait"){
      const a="x["+i+"]",b=["set","bias"].includes(op)?String(j):"x["+j+"]";
      lines.push(a+"=("+({copy:b,set:b,add:a+"+"+b,bias:a+"+"+b,sub:a+"-"+b})[op]+")&15;");
    }
  }
  body.forEach(action);lines.push("}");
  return lines.join("\n")+"\n";
}
function exec(command,args,input,opts={}){
  const r=spawnSync(command,args,{encoding:"utf8",input,timeout:180000,maxBuffer:32000000,...opts});
  if(r.status!==0)throw Error([command,r.error,r.status,r.stderr].join(" "));
  return r.stdout;
}
function create(seed,held){
  const rng=random(seed),source=sample(rng,3,held).source;
  const start=ns(),a=build(source),lowerNs=elapsed(start);
  const panels=[1,8,24,128,512,1].map((k,i)=>{
    const end=i===5?1000000000:2097152;
    return Array.from({length:k},(_,j)=>({state:[{...a.start[0],ram:Array.from({length:16},()=>rng(16))}],
      ticks:Math.floor((j+1)*end/k)-Math.floor(j*end/k)}));
  });
  return {a,source,panels,lowerNs};
}
function native(dir,data,audit){
  const {a,source,panels}=data;
  fs.writeFileSync(path.join(dir,"payload.h"),header(source));
  const runner=path.join(dir,"runner"),start=ns();
  const options=audit?["-O1","-g","-no-pie","-fsanitize=address,undefined","-fno-sanitize-recover=all"]:["-O3","-march=native"];
  exec("gcc",["-std=c17","-Werror","-Wall","-Wextra","-Wpedantic",...options,"-I../..","-I"+dir,"lab/native.c","../../layer4/jit_compiler.c","-ldl","-o",runner]);
  const gccNs=elapsed(start);
  const input=Buffer.concat([Buffer.from(a.devices[0].rom),Buffer.from(panels.flat().map(x=>x.ticks+" "+pack(x.state[0].ram)).join("\n")+"\n")]);
  return {gccNs,run:()=>{
    const lines=exec(runner,[],input).trim().split("\n");
    const [host,jit]=lines.shift().split(" ").map(Number),rss=Number(lines.pop());
    assert.equal(lines.length,panels.flat().length);
    const ref=[],times=[];
    for(const panel of panels){
      const answers=[],costs={host:[],jit:[]};
      for(const x of panel){
        const [h,j,pc,regs,flags,ram]=lines.shift().split(" ").map(BigInt);
        answers.push({pc:Number(pc),regs:Number(regs),flags:Number(flags),ram:unpack(ram)});
        costs.host.push(Number(h));costs.jit.push(Number(j));
      }
      ref.push(answers);times.push(costs);
    }
    return {host,jit,rss,times,ref};
  }};
}
function episode(policy,a,panel,reference){
  const opts={native:panel[0].ticks>2097152},answers=[];
  let start=ns();
  const claim=policy==="inferred"?discover(a.devices,[],a.start):policy==="verified"?a.proof:null;
  if(policy==="inferred")assert(claim);
  const plan=policy==="frozen"?Frozen.compile(a.devices,[],"auto",opts):Engine.compile(a.devices,[],claim,opts);
  const buildNs=elapsed(start),times=[];
  let refused=0,steps=0,folded=0;
  const modes={};
  for(const x of panel){
    start=ns();
    try{
      const y=plan.run(x.state,x.ticks);
      times.push(elapsed(start));answers.push(y);
    }catch(e){
      if(!(e instanceof Engine.Refusal))throw e;
      times.push(elapsed(start));answers.push(null);
    }
  }
  answers.forEach((y,i)=>{
    if(y===null){refused++;return}
    assert.equal(y.complete,true);assert.equal(y.status,"deadline");
    assert.equal(y.elapsed,panel[i].ticks);assert.equal(y.work.steps+y.work.folded,y.elapsed);
    assert.deepEqual(y.states,[reference[i]]);assert.deepEqual(y.hits,[0n]);assert.deepEqual(y.counts,[]);
    modes[y.work.mode]=(modes[y.work.mode]||0)+1;
    steps+=y.work.steps;folded+=y.work.folded;
  });
  const info=plan.info();
  return {buildNs,firstNs:buildNs+times[0],queryNs:times.reduce((a,b)=>a+b),refused,steps,folded,modes,
    verifyNs:info.verifiedNs??0,matrixBytes:info.powerBytes??0};
}
function summarize(rows){
  return rows.map(panel=>{
    const out={};
    for(const key of Object.keys(panel.trials[0])){
      const vals=panel.trials.map(v=>v[key]);
      const med=k=>median(vals.map(x=>x[k]));
      const totals=vals.map(x=>x.buildNs+x.queryNs).sort((a,b)=>a-b);
      out[key]={buildNs:med("buildNs"),firstNs:med("firstNs"),queryNs:med("queryNs"),
        totalNs:median(totals),p95Ns:totals[Math.ceil(totals.length*.95)-1],refused:vals.reduce((s,x)=>s+x.refused,0)};
    }
    return out;
  });
}
function run(seed,held=false,reps=4,audit=false){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"chronicle-"));
  try{
    const data=create(seed,held),{a,source,panels,lowerNs}=data;
    const {gccNs,run}=native(dir,data,audit);
    const rows=panels.map(p=>({queries:p.length,clocks:p.reduce((s,x)=>s+x.ticks,0),trials:[]}));
    let expected;
    const rss=[];
    for(let rep=0;rep<reps;rep++){
      const {ref,times,host,jit,rss:mem}=run();rss.push(mem);
      if(!expected)expected=ref;else assert.deepEqual(ref,expected);
      for(let i=0;i<panels.length;i++){
        const result={};
        for(const key of ["host","jit"]){
          const buildNs=key==="jit"?jit:host,ts=times[i][key];
          result[key]={buildNs,firstNs:buildNs+ts[0],queryNs:ts.reduce((a,b)=>a+b),refused:0};
        }
        const order=policies.slice(rep%4).concat(policies.slice(0,rep%4));
        for(const policy of order){
          result[policy]=episode(policy,a,panels[i],ref[i]);
        }
        rows[i].trials.push(result);
      }
    }
    return {seed,held,reps,source,lowerNs,gccNs,node:process.version,cpu:os.cpus()[0].model,
      gcc:exec("gcc",["-dumpfullversion"]).trim(),nativePeakKiB:Math.max(...rss),
      nodePeakKiB:process.resourceUsage().maxRSS,rows,summary:summarize(rows)};
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
if(require.main===module){
  const [arg,key="72917"]=process.argv.slice(2);
  const data=run(Number(key),arg==="blind",arg==="blind"?8:1,arg==="audit");
  console.log(JSON.stringify(data));
}
module.exports={run,summarize,create};
