"use strict";
const assert=require("node:assert/strict");
const M=require("../web/mosaic.js");
const machine={kind:"machine",width:1,rows:[{delay:3,emit:true,next:0,matrix:[[1,4]]}]};
const nodes=[machine,machine],wires=[];
for(let d=1;d<=9;d++)for(let h=0;h<d;h++)wires.push({from:0,event:"pulse",to:1,every:d,phase:h,action:{op:"add",digit:0,value:1}});
const p=M.compile({nodes,wires}),r=p.relations.rates;
let pairs=0,empty=0,positions=0;
for(const [i,x] of wires.entries())for(const [j,y] of wires.entries()){
  const a=r.rate(i),b=r.rate(j);
  const both=r.meet(a,b),nested=r.refine(a,b.d,b.h);
  let left=0,g=0,h=0;
  for(let k=1;k<=2*x.every*y.every;k++){
    const ix=(k+x.phase)%x.every===0,iy=(k+y.phase)%y.every===0;
    left+=Number(ix);
    if(ix&&iy)assert.equal(r.select(both,BigInt(++g)),BigInt(k));
    if(ix&&(left+y.phase)%y.every===0)assert.equal(r.select(nested,BigInt(++h)),BigInt(k));
    assert.equal(r.rank(both,BigInt(k)),BigInt(g));
    assert.equal(r.rank(nested,BigInt(k)),BigInt(h));positions++;
  }
  assert.equal(h,2);
  if(!g){assert.equal(r.select(both,1n),null);assert.throws(()=>r.wire(both,0,x.action));empty++}
  for(const z of [both,nested]){
    assert.deepEqual(r.verify(structuredClone(z)),z);
    assert.throws(()=>r.verify({...z,h:z.h+1n}));
  }
  pairs++;
}
const k=r.refine(r.refine(r.rate(0),16n,3n),15n,2n);
assert.equal(k.d,240n);
const q=M.compile({nodes,wires:[r.wire(k,1,wires[0].action)]});
const t=r.select(k,4n)*3n;
for(const end of [t-1n,t,t+1n]){
  const s=q.advance(q.initial(),end).state;
  assert.deepEqual(s,q.direct(q.initial(),end).state);
  assert.equal(s.counts[0],end<t?3n:4n);
}
const z=r.refine(k,1n<<2000n,47n),l=1n<<1201n;
assert.equal(r.rank(z,r.select(z,l)-1n),l-1n);
assert.throws(()=>r.wire(z,0,wires[0].action));
assert.throws(()=>r.meet(k,q.relations.rates.rate(0)));
assert.throws(()=>r.refine(k,2n,2n));
console.log(JSON.stringify({pairs,empty,positions,forgeries:2*pairs}));
