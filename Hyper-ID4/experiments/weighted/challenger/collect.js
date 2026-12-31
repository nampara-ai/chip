"use strict";
const os=require("node:os");
const {features}=require("./features.js");
const direct=require("../../dispatch/web/compiler.js");
const projection=require("../../projection/web/projection.js");
const weighted=require("../web/weighted.js");
const Railway=require("../../dispatch/web/model.js");
const {chain,initial,same}=require("../tests/deep.js");
const now=process.hrtime.bigint;
let seed=57830211;
function draw(n){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return Math.floor(seed*n/4294967296);
}
function permutation(){
  const order=Array.from({length:16},(_,i)=>i);
  for(let i=15;i;i--){const j=draw(i+1);[order[i],order[j]]=[order[j],order[i]]}
  return order;
}
function board(i){
  if(i<24){
    const a=chain(2+i%7,!!(i&1),draw(256),permutation(),i<20?-1:draw(2));
    const w=i%3;
    const wires=w===2?a.wires:w===1?[a.wires[0]]:[];
    if(i%5===1){
      for(let j=0;j<256;j++)if(a.devices[0].rom[j]===0)a.devices[0].rom[j]=175;
    }
    return {devices:a.devices,wires,input:()=>[initial(a,BigInt(draw(2**32)))]};
  }
  if(i>=72){
    const r=Array.from({length:8},(_,k)=>(k+1+draw(3))&7);
    const rail=Railway.board(r,Array.from({length:8},()=>+!!draw(6)),i%4?"quiet":"switches");
    return {...rail,input:()=>Railway.initial().map(s=>{s.ram[0]=draw(6);s.ram[2]=draw(5);return s})};
  }
  const n=i<48?1:2+draw(3),devices=[],wires=[],offset=draw(256),links=i%3;
  for(let j=0;j<n;j++){
    const ord=permutation(),k=ord[0],depth=draw(5);
    const size=16<<draw(2);
    const tile=[176+k,draw(2)?17:33,192+k,draw(2)?210:226,0,160];
    for(let h=depth;h>0;h--)tile.push(176+ord[h-1],192+ord[h]);
    if(i%4===0)tile[3]=0;
    if(i%4===3)tile[5]=80;
    const rom=Array.from({length:256},(_,p)=>tile[(p-offset)&(size-1)]??0);
    const watches=[{op:[255,192+k]},{op:[255,192+k],regs:[15,draw(16)]}];
    devices.push({rom,watches,publish:i%5===0?2n:0n});
    if(links)wires.push({source:j,target:(j+1)%n,mode:i%2?"add":"set",field:"reg",index:0,
      digit:links===1?k:ord[15],scale:1,bias:draw(16),trigger:1n});
  }
  const input=()=>devices.map(()=>({pc:offset,regs:16*(2*draw(8)+1),flags:draw(16),ram:permutation()}));
  return {devices,wires,input};
}
const plans=Array.from({length:80},(_,i)=>board(i)),order=[];
for(let k=0;k<plans.length;k++)for(const t of [64,256,1024,4096,16384,65536,262144])order.push([k,t]);
for(let i=order.length-1;i;i--){let j=draw(i+1);[order[i],order[j]]=[order[j],order[i]]}
const rows=[];
for(const [k,t] of order){
  const {devices:d,wires:w,input}=plans[k],x=features(d,w);
  const states=Array.from({length:3},input),ref=direct.compile(d,w,"dense");
  const expected=states.map(s=>ref.run(s,t));
  const samples=[[],[],[]];
  for(let z=0;z<3;z++)for(let j=0;j<3;j++){
    const m=(k+j+z)%3;
    const compile=[direct,projection,weighted][m].compile;
    const stamps=[now()],out=[];
    const plan=compile(d,w,m===2?"weighted":"auto");
    stamps.push(now());
    for(const s of states){
      out.push(plan.run(s,t));
      stamps.push(now());
    }
    out.forEach((q,i)=>same(q,expected[i]));
    samples[m].push(stamps.slice(1).map((v,h)=>Number(v-stamps[h])));
  }
  rows.push([k,t,x,samples]);
}
console.log(JSON.stringify({host:os.cpus()[0].model,node:process.version,rows}));
