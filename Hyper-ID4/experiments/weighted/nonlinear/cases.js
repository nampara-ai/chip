"use strict";
const assert=require("node:assert/strict");
const cases=[
  {offset:253,mask:2,add:3,second:7,gates:[0]},
  {offset:115,mask:12,add:5,second:11,gates:[2]},
  {offset:191,mask:6,add:3,second:5,gates:[0,4]},
  {offset:38,mask:14,add:3,second:7,gates:[1,5,9,13]},
  {offset:237,mask:4,add:3,second:5,gates:Array.from({length:15},(_,i)=>i)},
  {offset:171,mask:10,add:7,second:13,gates:[]}
];
function build(spec,index){
  let seed=(index+1)*53;
  function draw(n){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return Math.floor(seed*n/4294967296);
  }
  const order=Array.from({length:16},(_,i)=>i);
  for(let i=15;i>0;i--){
    const k=draw(i+1);
    [order[i],order[k]]=[order[k],order[i]];
  }
  const {offset,mask,add,second,gates}=spec;
  const rom=Array(256).fill(0),watches=[],wires=[];
  const stages=order.map((digit,i)=>{
    const gate=gates.includes(i);
    const subtract=!gate&&!!draw(2);
    const source=gate?1:1+draw(2);
    const operand=source===1?add:second;
    const branch=i===15?0:gate?0xe3:0xd3;
    const op=(subtract?0x20:0x10)+source;
    const row=[0xb0+digit,0x53,op,0xc0+digit,branch,i===0?0xfb:0xf8,0,0];
    for(let pos=0;pos<256;pos+=128)for(let k=0;k<8;k++)
      rom[(offset+pos+8*i+k)&255]=row[k];
    watches.push({op:[255,0xc0+digit]});
    wires.push({source:0,target:0,mode:"xor",field:"reg",index:0,digit,
      scale:0,bias:0,trigger:1n<<BigInt(i)});
    return {digit,subtract,operand,gate,mask};
  });
  const start={pc:offset,regs:(mask<<12)|(second<<8)|(add<<4)|draw(16),flags:draw(16),
    ram:order.map(()=>draw(16))};
  const devices=[{rom,publish:0n,watches}];
  assert(rom.every((x,i)=>x===rom[i^128]));
  assert(rom.some((x,i)=>x!==rom[i^64]));
  return {devices,wires,start,stages,spec,order};
}
function force(board,depth){
  const s=structuredClone(board.start);
  for(let i=0;i<Math.min(depth,15);i++){
    const {mask,digit,subtract,operand}=board.stages[i];
    s.ram[digit]=mask^(i+1===depth?0:subtract?operand:16-operand);
  }
  return s;
}
module.exports={cases,build,force};
