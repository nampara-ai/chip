"use strict";
const {compile}=require("../web/compiler.js");
const {createHash}=require("node:crypto");

function requireTrue(v, key) {
  if(!v) throw Error(key);
}

function sample(op) {
  const x=op&15, pc=(op*73+23)&255;
  const rom=new Array(256).fill(op^128);
  rom[pc]=op;
  const fall=(pc+1)&255;
  const jump=(pc+(x<8?x:x-16))&255;
  const checks=[
    {},{pc:[255,fall]},{pc:[255,jump]},
    {regs:[15,x]},{regs:[15,x^15]},
    {regs:[3,1],ram:[[x,3,2]]},
    {regs:[1,1],ram:[[x,2,2]]},
    {flags:[5,x]}, {pc:[255,(pc+25)&255]},
    {ram:[[x,2,2],[x,1,1]]}
  ];
  const watches=checks.map(w=>({...w,op:[255,op]}));
  const d={rom,watches,publish:1023n};
  const plan=compile([d],[],"dense");
  const live=plan.info().live[0];
  const impossible=256n | (op>>4===9?16n:0n) | (op>>4===12?32n:0n);
  requireTrue(!(live&impossible),"impossible candidate survived");
  rom[pc]=op^1;
  d.publish=0n;
  watches[0].op[1]=op^1;
  watches[9].ram[0][2]=0;
  const result=Buffer.alloc(22*4096);
  let pos=0;
  for(let flags=0;flags<16;flags++)for(let pair=0;pair<256;pair++){
    const regs=[5,10,3,12];
    regs[x>>2]=pair&15;
    regs[x&3]=pair>>4;
    const ram=Array.from({length:16},(_,j)=>(j*7+pair+flags+op)&15);
    const state={pc,flags,regs:regs[0]+16*regs[1]+256*regs[2]+4096*regs[3],ram};
    const q=plan.run([state],1);
    requireTrue(q.elapsed===1 && q.work.steps===1 && q.work.folded===0,"clock mismatch");
    const s=q.states[0];
    result.writeUInt8(s.pc,pos++);
    result.writeUInt16LE(s.regs,pos);
    pos+=2;
    result.writeUInt8(s.flags,pos++);
    result.set(s.ram,pos);
    pos+=16;
    result.writeUInt16LE(Number(q.hits[0]),pos);
    pos+=2;
  }
  return createHash("sha256").update(result).digest("hex");
}

function stale() {
  const rom=[240], w={op:[255,240]};
  const d={rom,watches:[w],publish:1n};
  const wire={source:0,target:0,trigger:1n,field:"ram",index:2,digit:0,scale:2,bias:1,mode:"set"};
  const p=compile([d],[wire],"sparse");
  const state={pc:0,flags:0,regs:0,ram:new Array(16).fill(0)};
  state.ram[2]=4;
  wire.bias=5;
  const b=compile([d],[wire],"dense");
  wire.trigger=0n;
  d.publish=0n;
  rom[0]=0;
  w.op[1]=0;
  const q=compile([d],[],"sparse");
  const a=p.run([state],10), changed=b.run([state],10), idle=q.run([state],10);
  requireTrue(a.elapsed===1 && a.hits[0]===1n && a.counts[0]===1 && a.states[0].ram[0]===9,"stale wire");
  requireTrue(changed.states[0].ram[0]===13 && changed.hits[0]===1n,"replaced wire");
  requireTrue(idle.elapsed===10 && idle.hits[0]===0n && idle.states[0].pc===10,"replaced code");
  requireTrue(state.ram[0]===0 && state.pc===0,"input changed");
}

stale();
for(let i=0;i<256;i++)console.log(sample(i));
