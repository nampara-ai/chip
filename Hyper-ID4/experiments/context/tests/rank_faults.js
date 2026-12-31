"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const dense=require("../../dispatch/web/compiler.js");
const context=require("../web/context.js");
const src=fs.readFileSync(require.resolve("../web/rank.js"),"utf8");
const edits=[
  ["row-price","clocks:BigInt(r.cost)","clocks:BigInt(r.cost)+1n"],
  ["lap-cost","elapsed+=a.clocks*n","elapsed+=a.clocks"],
  ["lap-phase","Number(n&255n)*a.delta","a.delta"],
  ["lap-counts","counts[j]+=a.counts[j]*n","counts[j]+=a.counts[j]"],
  ["keep-flags","(state.flags&a.keep)|a.flags","a.flags"],
  ["last-register","reg:b.reg,delta:","reg:a.reg,delta:"],
  ["ordered-patches","(a.flags&b.keep)|b.flags","(b.flags&a.keep)|a.flags"],
  ["terminal-basin","p=levels[top].marker[initial.values[top]]","p=levels[top].marker[0]"],
  ["lower-markers","marks=levels.map(l=>l.marker[0])","marks=levels.map(l=>0)"],
  ["lower-restart","lower=walk(r.out,i)","lower=walk(r.out.map(x=>0),i)"],
  ["completed-edge","state.ram[d]=e.next;","state.ram[d]=x;"],
  ["tail-patch","Object.assign(state,q.states[0]);","state.pc=q.states[0].pc;"],
  ["tail-counts","counts[j]+=BigInt(q.counts[j])","counts[j]+=0n"],
  ["tail-cost","else partial=steps","else partial=0n"],
  ["public-mask","hits=q.hits;","hits=q.hits.map(x=>x?1n:0n);"]
];
function board(depth,op,publish){
  const entry=251,tile=[],watches=[],wires=[];
  for(let i=0;i<depth;i++){
    const last=i===depth-1;
    tile.push(176+i,last?op:17,192+i,...(last?[0,0,0,0,0]:[213,i?248:252,0,0,0]));
    watches.push({op:[255,192+i]});
    wires.push({source:0,target:0,mode:"xor",field:"reg",index:0,digit:0,
      scale:last?1:0,bias:0,trigger:1n<<BigInt(i)});
  }
  const rom=Array.from({length:256},(_,i)=>tile[(i-entry+256)%tile.length]);
  const devices=[{rom,watches,publish}];
  const s={regs:0x521a,flags:15,pc:entry,ram:Array.from({length:16},(_,i)=>15-i)};
  const cert=context.compile(devices,wires,"rank").certificate([s]);
  const scalar=dense.compile(devices,wires,"dense");
  const through=(state,n)=>scalar.run([state],n);
  const clocks=[],returns=[],counts=wires.map(()=>0);
  let state=s,partial=0,rounds=0;
  for(let elapsed=1;elapsed<=640;elapsed++){
    const q=through(state,1);
    state=q.states[0];
    partial++;
    if((state.pc-entry)%tile.length===0){partial=0;rounds++}
    for(let j=0;j<counts.length;j++)counts[j]+=q.counts[j];
    const expected={...state,counts:counts.slice(),hits:q.hits,elapsed,rounds,partial};
    clocks.push([false,elapsed,expected]);
    if(!partial||q.hits[0])returns.push([true,rounds+Number(!!partial),expected]);
    if(q.hits[0])break;
  }
  return {s,through,cert,width:wires.length,cases:returns.concat(clocks)};
}
const batch=[[2,128,0n],[1,96,0n],[2,0,0n],[2,128,2n]].map(x=>board(...x));
function differences(expected,q){
  const actual={...q.states[0],hits:q.hits,elapsed:q.elapsed,counts:q.counts,rounds:q.work.rounds,partial:q.work.partial};
  const errors={};
  for(const [field,want] of Object.entries(expected)){
    const got=actual[field];
    if(Array.isArray(want)){
      assert.equal(got.length,want.length);
      want.forEach((v,j)=>{
        if(v!==got[j])errors[field+"["+j+"]"]={expected:v,actual:got[j]};
      });
    }else if(got!==want)errors[field]={expected:want,actual:got};
  }
  return errors;
}
function test(code){
  const mod={exports:{}};
  new Function("module",code)(mod);
  let answers=0;
  for(const [id,{s,through,cert,width,cases}] of batch.entries()){
    const model=mod.exports.prepare(structuredClone(cert),width);
    assert(model);
    for(const [round,budget,want] of cases){
      const q=model.query(s,BigInt(budget),round,Number,through);
      answers++;
      const diff=differences(want,q);
      if(Object.keys(diff).length)return {id,kind:round?"measure":"run",budget,diff};
    }
  }
  return {answers};
}
function edit(before,after){
  assert.equal(src.split(before).length,2,before);
  return src.replace(before,after);
}
const clean=test(src);
assert(clean.answers>0);
const equivalent=test(edit("Number(n&255n)","Number(n%256n)"));
assert.deepEqual(equivalent,clean);
const list=edits.map(([label,a,b])=>({label,...test(edit(a,b))}));
assert(list.every(x=>x.diff),list.filter(x=>!x.diff).map(x=>x.label).join(","));
console.log(JSON.stringify({clean,equivalent,list},(k,v)=>typeof v==="bigint"?String(v):v,2));
