"use strict";
const assert=require("node:assert/strict");
const {compile}=require("../web/residue.js");
const {image,descend}=require("../web/memory.js");
const {arithmetic}=require("../web/series.js");
const {allocation}=require("../web/feedback.js");
const list=(n,f)=>Array.from({length:n},(_,j)=>f(j));
const stats={products:0,binary:0,resets:0,vanish:0,divisibility:0,projections:0,forgeries:0};
let key=3677;
function draw(n){
  key=(Math.imul(key,22695477)+1)>>>0;
  return key>>>8&n-1;
}
for(let w=1;w<=16;w++){
  for(let k=0;k<96;k++){
    const matrix=()=>list(w,()=>list(w+1,()=>k?draw(16):15));
    const A=matrix(),B=matrix();
    for(const bits of [2,4]){
      const ref=A.map(r=>list(w+1,j=>B.reduce((t,v,i)=>t+r[i]*v[j],j===w?r[w]:0)%2**bits));
      const math=arithmetic(w,bits,allocation({}));
      assert.deepEqual(math.multiply(A,B),ref);
      stats.products++;
    }
    const x=draw(2**w);
    const y=A.map(r=>r.slice(0,w).reduce((a,b,i)=>a+b*(x>>i&1),0)%2).reduce((a,b,i)=>a+(b<<i),0);
    assert.equal(image(A.map(r=>r.slice(0,w).reduce((a,b,i)=>a+((b&1)<<i),0)),x),y);
    stats.binary++;
  }
}
function brute(rows,resets,forced){
  let q=new Set([0,1,2,3]);
  for(let index=0;index<4;index++){
    const j=index%2,r=rows[j],next=new Set();
    for(const x of q)for(let m=0;m<=3;m++){
      if((m&~resets)||(m&forced[j])!==forced[j])continue;
      const bit=v=>((v%2)*(x%2)+(v>>1)*(x>>1))%2;
      next.add((bit(r[0])+bit(r[1])*2)&~m);
    }
    q=next;
    if(q.size===1)return index+1;
  }
}
const matrices=list(16,m=>[m%4,m>>2]);
for(const A of matrices)for(const B of matrices)for(let s=0;s<4;s++){
  for(let u=0;u<4;u++)for(let v=0;v<4;v++){
    if((u|v)&~s)continue;
    const h=descend(2,[A,B],s,[u,v],allocation({})),k=brute([A,B],s,[u,v]);
    assert.equal(h?.depth,k);
    if(k){
      assert.equal(h.retain,6*Math.ceil(k/2)+k+Number([u,v][(k-1)%2]!==0));
      stats.vanish++;
    }
    stats.resets++;
  }
}
for(let a=0;a<16;a++)for(let x=0;x<16;x++)for(let h=0;h<4;h++){
  const y=(x+4*h)&15;
  assert.equal(((x^a)-(a+(a&1?-x:x)))&3,0);
  assert.equal(((y^a)-(x^a))&15,(a&4?-4*h:4*h)&15);
  stats.divisibility++;
}
for(let k=0;k<36;k++){
  const n=1+k%3,w=1+draw(4);
  const nodes=Array(n);
  for(let i=0;i<n;i++){
    const rows=list(3,j=>({delay:draw(4)+1,next:j===2?1:j+1,emit:!!(draw(2)||j===1),
      matrix:list(w,()=>list(w+1,()=>draw(16)))}));
    nodes[i]={kind:"machine",width:w,rows};
  }
  const wires=list(4,j=>({from:j%n,to:0,event:"pulse",every:j+2,phase:draw(2),
    action:{op:draw(2)?"xor":"add",digit:draw(4)%w,value:draw(16)}}));
  if(k%5===0)wires.push({from:0,to:n-1,every:3,event:"pulse",action:{op:"goto",value:2}});
  const p=compile({nodes,wires}),s=p.initial();
  s.t=1n<<99n;
  for(const r of s.parts){
    r.x=r.x.map(()=>draw(16));
    r.pulses=r.rounds=1n<<73n;
  }
  const init=structuredClone(s),law=p.project(s);
  assert(law.accepted,law.reason);
  const claim=law.proof();
  const ok=p.verifyProjection(s,claim);
  claim.terms[0][0].matrix[0][0]^=1;
  assert.throws(()=>p.verifyProjection(s,claim),/projection mismatch/);
  stats.forgeries++;
  for(const t of [0n,1n,11n,93n,719n,12953n]){
    const expected=p.native(s,t).state;
    for(const r of expected.parts)r.x=r.x.map(x=>x&3);
    assert.deepEqual(law.advance(t),{bits:2,observation:expected});
    assert.deepEqual(law.advance(t),ok.advance(t));
    stats.projections++;
  }
  assert.deepEqual(init,s);
  assert(!p.project(s,{tape:1}).accepted);
  assert.throws(()=>law.advance(1n<<4096n));
  wires[0].action.op="set";
  assert(!compile({nodes,wires}).project(s).accepted);
}
console.log(JSON.stringify(stats));
