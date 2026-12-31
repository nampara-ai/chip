"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const {createRequire}=require("node:module");
const {run,bitTest,eviction,rotate}=require("./directed.js");
const file=require.resolve("../web/confluence.js");
const src=fs.readFileSync(file,"utf8");
function variant(from,to){
  assert.equal(src.split(from).length,2);
  const module={exports:{}};
  new Function("module","require",src.replace(from,to))(module,createRequire(file));
  return module.exports;
}
const result=run(require(file));
const equiv=variant("s.pc|(s.flags<<8)","s.pc+(s.flags<<8)");
assert.deepEqual(run(equiv),result);
const sourceMasks={states:[],restored:[]};
for(let j=0;j<92;j++){
  const x=j<8?"pc":j<24?"regs":j<28?"flags":"ram["+Math.floor((j-28)/4)+"]";
  const bit=j<8?j:j<24?j-8:j%4;
  const header="function signature(s){";
  const mutant=variant(header,header+"s={...s,ram:s.ram.slice()};s."+x+"&=~"+(1<<bit)+";");
  const rotated=j<8?rotate(mutant):"pass";
  const outcome=rotated==="pass"?bitTest(mutant,j):rotated;
  assert(["states","restored"].includes(outcome),"missed mask "+j);
  sourceMasks[outcome].push(j);
}
const cache=[];
for(const [before,after,expected] of [
  ["path.link?0:1","1","pin"],
  ["path.link?0:1","0","lru"],
  ["peer?.tail","peer","open"]
]){
  const failure=eviction(variant(before,after));
  assert.equal(failure,expected);
  cache.push(failure);
}
console.log(JSON.stringify({...result,sourceMasks,cache},(_,x)=>typeof x==="bigint"?String(x):x,2));
