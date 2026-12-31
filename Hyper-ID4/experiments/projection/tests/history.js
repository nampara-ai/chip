"use strict";
const assert=require("node:assert/strict");
const {compile}=require("../web/projection.js");
const tile=[0xb2,0xc3,0xb1,0xc2,0xb0,0xc1,0x11,0xc0,0,0,0,0,0,0,0,0];
const rom=Array.from({length:256},(_,i)=>tile[i%tile.length]);
const watch={op:[255,0xb2],ram:[[3,15,0]]};
const noop={source:0,target:0,trigger:1n,field:"reg",index:0,scale:0,bias:0,digit:4,mode:"add"};
const make=(mask,wires)=>compile([{rom,watches:[watch],publish:mask}],wires,"project");
const dense=compile([{rom,watches:[watch],publish:0n}],[noop],"dense");
const hidden=make(0n,[]),counter=make(0n,[noop]),visible=make(1n,[noop]);
const flags=v=>(v===0?3:0)+(v===8?8:0)+(v>=8?4:0);
function expected(i,t,observed){
  const ram=Array(16).fill(0),digit=i&15;
  for(let j=0;j<4;j++)ram[j]=t>=j?(digit+t-j)%16:(i>>>(4*(j-t)))&15;
  const f=t?flags(ram[0]):i&15;
  const r0=observed?ram[2]:ram[0];
  const last=observed?((f&10)+Number(!r0)+4*Number(r0>=8)):f;
  return {pc:((t%16)*16+Number(observed))%256,flags:last,ram,regs:16+r0};
}
function verify(out,states,elapsed,hits,counts){
  assert.deepEqual(out.states,states);
  assert.deepEqual(out.hits,hits);
  assert.equal(out.elapsed,elapsed);
  assert.deepEqual(out.counts,counts);
  assert.equal(out.work.steps+out.work.compiled+out.work.folded,elapsed);
}
let stops=0,folds=0;
for(let i=0;i<65536;i++){
  const initial=expected(i,0,false);
  initial.regs=16+(15-(i&15));
  if(i%257===0){
    const beats=31+i%17;
    const check=dense.run([initial],16*beats);
    assert.deepEqual(check.states,[expected(i,beats,false)]);
    let tally=0;
    for(let j=0;j<beats;j++)tally+=Number(!expected(i,j,false).ram[3]);
    assert.deepEqual(check.counts,[tally]);
  }
  const n=2**44-(i%251);
  const last=[expected(i,n,false)];
  const u=hidden.run([initial],16*n);
  verify(u,last,16*n,[0n],[]);
  const offset=(16-(i&15))%16;
  let hits=Math.floor((n-4-offset)/16)+1;
  let first=3+offset;
  for(let j=1;j<4;j++)if(((i>>>(4*j))&15)===0){hits++;first=3-j}
  const v=counter.run([initial],16*n);
  verify(v,last,16*n,[0n],[hits]);
  folds+=Number(v.work.folded&&u.work.folded?1:0);
  const w=visible.run([initial],16*n);
  verify(w,[expected(i,first,true)],16*first+1,[1n],[1]);
  stops++;
}
assert.equal(folds,65536);
assert.equal(hidden.info().projection.history,3);
const bits=[hidden,counter,visible].map(p=>p.info().projection.liveBits);
assert.deepEqual(bits,[4,16,16]);
console.log(JSON.stringify({initialVectors:stops,comparisons:3*stops,folds,bits}));
