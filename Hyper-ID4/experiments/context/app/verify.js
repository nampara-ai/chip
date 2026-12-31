"use strict";
const assert=require("node:assert/strict");
const {create}=require("./control.js");
const {same}=require("../../weighted/tests/deep.js");
let profiles=0,replies=0,scalar=0,changes=0,faults=0;
for(const width of [4,8,16])for(let k=1;k<16;k+=2)for(let v=0;v<16;v++){
  const b=create(width,k,v),t=b.first;
  profiles++;
  const before=b.live.ask(false,t-1n),after=b.live.ask(false,t),muted=b.silent.ask(false,t);
  same(before,b.silent.ask(false,t-1n));
  assert.equal(after.states[0].ram[b.order[0]],(b.r^(v+1)&15)^(k===1?0:8));
  assert.equal(muted.states[0].ram[b.order[0]],b.r^(v+1)&15);
  if(b.live.again!==b.silent.again)changes++;
  const next=b.policy(0);
  assert.equal(next(64).decision,"dense");
  assert.equal(next(2**32).decision,"compiled");
  assert.equal(next(2**31).ready,true);
  for(const side of [b.live,b.silent]){
    assert.equal(side.ask(true,side.again-1n).counts[1],1n);
    assert.equal(side.ask(true,side.again).counts[1],2n);
    for(const n of [0n,1n,t-1n,t,t+1n,512n,side.period-1n,side.period,side.period+1n,1n<<48n,10n**100n]){
      for(const byRound of [true,false]){
        const q=side.ask(byRound,n);
        replies++;
        if(q.elapsed<=1024n){
          const r=side.d.run([b.start],Number(q.elapsed));
          same(q,{...r,elapsed:BigInt(r.elapsed),counts:r.counts.map(BigInt)});
          scalar++;
        }
      }
    }
    const corrupt=side.ask(false,t);
    corrupt.states[0].ram[b.order[0]]^=1;
    assert.throws(()=>side.check(corrupt,false,t),/Endpoint/);
    faults++;
  }
}
console.log(JSON.stringify({profiles,replies,scalar,changes,faults}));
