"use strict";
const assert=require("node:assert/strict");
const {graph,periodic}=require("../web/clock.js");
let schedules=0,accepted=0,budgets=0,wide=0;
for(let k=1;k<=7;k++)for(let id=0;id<4**k;id++){
  const costs=Array.from({length:k},(_,i)=>1+((id>>(2*i))&3)),sum=costs.reduce((a,b)=>a+b);
  const c=periodic(costs),p=Number(c.law.p),d=Number(c.law.d);
  let possible=true;
  for(let q=0;q<k;q++){
    let n=0,next=costs[q],choices=Array.from({length:d},(_,i)=>i);
    for(let t=0;t<sum;t++){
      if(t===next){n++;next+=costs[(q+n)%k]}
      choices=choices.filter(h=>Math.floor((d*t+h)/p)===n);
      const r=c.decode(q,t);
      assert.equal(r.n,BigInt(n));
      assert.equal(c.elapsed(q,r.n+1n),BigInt(next));
      budgets++;
    }
    if(!choices.length)possible=false;
  }
  assert.equal(c.law.direct,possible);
  schedules++;accepted+=Number(possible);
  const n=(1n<<511n)+BigInt(id),t=c.elapsed(0,n);
  assert.equal(c.decode(0,t-1n).n,n-1n);
  assert.equal(c.decode(0,t).n,n);wide+=2;
}
assert.deepEqual([schedules,accepted,budgets],[21844,328,2451530]);
const cases=[[0,1,3],[0,2,3],[1,0,2],[2,0,2]];
assert.deepEqual(graph(3,cases,5,2).phase,[0n,1n,1n]);
assert.equal(graph(3,[...cases,[1,0,3]],5,2),null);
assert.throws(()=>periodic([1,0]));
assert.throws(()=>periodic([2**53]));
console.log(JSON.stringify({schedules,accepted,budgets,wide}));
