"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const {prepare}=require("../../confluence/web/stages.js");
const {trace}=require("../web/return.js");

function image(op,u){
  const entry=u%2?0:255;
  const k=op>>4,d=(op>>2)&3,s=op&3;
  const rom=Array(256).fill(0);
  let pc=entry;
  function put(byte){
    rom[pc]=byte;
    pc=(pc+1)&255;
  }
  if(k>=13){
    const offset=((op&15)^8)-8;
    put(op);
    put(0xff);
    if(offset)rom[(entry+offset)&255]=0xf0|(offset===-8?7:(-offset)&15);
  }else{
    const write=d&&(k>=1&&k<=8||k===10);
    if(write&&s&&s!==d)put(0xa0|(d<<2));
    put(op);
    if(write){
      put(0xa0|d);
      put(0xc0);
      put(0x90|((u+5*(d-1))&15));
      put(0xa0|(d<<2));
    }
    put(0xf0|((entry-pc)&15));
  }
  const watches=[{op:[255,op]},{pc:[255,(entry+1)&255],flags:[3,u&3]}];
  const wires=[0,1].map(index=>({source:0,target:0,mode:"set",field:"pc",index,
    scale:1,bias:0,digit:(op+index+1)&15,trigger:1n}));
  wires.push({source:0,target:0,mode:"add",field:"flags",index:0,scale:0,bias:0,digit:0,trigger:2n});
  return {entry,rom,board:prepare([{rom,watches,publish:0n}],wires)};
}

function evaluate(op,u){
  const {entry,rom,board}=image(op,u);
  assert.equal(board.mask,255);
  const upper=(u<<4)|(((u+5)&15)<<8)|(((u+10)&15)<<12);
  const {d,next,rewards,hit}=trace(board,entry,upper);
  assert.equal(next.length,72);
  assert.equal(rewards.length,5);
  const packet=Buffer.alloc(256+256*16);
  packet.set(rom);
  const ram=0xfedcba9876543210n^(0x1111111111111111n*BigInt(u));
  for(let t=0;t<256;t++){
    const x=ram|(BigInt(t)<<64n);
    const at=256+16*t;
    for(let i=0;i<9;i++){
      let v=0;
      for(let j=7;j>=0;j--){
        const bit=d.evaluate(next[i*8+j],x);
        assert(bit===0||bit===1);
        v=2*v+bit;
      }
      packet[at+i]=v;
    }
    [hit,...rewards].forEach((r,i)=>{
      const value=d.evaluate(r,x);
      assert(Number.isInteger(value)&&value>=0&&value<=255);
      packet.writeUInt8(value,at+9+i);
    });
    packet.writeUInt8(entry,at+15);
  }
  fs.writeFileSync(1,packet);
}

for(let op=0;op<256;op++)for(let u=0;u<16;u++)evaluate(op,u);
