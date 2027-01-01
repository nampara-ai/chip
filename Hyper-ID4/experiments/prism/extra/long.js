"use strict";
const assert=require("node:assert/strict");
const {compile,Refusal}=require("../web/prism.js");
const {same}=require("../../weighted/tests/deep.js");
const dispatch=require("../../dispatch/web/compiler.js");
const width=15;
function board(){
  const ops=[176,172,177,92,192];
  for(let i=2;i<width;i++)ops.push(176+i,191+i);
  ops.push(163,192+width-1,144,172);
  const size=Math.ceil(ops.length/6)*8;
  const rom=Array.from({length:size},(_,i)=>{
    const row=i>>3,j=i%8;
    if(j<6)return ops[6*row+j]??0;
    if(j===6)return i===size-2?0:242;
    return row?248:249;
  });
  return [{rom,watches:[],publish:0n}];
}
const devices=board(),ticks=devices[0].rom.length;
const p=compile(devices,[],"prism"),dense=dispatch.compile(devices,[],"dense");
const s=[{pc:0,regs:0,flags:0,ram:Array.from({length:16},(_,i)=>i===0?1:i===15?9:0)}];
const literal=compile(devices,[],"prism",{symmetry:false});
const current=s[0].ram.slice(0,width);
let period=0;
do{
  const head=current.shift();
  current.push(head^current[0]);
  period++;
  assert(period<=2**width);
}while(!current.every((v,i)=>v===s[0].ram[i]));
assert(period>4096);
const span=BigInt(period*ticks);
const a=dense.run(s,ticks);
const b=dense.run(s,ticks+Number(span));
assert.deepEqual(a.states,b.states);
assert.equal(b.work.steps,ticks+Number(span));
assert.throws(()=>literal.measureBig(s,BigInt(period)),e=>e instanceof Refusal&&/orbit budget/.test(e.message));
let checks=0;
for(const x of [1n,span,span*(1n<<600n),10n**200n]){
  for(const delta of [-1n,0n,1n,BigInt(ticks-1)]){
    const t=x+delta,base=BigInt(ticks);
    const cut=Number(t<base?t:base+(t-base)%span);
    const exact=p.runBig(s,t),ref=dense.run(s,cut);
    assert.equal(ref.work.steps,cut);
    same(exact,{...ref,elapsed:t});
    assert.equal(exact.work.rank,4*width);
    assert.equal(exact.work.rows,4);
    checks++;
  }
}
console.log(JSON.stringify({period,ticks,rank:p.certificate(s).rank,profiles:p.info().profiles,
  rows:p.info().retained,checks,withoutSymmetry:"component orbit budget"}));
