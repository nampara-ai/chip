"use strict";
const assert=require("node:assert/strict");
const {create}=require("../web/history.js");
const init={n:0n,r:1n};
const log=create(init,(s,d,t)=>({n:s.n+s.r*d+t*d+d*(d-1n)/2n,r:s.r}),
  (s,e)=>{s.r=e.r;return s});
init.r=42n;
let r=1n,n=0n;
const values=[];
for(let i=0;i<8192;i++){
  const t=BigInt(i);
  if(i%5===0)log.checkpoint(t);
  for(let j=0;j<i%3;j++){
    r=(t+BigInt(j))%7n;
    const e={r};
    log.edit(t,e).r=0n;e.r=13n;
  }
  values.push({n,r});
  n+=t+r;
}
let checks=0;
for(let i=8191;i>=0;i--){
  const t=BigInt(i),fork=log.fork(t);
  assert.deepEqual(log.at(t),values[i]);
  assert.deepEqual(fork.at(t),values[i]);
  fork.edit(t,{r:90n});
  assert.equal(fork.at(t+1n).n,values[i].n+t+90n);
  assert.deepEqual(log.at(t),values[i]);
  checks++;
}
const rows=log.entries(),again=log.fork(0n);
for(const {t,edit} of rows)again.edit(t,edit);
assert.deepEqual(again.at(1n<<300n),log.at(1n<<300n));
assert.throws(()=>log.edit(1n,{}),RangeError);
for(const t of [-1n,1.2,NaN,2**53])assert.throws(()=>log.at(t),RangeError);
console.log(JSON.stringify({checks,edits:rows.length,levels:log.info().levels}));
