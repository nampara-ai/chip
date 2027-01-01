"use strict";
const {execFileSync}=require("node:child_process");
const fs=require("node:fs"),assert=require("node:assert/strict");
const old=require("../../chronicle/evidence/period.json");
const C=require("../../chronicle/web/chronicle.js");
const F=require("../web/foundry.js");
const {pack}=require("../web/packet.js");
const {generator}=require("../lab/discovery.js");
const digest=xs=>require("node:crypto").createHash("sha256").update(JSON.stringify(xs)).digest("hex");
const build="../../build/foundry";
const ramWord=x=>x.reduceRight((n,v)=>16n*n+BigInt(v),0n);
const seed=Number(fs.readFileSync("evidence/SEED","utf8"));
const {source,deadline,s}=old;
const {control,body}=source;
const a=C.build(source);
const image=pack(C.verify(a.devices,[],a.proof));
function header(){
  function emit([name,i,j]){
    if(name==="unless")return "if(x[CONTROL]!="+i+"){"+emit(j)+"}";
    assert(["add","sub"].includes(name));
    return "x["+i+"]=(x["+i+"]"+(name==="add"?"+":"-")+"x["+j+"])&15;";
  }
  return ["#define CONTROL "+control,"static inline void update(unsigned *x){",
    "x[CONTROL]=(x[CONTROL]+1)&15;",...body.map(emit),"}",""].join("\n");
}
const panel=["fixed","variable"].map(name=>{
  const r=generator(seed+name,-1);
  return Array.from({length:128},()=>{
    const ram=s[0].ram.map((x,i)=>name==="fixed"||i===control?x:r(16));
    return {s:[{...s[0],ram}],t:name==="fixed"?deadline:deadline-r(500000000)};
  });
});
function score(samples){
  assert.equal(samples.length,24);
  assert(samples.every(v=>v.length===2&&v.every(x=>Number.isSafeInteger(x)&&x>0)));
  const med=xs=>{xs.sort((a,b)=>a-b);return (xs[11]+xs[12])/2};
  const [special,general]=[0,1].map(i=>med(samples.map(row=>row[i]/128)));
  const paired=med(samples.map(([a,b])=>a/b));
  return {special,general,paired,won:samples.filter(([a,b])=>b<a).length};
}
function run(){
  fs.writeFileSync(build+"/update.h",header());
  execFileSync("gcc",["-std=c17","-march=native","-O3","-Wall","-Wextra","-Wpedantic","-Werror",
    "-Inative","-I../..","-I"+build,"paired/compare.c","native/plan.c","../../layer4/jit_compiler.c","-ldl","-o",build+"/paired"]);
  const input=Buffer.concat([image,Buffer.from(panel.flat().map(x=>x.t+" "+ramWord(x.s[0].ram)).join("\n")+"\n")]);
  const rows=execFileSync(build+"/paired",[],{input,encoding:"utf8",timeout:180000}).trim().split("\n");
  const construction=rows.shift().split(" ").map(Number);
  const results=panel.map(()=>{
    const outputs=rows.splice(0,128);
    const samples=rows.splice(0,24).map(line=>line.split(" ").map(Number));
    return {digest:digest(outputs),samples,summary:score(samples)};
  });
  assert.equal(rows.length,0);
  return {seed,construction,results};
}
function check(report){
  assert.equal(report.seed,seed);
  assert(report.construction.length===2&&report.construction.every(x=>Number.isSafeInteger(x)&&x>0));
  const plans=[C,F].map(m=>m.compile(a.devices,[],a.proof));
  assert.equal(report.results.length,2);
  for(const [i,row] of report.results.entries()){
    assert.deepEqual(row.summary,score(row.samples));
    const outputs=panel[i].map(({s,t})=>{
      const [x,y]=plans.map(p=>p.run(s,t).states);
      assert.deepEqual(x,y);
      const [{pc,regs,flags,ram}]=x;
      return [pc,regs,flags,ramWord(ram)].join(" ");
    });
    assert.equal(digest(outputs),row.digest);
  }
  return report.results.map(r=>r.summary);
}
if(process.argv[2]==="check")console.log(JSON.stringify(check(JSON.parse(fs.readFileSync("evidence/paired.json","utf8")))));
else{
  const result=run();
  check(result);
  console.log(JSON.stringify(result));
}
