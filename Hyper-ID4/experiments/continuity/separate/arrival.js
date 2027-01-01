"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {compile}=require("../web/continuity.js");
const direct=require("../../dispatch/web/compiler.js");

function arrival(bytes,limit){
  const rom=Array.from(bytes),d=[{rom,watches:[],publish:0n}];
  const plan=compile(d,[],"auto",{native:false});
  const reset=[{pc:0,regs:0,flags:0,ram:Array(16).fill(0)}];
  const terminal=s=>rom[s[0].pc]===0xf0;
  let queries=0;
  function at(t){
    queries++;
    const q=plan.runBig(reset,t);
    assert.equal(q.complete,true);
    assert.equal(q.status,"deadline");
    assert.equal(q.elapsed,t);
    assert.equal(q.work.steps+q.work.folded,t);
    return q.states;
  }
  let lo=-1n,hi=0n,states=at(hi);
  while(!terminal(states)){
    if(hi===limit)return null;
    lo=hi;
    hi=hi===0n?1n:hi*2n;
    if(hi>limit)hi=limit;
    states=at(hi);
  }
  while(hi-lo>1n){
    const mid=(hi+lo)>>1n,q=at(mid);
    if(terminal(q)){hi=mid;states=q}
    else lo=mid;
  }
  const dense=direct.compile(d,[],"dense");
  if(lo>=0n){
    const prev=at(lo);
    assert(!terminal(prev));
    assert.deepEqual(dense.run(prev,1).states,states);
  }
  assert.deepEqual(dense.run(states,1).states,states);
  return {clock:String(hi),queries,state:states[0]};
}

assert.equal(arrival([0xf0],0n).clock,"0");
assert.equal(arrival([0,0,0xf0],1n),null);
assert.equal(arrival([0,0,0xf0],2n).clock,"2");
assert.equal(arrival([0xf2,0xf0,0xff],9n).clock,"2");
assert.equal(arrival([0,0xff,0xf0],8193n),null);
const rom=fs.readFileSync(__dirname+"/../../../build/continuity/separate/nested.rom");
const result=arrival(rom,(1n<<64n)-1n);
const {reference,native}=require("./measurements.json");
assert.equal(result.clock,String(reference.cycles));
for(const row of native){
  assert.deepEqual(result.state,{pc:row.pc,regs:row.registers,flags:row.flags,ram:[...row.ram].reverse().map(x=>parseInt(x,16))});
}
console.log(JSON.stringify(result,null,2));
