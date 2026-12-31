"use strict";
const assert=require("node:assert/strict");
const {compile}=require("../../dispatch/web/compiler.js");
const signed=x=>x<8?x:x-16;
function transition(stage,u){
  const {mask,gate,operand,subtract}=stage;
  const lhs=u^mask;
  const raw=lhs+(subtract?-operand:operand);
  const math=signed(lhs)+(subtract?-signed(operand):signed(operand));
  const out=(raw+16)%16;
  const carry=subtract?raw>=0:raw>=16;
  const flags=Number(out===0)+2*Number(carry)+4*Number(out>=8)+8*Number(math< -8||math>7);
  return {out,event:gate?carry:out===0,flags};
}
function table(stage,seed){
  const digits=[seed],flags=[null],prefix=[0n];
  for(let i=0;i<16;i++){
    const next=transition(stage,digits[i]);
    digits.push(next.out);flags.push(next.flags);
    prefix.push(prefix[i]+BigInt(next.event));
  }
  assert.equal(digits[16],seed);
  assert.equal(new Set(digits.slice(0,16)).size,16);
  assert.equal(prefix[16],BigInt(stage.gate?stage.operand:1));
  assert.equal(prefix[16]%2n,1n);
  const f=Array.from({length:16},(_,u)=>transition(stage,u).out);
  let bit=0,ring=0;
  for(let x=0;x<16;x++)for(let y=0;y<16;y++){
    if((f[0]^f[x]^f[y]^f[x^y])!==0)bit++;
    if((f[0]-f[x]-f[y]+f[(x+y)%16])%16!==0)ring++;
  }
  assert(bit&&ring);
  return {digits,prefix,flags,bit,ring};
}
function oracle(board,s){
  const {devices,wires,stages}=board;
  const tables=stages.map(stage=>table(stage,s.ram[stage.digit]));
  const dense=compile(devices,wires,"dense");
  const scalar=(state,t)=>dense.run([state],t);
  function schedule(n){
    let clocks=0n,v=n;
    const visits=[];
    for(let i=0;i<stages.length;i++){
      visits.push(v);
      clocks+=v*(i?7n:6n);
      const {prefix}=tables[i];
      v=v/16n*prefix[16]+prefix[Number(v%16n)];
    }
    return {clocks,visits};
  }
  function at(n){
    const {clocks,visits}=schedule(n),state=structuredClone(s);
    const before=n?schedule(n-1n).visits:visits;
    for(let i=0;i<stages.length;i++){
      const {digits,flags}=tables[i],v=visits[i],digit=digits[Number(v%16n)];
      state.ram[stages[i].digit]=digit;
      if(v!==before[i]){
        state.regs=s.regs-s.regs%16+digit;
        state.flags=flags[Number((v-1n)%16n)+1];
      }
    }
    assert(clocks<=2n**48n);
    return {states:[state],elapsed:Number(clocks),hits:[0n],counts:visits.map(Number),rounds:Number(n),partial:0};
  }
  function clock(t){
    let lo=0n,hi=BigInt(t)/6n+1n;
    while(hi-lo>1n){
      const mid=(lo+hi)/2n;
      if(schedule(mid).clocks<=BigInt(t))lo=mid;else hi=mid;
    }
    const entry=at(lo),partial=t-entry.elapsed;
    assert(partial>=0&&partial<111);
    if(!partial)return entry;
    const suffix=scalar(entry.states[0],partial);
    return {states:suffix.states,elapsed:entry.elapsed+suffix.elapsed,hits:suffix.hits,
      counts:suffix.counts.map((v,i)=>v+entry.counts[i]),rounds:Number(lo),partial};
  }
  return {at,clock,scalar,schedule,tables};
}
module.exports={oracle};
