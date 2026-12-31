"use strict";
const assert=require("node:assert/strict");
const context=require("../web/context.js");
const rank=require("../web/rank.js");
const dense=require("../../dispatch/web/compiler.js");

function tile(depth,op,publish=0n){
  const entry=251,row=[],watches=[],wires=[];
  for(let i=0;i<depth;i++){
    row.push(176+i,i===depth-1?op:17,192+i,...(i===depth-1?[0,0,0,0,0]:[213,i?248:252,0,0,0]));
    watches.push({op:[255,192+i]});
    wires.push({source:0,target:0,mode:"xor",field:"reg",index:0,digit:0,scale:i===depth-1?1:0,
      bias:0,trigger:1n<<BigInt(i)});
  }
  const rom=Array.from({length:256},(_,i)=>row[(i-entry+256)%row.length]);
  const devices=[{rom,watches,publish}];
  const s={regs:0x521a,flags:15,pc:entry,ram:Array.from({length:16},(_,i)=>15-i)};
  const engine=context.compile(devices,wires,"rank"),slow=dense.compile(devices,wires,"dense");
  return {s,wires,engine,slow};
}
function output({states,hits,counts,elapsed}){
  return {states,hits,counts,elapsed};
}
let checks=0;
for(const [depth,op,mask] of [[1,96,0n],[2,128,0n],[4,96,0n],[4,96,8n],[4,96,2n]]){
  const {s,engine,slow}=tile(depth,op,mask);
  const info=engine.rankInfo([s]);
  if(!mask)assert(engine.orbit([s]).pcFactor>1n);
  else assert(info.firstPublicRound!==null);
  for(let flags=0;flags<16;flags++){
    const initial=[{...s,flags}];
    for(let i=0;i<=65;i++){
      const q=engine.run(initial,i);
      assert.deepEqual(output(q),output(slow.run(initial,i)));
      assert.equal(q.work.method,"rank");
      checks++;
    }
    const rounds=info.headRounds+info.degree*(1n<<1500n);
    const a=engine.measureBig(initial,rounds),b=engine.measure(initial,Number(info.headRounds+info.degree*256n));
    assert.deepEqual(output(a),output(engine.runBig(initial,info.headClocks+info.rate*(1n<<1500n))));
    assert.deepEqual(a.states,b.states);
    assert.deepEqual(a.hits,b.hits);
    checks+=2;
  }
}
const {s,engine,wires}=tile(4,96);
const cert=engine.certificate([s]);
const gate=cert.stages[0].rows.findIndex(r=>r.more);
const u=(gate+1)&15;
const bad=[
  c=>{c.phase=2},
  c=>{c.stages[0].rows[u].next=u;c.stages[0].rows[u].out[0]=u},
  c=>{c.stages[0].rows[u]=structuredClone(c.stages[0].rows[gate])},
  c=>{c.stages[0].rows[gate]=structuredClone(c.stages[0].rows[u])},
  c=>{c.stages[0].rows[u].keep=15;c.stages[0].rows[u].flags=1},
  c=>{c.stages[1].rows[u].counts[0]+=256},
  c=>{c.stages[1].rows[u].exit++},
  c=>{c.stages[1].pc++},
  c=>{c.stages[1].digits=[0]},
  c=>{c.stages[1].rows[u].out[5]=0},
  c=>{c.stages[1].rows[u].cost=256}
];
for(const mutate of bad){
  const altered=structuredClone(cert);
  mutate(altered);
  assert.equal(rank.prepare(altered,wires.length),null);
}
assert.throws(()=>engine.rankInfo([{...s,regs:0x522a}]),context.Refusal);
console.log({checks,refusals:bad.length+1});
