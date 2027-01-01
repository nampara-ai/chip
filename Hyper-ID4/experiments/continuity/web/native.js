"use strict";
const {spawnSync}=require("node:child_process");
const {resolve}=require("node:path");
const {existsSync}=require("node:fs");
const {reject}=require("../../confluence/web/stages.js");
const limit=(1n<<64n)-1n;
function query(board,s,t){
  if(board.wires.length||board.publish)reject("native route requires a quiet device");
  const path=resolve(__dirname,"../../../build/continuity/lift");
  if(!existsSync(path))reject("native backend unavailable, build with make native");
  const ram=s.ram.reduceRight((v,d)=>16n*v+BigInt(d),0n);
  const wide=t>limit;
  const arg=[s.pc,s.regs,s.flags,ram,wide?0n:t,Number(wide)].join(" ")+":"+(wide?t.toString():"");
  const input=Buffer.concat([Buffer.from(board.bytes),Buffer.from(arg)]);
  const result=spawnSync(path,[],{input,timeout:120000});
  if(result.status!==0)reject("native route refused "+(result.status??result.error?.code??"incomplete"));
  const row=result.stdout.toString().trim().split(" ");
  if(row.length!==10||row.some(v=>!/^\d+$/.test(v)))throw Error("malformed native result");
  const [pc,regs,flags,memory,origin,period,ticks,tail,probes,scans]=row.map(BigInt);
  if(pc>255n||regs>65535n||flags>15n||memory>limit||origin>t||tail>ticks||
    (wide?(!period||ticks!==(t-origin)%period):(period||origin||ticks!==t)))throw Error("native interval");
  const after={pc:Number(pc),regs:Number(regs),flags:Number(flags),
    ram:Array.from({length:16},(_,i)=>Number((memory>>BigInt(4*i))&15n))};
  return {states:[after],counts:[],hits:[0n],elapsed:t,
    work:{mode:"native",steps:tail+origin,folded:t-tail-origin,rounds:null,partial:null,
      origin,period,ticks,probes,scans,cuts:0}};
}
module.exports={query};
