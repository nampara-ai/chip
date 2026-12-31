"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const {createRequire}=require("node:module");
const {isDeepStrictEqual}=require("node:util");
const {example,reference}=require("../../context/tests/orbits.js");
const file=require.resolve("../web/quotient.js");
const src=fs.readFileSync(file,"utf8");
const {circuit}=require("./maps.js");
const dense=require("../../dispatch/web/compiler.js");
const edits=[
  ["map-seed","map[ram[j]]","map[0]"],
  ["set-order","board.wires.length-1;j>=0;j--","0;j<board.wires.length;j++"],
  ["add-order","zip(zip(base??mem.cells[x],bits,xor),delta,add)","zip(zip(base??mem.cells[x],delta,add),bits,xor)"],
  ["overwrite-index","r.maps.push([j,map])","r.maps.push([digit,map])"],
  ["shadow-count","counts[j]++;","if(!changes.has(w.digit))counts[j]++;"],
  ["erase-mask-input","a=>!((a^v)&m)","a=>true"],
  ["value-route","row.children[ram[row.test]]","row.children.find(Boolean)"],
  ["merge-classes","return equal?only:","return only?only:"],
  ["same-cell","y=mem.cells[x].map(project)","y=mem.cells[x].map(()=>project(0))"],
  ["add-payload","c[2]=zip(c[2],y,add)","c[2]=y"],
  ["pc","pc=(pc+row.delta)&255","pc=pc"],
  ["updates","ram[st.digit]=row.next;","ram[st.digit]=0;"],
  ["reg","regs:image.regs|row.reg","regs:image.regs"],
  ["flags","(flags&row.keep)|row.flags","row.flags"],
  ["block-cost","cost+=BigInt(row.cost)","cost+=BigInt(row.cost)+1n"],
  ["wrong-prefix-cost","clocks:end.clocks+prefix.elapsed+event.cost","clocks:end.clocks+event.cost"],
  ["interval-count","v+prefix.counts[j]+event.counts[j]","v+event.counts[j]"],
  ["cycle-phase","[s.pc,s.regs,s.flags,...s.ram]","[...s.ram]"],
  ["cycle-counts","add(v,end.counts[j],origin?.counts[j])","v"],
  ["tail-count","v+BigInt(r.counts[j])","v"],
  ["publication","hits=r.hits;state=r.states[0];","hits=r.hits.map(v=>v?64n:0n);state=r.states[0];"]
];
const batch=[];
for(const k of [5,15]){
  const {devices,wires,s:state}=circuit(k),p=dense.compile(devices,wires,"dense");
  state.ram.fill(15);
  for(let j=0;j<k;j++){
    const x=structuredClone(state);
    x.ram[0]=16-k+j;
    const cases=[0,12,15,17,20,32,79].map(t=>["run",t,p.run([x],t)]);
    batch.push({b:{devices,wires,state:x},cases});
  }
}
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
    const p=mod.exports.compile(b.devices,b.wires,"quotient");
    for(const [kind,budget,want] of cases){
      const q=p[kind]([b.state],budget);
      const fields=["states","counts","hits","elapsed"].filter(k=>!isDeepStrictEqual(q[k],want[k]));
      answers++;
      if(fields.length)return {id,kind,budget,fields,skipped};
    }
  }
  return {answers,skipped};
}
const clean=witness(src);
assert(clean.answers>0&&clean.skipped===0);
const equivalent=witness(src.replace("pc=(pc+row.delta)&255","pc=(pc+row.delta)%256"));
assert.deepEqual(equivalent,clean);
assert.throws(()=>witness(src.replace("copies*(last-first)","1n*(last-first)")),/incomplete answer/);
const list=edits.map(([label,from,to])=>{
  assert.equal(src.split(from).length,2,label);
  let code=src.replace(from,to);

  let result;
  try{result=witness(code)}catch(e){throw Error(label+" "+e.message)}
  return {label,...result};
});
console.log(JSON.stringify({clean,equivalent,list},null,2));
assert(list.every(x=>x.fields?.length),list.filter(x=>!x.fields).map(x=>x.label).join(","));
