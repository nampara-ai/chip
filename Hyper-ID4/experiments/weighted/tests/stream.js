"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {chain}=require("./deep.js");
function draw(seed){
  assert.match(seed,/^[a-f0-9]{64}$/);
  return Array.from({length:8},(_,i)=>{
    const r=createHash("sha256").update(seed+"/"+i).digest();
    const order=Array.from({length:16},(_,k)=>k);
    for(let j=15;j>0;j--){
      const k=r[j]%(j+1);
      [order[j],order[k]]=[order[k],order[j]];
    }
    return {spec:chain(16,!!(i&1),r[0],order),value:r.readBigUInt64BE(16)};
  });
}
module.exports={draw};
