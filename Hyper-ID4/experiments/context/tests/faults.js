"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const {createRequire}=require("node:module");
const {isDeepStrictEqual}=require("node:util");
const {example,reference}=require("./orbits.js");
const file=require.resolve("../web/context.js");
const src=fs.readFileSync(file,"utf8");
const edits=[
  ["clock-join","clocks:a.clocks+b.clocks","clocks:a.clocks+b.clocks+1n"],
  ["flag-keep","(state.flags&a.keep)|a.flags","a.flags"],
  ["pc-displacement","delta:(a.delta+b.delta)&255","delta:0"],
  ["digit-join","if(out[i]<0)out[i]=a.out[i];","if(a.out[i]>=0)out[i]=a.out[i];"],
  ["cycle-ram","state.ram[j]=a.out[j];","state.ram[j]=n>1n?(1^a.out[j]):a.out[j];"],
  ["cycle-counts","counts[j]+=a.counts[j]*n;","counts[j]+=a.counts[j];"],
  ["cycle-cost","elapsed+=n*a.clocks;","elapsed+=a.clocks;"],
  ["return-clipping","(!round||!a.trailing)","true"],
  ["stopping-atom","elapsed+=steps;hits=q.hits;","elapsed+=steps;hits=[0n];"],
  ["stopping-ram","Object.assign(state,q.states[0]);","state.pc=q.states[0].pc;"],
  ["terminal-counts","counts[j]+=BigInt(q.counts[j]);","counts[j]+=0n;"],
  ["carry-restart","prior=climb(r.out,i)","prior=climb(r.out.map(x=>x<0?x:0),i)"],
  ["collapse-all-handoffs",'const key=out.join(",");','const key="*";'],
  ["follow-local-only","16*prior.context+r.next","r.next"],
  ["ignore-inherited","16*context+u","u"],
  ["restart-key","k=0;k<i;k++","k=1;k<i;k++"],
  ["premature-cycle","while(!seen.has(j)){\n          seen.set(j,path.length);","while(!seen.has(j&15)){\n          seen.set(j&15,path.length);"],
  ["set-add","((c[0]^c[1])+c[2])&15","((c[0]+c[2])^c[1])&15"],
  ["xor-write","c[1]^=y;","c[1]^=0;"],
  ["add-write","c[2]+=y;","c[2]+=0;"],
  ["context-identity","r.context=ids.get(key);","r.context=0;"]
];
const batch=[];
for(let i=0;i<220;i++){
  const b=example(i),r=reference(b);
  const cases=[];
  for(const j of new Set([0,1,2,3,7,15,31,r.records.length-1])){
    const q=r.records[j];
    if(!q)continue;
    cases.push(["measure",j,q]);
    const t=q.elapsed+3,u=r.p.run(q.states,3);
    cases.push(["run",t,{states:u.states,hits:u.hits,elapsed:q.elapsed+u.elapsed,counts:q.counts.map((n,k)=>n+u.counts[k])}]);
  }
  if(r.publicReply)cases.push(["run",r.clocks,r.publicReply]);
  else{
    const q=r.records.at(-1),a=r.records[r.start],n=r.start+123*r.length;
    const far={states:q.states,elapsed:a.elapsed+123*(q.elapsed-a.elapsed),hits:[0n],counts:a.counts.map((v,k)=>v+123*(q.counts[k]-v))};
    cases.push(["measure",n,far]);
    for(const offset of [1,6,11,16]){
      const u=r.p.run(q.states,offset),t=far.elapsed+offset;
      cases.push(["run",t,{states:u.states,hits:u.hits,elapsed:t,counts:far.counts.map((v,k)=>v+u.counts[k])}]);
    }
  }
  batch.push({b,cases});
}
function witness(code){
  const mod={exports:{}};
  new Function("module","require",code)(mod,createRequire(file));
  let answers=0,skipped=0;
  for(const [id,{b,cases}] of batch.entries()){
    const p=mod.exports.compile(b.devices,b.wires,"context");
    for(const [kind,budget,want] of cases){
      let q;
      try{q=p[kind]([b.state],budget)}catch{skipped++;continue}
      const fields=["states","counts","hits","elapsed"].filter(k=>!isDeepStrictEqual(q[k],want[k]));
      answers++;
      if(fields.length)return {id,kind,budget,fields,skipped};
    }
  }
  return {answers,skipped};
}
const clean=witness(src);
assert(clean.answers>0&&clean.skipped===0);
const equivalent=witness(src.replace("16*prior.context+r.next","(prior.context<<4)|r.next"));
assert.deepEqual(equivalent,clean);
const list=edits.map(([label,from,to])=>{
  assert.equal(src.split(from).length,2,label);
  let code=src.replace(from,to);
  if(label==="premature-cycle")code=code.replace("const k=seen.get(j);","const k=seen.get(j&15);");
  const result=witness(code);
  return {label,...result};
});
console.log(JSON.stringify({clean,equivalent,list},null,2));
assert(list.every(x=>x.fields?.length),list.filter(x=>!x.fields).map(x=>x.label).join(","));
