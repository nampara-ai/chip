"use strict";
const os=require("node:os");
const assert=require("node:assert/strict");
const weighted=require("../web/weighted.js");
const {chain,initial,same}=require("../tests/deep.js");
const direct=require("../../dispatch/web/compiler.js");
const Railway=require("../../dispatch/web/model.js");
let seed=1244671;
function rnd(max){
  seed=(1664525*seed+1013904223)>>>0;
  return Math.floor(seed*max/4294967296);
}
function board(i){
  const devices=[],wires=[],states=[];
  if(i<12){
    const order=Array.from({length:16},(_,j)=>(j*11+5)%16);
    const a=chain([2,3,4,7][i%4],!!(i&2),rnd(256),order,i>=10?i-10:-1);
    return {...a,wires:i%3?a.wires:[],states:[initial(a,BigInt(rnd(2**30)))]};
  }
  if(i>=32){
    const closed=i%3;
    const b=Railway.board(Array.from({length:8},(_,j)=>(j+1)%8),Array.from({length:8},()=>+!!rnd(5)),["quiet","switches","all"][closed]);
    return {...b,states:Railway.initial()};
  }
  const n=[1,2,4,1,3][i%5],size=8<<rnd(3),offset=rnd(256);
  for(let j=0;j<n;j++){
    const k=rnd(16),mode=i%4;
    const tile=[176+k,rnd(2)?17:33,192+k,mode<2?(rnd(2)?210:226):0,0,0,0,0];
    while(tile.length<size)tile.push(rnd(4)?0:160+rnd(16));
    if(i===31)tile[6]=240;
    const rom=Array.from({length:256},(_,p)=>tile[(p-offset)&(size-1)]);
    const watches=[{op:[255,192+k]},{op:[255,192+k],regs:[15,0]}];
    devices.push({rom,watches,publish:mode===1||mode===2?2n:0n});
    if(i%3)wires.push({source:j,target:(j+1)%n,mode:i%2?"add":"set",field:"reg",index:0,
      digit:(k+1)%16,scale:1,bias:rnd(16),trigger:1n});
    states.push({pc:offset,regs:16+rnd(16),flags:rnd(16),ram:Array.from({length:16},()=>rnd(16))});
  }
  return {devices,wires,states};
}
const cases=Array.from({length:36},(_,i)=>board(i)),order=[];
for(let i=0;i<cases.length;i++)for(const limit of [16,96,512,4096,32768,131072])order.push([i,limit]);
for(let i=order.length-1;i>0;i--){const j=rnd(i+1);[order[i],order[j]]=[order[j],order[i]]}
const modes=["dispatch","projection","weighted"],rows=[];
for(const [i,limit] of order){
  const {devices,wires,states}=cases[i];
  const x=weighted.features(devices,wires,states[0].pc,limit);
  const calls=Array.from({length:3},(_,h)=>states.map(s=>({...s,regs:s.regs^(h<<12)})));
  const ref=direct.compile(devices,wires,"dense");
  const answers=calls.map(s=>ref.run(s,limit));
  const times=Array.from({length:3},()=>[]);
  for(let trial=0;trial<3;trial++)for(let j=0;j<3;j++){
    const k=(j+trial+i)%3;
    const p=weighted.compile(devices,wires,modes[k]);
    const qs=calls.map(s=>p.run(s,limit));
    qs.forEach((q,h)=>same(q,answers[h]));
    times[k].push(qs.map(q=>q.work.decision.actual));
  }
  rows.push([i,limit,x,times]);
}
console.log(JSON.stringify({host:os.cpus()[0].model,node:process.version,modes,rows}));
