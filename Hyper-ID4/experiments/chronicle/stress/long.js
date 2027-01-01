"use strict";
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {spawnSync}=require("node:child_process");
const assert=require("node:assert/strict");
const {random}=require("../lab/generate.js");
const C=require("../web/chronicle.js");
const Frozen=require("../../continuity/web/continuity.js");
const {create}=require("../lab/race.js");
const Dense=require("../../dispatch/web/compiler.js");
const n=16*8*32767,deadline=1000000000;
const start=()=>process.hrtime.bigint();
const ns=t=>Number(start()-t);
const median=xs=>{
  const a=xs.slice().sort((u,v)=>u-v);
  return (a[5]+a[6])/2;
};
function screen(seed){
  const rand=random(seed);
  for(let attempt=1;attempt<=1024;attempt++){
    const digits=Array.from({length:16},(_,i)=>i);
    for(let j=15;j>0;j--){
      const k=rand(j+1);
      [digits[j],digits[k]]=[digits[k],digits[j]];
    }
    const entry=rand(256),control=digits.pop();
    const body=digits.map((j,i)=>["add",j,digits[(i+1)%15]]);
    for(let i=0;i<19;i++){
      const j=rand(15),k=(j+1+rand(14))%15;
      body.push([rand(2)?"add":"sub",digits[j],digits[k]]);
    }
    body.push(["unless",0,["add",digits[0],digits[7]]]);
    const source={entry,control,body};
    const a=C.build(source),s=a.start;
    s[0].ram[digits[0]]=1;
    const p=C.compile(a.devices,[],a.proof);
    const same=r=>s[0].ram.every((v,j)=>v===r.states[0].ram[j]);
    const out=p.measure(s,n);
    if(out.elapsed<=deadline||!same(out)||[2,7,31,151].some(k=>same(p.measure(s,n/k))))continue;
    return {source,s,period:out.elapsed,attempt};
  }
  throw Error("no qualifying candidate");
}
function header({control,body}){
  const lines=["#define CONTROL "+control,"static inline void update(unsigned *x){",
    "x["+control+"]=(x["+control+"]+1)&15;"];
  function emit([op,i,j]){
    if(op==="unless"){
      lines.push("if(x["+control+"]!="+i+"){");emit(j);lines.push("}");
    }else{
      assert(["add","sub"].includes(op));
      lines.push("x["+i+"]=(x["+i+"]"+(op==="add"?"+":"-")+"x["+j+"])&15;");
    }
  }
  body.forEach(emit);
  return lines.concat("}","").join("\n");
}
function exec(cmd,args,input){
  const r=spawnSync(cmd,args,{input,encoding:"utf8",timeout:180000});
  if(r.status!==0)throw Error([cmd,r.status,r.error,r.stderr].join(" "));
  return r.stdout;
}
function validateShort(){
  const rows=[];
  for(let k=5;k<=7;k++){
    const seed=Number(fs.readFileSync("evidence/SEED","utf8"))+k;
    const {a,panels}=create(seed>>>0,true),s=panels.at(-1)[0].state;
    const d=Dense.compile(a.devices,[],"dense"),seen=new Map();
    let y=s,t=0;
    while(t<=1000000){
      const key=JSON.stringify(y);
      if(seen.has(key)){
        const lead=seen.get(key),period=t-lead;
        const answer=d.run(s,lead+(deadline-lead)%period);
        assert.deepEqual(answer.states,C.compile(a.devices,[],a.proof).run(s,deadline).states);
        rows.push({seed:seed>>>0,lead,period});break;
      }
      seen.set(key,t);
      y=d.run(y,1).states;t++;
    }
    assert.equal(rows.length,k-4);
  }
  return rows;
}
function run(draw){
  const earlier=validateShort();
  const {source,s,period,attempt}=screen(draw);
  const load=start(),a=C.build(source),lowerNs=ns(load);
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"chrono-period-"));
  try{
    fs.writeFileSync(path.join(tmp,"update.h"),header(source));
    const exe=path.join(tmp,"run"),before=start();
    exec("gcc",["-std=c17","-O3","-march=native","-Wall","-Wextra","-Wpedantic","-Werror",
      "-I../..","-I"+tmp,"stress/control.c","../../layer4/jit_compiler.c","-ldl","-o",exe]);
    const gccNs=ns(before);
    const memory=s[0].ram.reduceRight((t,x)=>16n*t+BigInt(x),0n);
    const input=Buffer.concat([Buffer.from(a.devices[0].rom),Buffer.from([source.entry,memory,period,deadline].join(" ")+"\n")]);
    const lines=exec(exe,[],input).trim().split("\n");
    const [pc,regs,flags,bits]=lines.shift().split(" ").map(BigInt);
    const state=[{pc:Number(pc),regs:Number(regs),flags:Number(flags),
      ram:Array.from({length:16},(_,i)=>Number((bits>>BigInt(4*i))&15n))}];
    const [scanNs,setupNs,extraNs,jitBuildNs,lap,indexNs,levels]=lines.shift().split(" ").map(Number);
    assert.equal(n/16*lap,period);
    const samples=lines.map(x=>x.split(" ").map(Number));
    const {devices,wires}=a;
    const first=start();
    const old=Frozen.compile(devices,wires,"auto").run(s,deadline);
    const frozenNs=ns(first);
    assert.deepEqual(old.states,state);
    const methods=["verified","inferred"],queries={verified:[],inferred:[]};
    for(let i=0;i<12;i++){
      for(const mode of methods){
        const t=start(),proof=mode==="verified"?a.proof:C.discover(devices,wires,s);
        assert(proof);
        const plan=C.compile(devices,wires,proof),build=ns(t);
        const clock=start(),out=plan.run(s,deadline),first=ns(clock);
        const repeat=start(),warm=plan.run(s,deadline),warmNs=ns(repeat);
        for(const v of [out,warm]){
          assert.deepEqual(v.states,state);assert.equal(v.work.mode,"law");
          assert.equal(v.work.steps+v.work.folded,deadline);
          assert.equal(v.elapsed,deadline);
        }
        queries[mode].push({build,first,warmNs,total:build+first,steps:out.work.steps,
          folded:out.work.folded,built:out.work.built,applications:out.work.applications});
      }
      methods.reverse();
    }
    return {draw,earlier,attempt,source,s,deadline,period,state,lowerNs,gccNs,scanNs,setupNs,extraNs,jitBuildNs,lap,indexNs,levels,
      samples,queries,frozenNs,mode:old.work.mode};
  }finally{fs.rmSync(tmp,{force:true,recursive:true})}
}
function validate(d){
  assert.deepEqual(d.earlier,validateShort());
  const {source,s,period,attempt}=screen(d.draw);
  assert.deepEqual({source,s,period,attempt},{source:d.source,s:d.s,period:d.period,attempt:d.attempt});
  assert.equal(d.deadline,deadline);assert.equal(d.lap*n/16,period);
  const a=C.build(source),p=C.compile(a.devices,[],a.proof),expected=p.run(s,deadline);
  assert.deepEqual(d.state,expected.states);
  const score={};
  for(const k of ["scanNs","setupNs","extraNs","indexNs","levels","jitBuildNs","lowerNs","gccNs","frozenNs"])assert(Number.isSafeInteger(d[k])&&d[k]>0);
  assert.equal(d.samples.length,12);
  for(const x of d.samples)assert(x.length===4&&x.every(y=>Number.isSafeInteger(y)&&y>0));
  for(const [i,k] of ["jit","loop","specialized","cached"].entries())score[k]=median(d.samples.map(r=>r[i]));
  for(const k of ["verified","inferred"]){
    const rows=d.queries[k];assert.equal(rows.length,12);
    for(const r of rows){
      for(const f of ["build","first","warmNs"])assert(Number.isSafeInteger(r[f])&&r[f]>0);
      assert.equal(r.total,r.build+r.first);
      for(const f of ["steps","folded","built","applications"])assert.equal(r[f],expected.work[f]);
    }
    score[k]=Object.fromEntries(["build","first","warmNs","total"].map(f=>[f,median(rows.map(r=>r[f]))]));
  }
  return score;
}
if(process.argv[2]==="check"){
  const d=JSON.parse(fs.readFileSync("evidence/period.json","utf8"));
  assert.equal(d.draw,Number(fs.readFileSync("evidence/PERIOD_SEED","utf8")));
  const expected=validate(d);
  assert.deepEqual(expected,d.score);
  console.log(JSON.stringify(expected));
}else{
  const d=run(Number(process.argv[2]));
  console.log(JSON.stringify({...d,score:validate(d)}));
}
