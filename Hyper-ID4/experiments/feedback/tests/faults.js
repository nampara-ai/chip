"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const {createRequire}=require("node:module");
const {isDeepStrictEqual}=require("node:util");
const {example,reference}=require("./orbits.js");
const file=require.resolve("../web/feedback.js");
const src=fs.readFileSync(file,"utf8");
const edits=[
  ["clock-join","a.clocks+=b.clocks;","a.clocks+=b.clocks+1n;"],
  ["flag-keep","(state.flags&a.keep)|a.flags","a.flags"],
  ["pc-displacement","a.delta=(a.delta+b.delta)&255;","a.delta=0;"],
  ["digit-join","a.out[j]=b.out[j];","a.out[j]=a.out[j]<0?b.out[j]:a.out[j];"],
  ["cycle-ram","state.ram[j]=a.out[j];","state.ram[j]=n>1n?(1^a.out[j]):a.out[j];"],
  ["cycle-counts","counts[j]+=a.counts[j]*n;","counts[j]+=a.counts[j];"],
  ["cycle-cost","elapsed+=n*a.clocks;","elapsed+=a.clocks;"],
  ["return-clipping","(!round||!a.trailing)","true"],
  ["stopping-atom","hits=q.hits;","hits=[0n];"],
  ["stopping-ram","Object.assign(state,q.states[0]);","state.pc=q.states[0].pc;"],
  ["terminal-counts","counts[j]+=BigInt(q.counts[j]);","counts[j]+=0n;"],
  ["carry-restart","...climb(r.out)","...climb(r.out.map(x=>x<0?x:0))"],
  ["set-add","((c[0]^c[1])+c[2])&15","((c[0]+c[2])^c[1])&15"],
  ["xor-write","c[1]^=y;","c[1]^=0;"],
  ["add-write","c[2]+=y;","c[2]+=0;"],
  ["prefix-count","BigInt(w.values[j]);","0n;"],
  ["group-period","clocks+=q*u.weight+","clocks+=0n+"],
  ["group-count","counts[w.index]+=q*w.cycle+","counts[w.index]+=0n+"],
  ["group-upper","state.regs=(s.regs&65520)|terminal.reg","state.regs=terminal.reg"],
  ["group-unpack","(value>>>(4*j))&15","value&15"],
  ["group-tail","q.states=tail.states;","q.states=[s];"],
  ["public-offset","q.hits=tail.hits;","q.hits=[0n];"]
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
    const p=mod.exports.compile(b.devices,b.wires);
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
const equivalent=witness(src.replace("state.ram[j]=a.out[j];","state.ram[j]=n>1n?state.ram[j]:a.out[j];"));
assert.deepEqual(equivalent,clean);
const list=edits.map(([label,from,to])=>{
  assert.equal(src.split(from).length,2,label);
  const result=witness(src.replace(from,to));
  return {label,...result};
});
console.log(JSON.stringify({clean,equivalent,list},null,2));
assert(list.every(x=>x.fields?.length),list.filter(x=>!x.fields).map(x=>x.label).join(","));
