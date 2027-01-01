"use strict";
const {compile}=require("../web/steward.js");
const bytes=require("node:fs").readFileSync(0);
const count=256*16*256;
if(bytes.length!==24*count)throw Error("wrong oracle length");
function digit(i,j){
  return (bytes[i+4+(j>>1)]>>((j&1)*4))&15;
}
function equal(s,i){
  if(s.pc!==bytes[i]||s.flags!==bytes[i+1]||s.regs!==bytes.readUInt16LE(i+2))return false;
  for(let j=0;j<16;j++)if(s.ram[j]!==digit(i,j))return false;
  return true;
}
let pos=0,damaged=0;
for(let op=0;op<256;op++){
  const d={rom:Array(256).fill(op),watches:[{op:[255,op^1],pc:[255,0]}],publish:1n};
  const plan=compile([d],[],"scalar");
  for(let flags=0;flags<16;flags++)for(let pc=0;pc<256;pc++){
    const regs=bytes.readUInt16LE(pos+2),ram=[];
    for(let j=0;j<16;j++)ram.push(digit(pos,j));
    const s={pc,flags,regs,ram};
    const x=op&15,dest=x>>2,src=x&3,a=pc>>4,b=pc&15;
    if(!equal(s,pos))throw Error("incorrect fixture order");
    if((op>>4)===11||(op>>4)===12){
      if((regs&15)!==a||ram[x]!==b)throw Error("incorrect memory operands");
    }else if(((regs>>(4*dest))&15)!==a||((regs>>(4*src))&15)!==(dest===src?a:b)){
      throw Error("incorrect register operands");
    }
    const r=plan.run([s],1),out=r.states[0];
    if(!equal(s,pos)||!equal(out,pos+12)||r.elapsed!==1||r.hits[0]!==0n||r.counts.length||
       r.work.steps!==1||r.work.rounds!==Number(out.pc===pc)||r.work.partial!==Number(out.pc!==pc)||
       r.work.admission!=="dense")throw Error(JSON.stringify({op,flags,pc,s,out}));
    if(!flags&&!pc){
      for(let k=0;k<96;k++){
        if(k>=12&&k<16)continue;
        const i=pos+12+(k>>3),bit=1<<(k&7);
        bytes[i]^=bit;
        if(equal(out,pos+12))throw Error("missed bit");
        bytes[i]^=bit;
        damaged++;
      }
    }
    pos+=24;
  }
}
console.log(count,"scalar instruction transitions and",damaged,"single-bit rejections passed");
