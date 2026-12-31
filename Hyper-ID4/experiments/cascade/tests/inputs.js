"use strict";
const assert=require("node:assert/strict");
const {compile}=require("../web/cascade.js");
const first=require("../web/first.js");
const {same}=require("../../weighted/tests/deep.js");
const direct=require("../../dispatch/web/compiler.js");
const s={pc:0,regs:16,flags:0,ram:Array(16).fill(0)};
const witness={rom:[176,17,192,253],watches:[Object.defineProperty({},"op",{value:[255,192]})],publish:1n};
assert.equal(first.compile([witness],[]).run([s],30).elapsed,1);
assert.equal(compile([witness],[]).run([s],30).elapsed,3);
let cases=0;
for(const inherited of [false,true]){
  const record=obj=>inherited?Object.create(obj):Object.defineProperties({},Object.fromEntries(
    Object.entries(obj).map(([k,value])=>[k,{value,enumerable:false}])));
  for(const watch of [{op:[255,192]},{pc:[255,3]},{regs:[15,1]},{flags:[1,1]},{ram:[[0,15,1]]}]){
    const u={rom:[176,17,192,253],watches:[watch],publish:1n};
    const link={source:0,target:0,trigger:1n,field:"reg",index:0,digit:0,scale:1,bias:1,mode:"add"};
    const baseline=direct.compile([u],[link],"dense");
    const plan=compile([record({...u,watches:[record(watch)]})],[record(link)]);
    u.rom.fill(0);
    Object.values(watch)[0].fill(0);
    for(const t of [0,1,2,3,4,5,64,4096]){
      const result=plan.run([record(s)],t);
      same(result,baseline.run([s],t));
      assert.equal(result.work.mode,"cascade");
      cases++;
    }
  }
}
let reads=0;
const dynamic={get op(){reads++;return [255,192]}};
const snapshot=compile([{...witness,watches:[dynamic]}],[]);
assert.equal(snapshot.run([s],30).elapsed,3);
assert.equal(reads,1);
for(const bad of [{op:[1]},{ram:new Array(1)},{junk:[0,0]}]){
  assert.throws(()=>compile([{...witness,watches:[bad]}],[]));
}
console.log({cases,reads});
