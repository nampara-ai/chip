"use strict";
const assert=require("node:assert/strict");
const L=require("../web/lattice.js");
const stats={compared:0,rejected:0,compressed:0,wide:0};
const unit=(...rows)=>({kind:"machine",width:rows[0].matrix.length,rows});
const row=(delay,next=0,matrix=[[5,7]],emit=true)=>({delay,matrix,next,emit});
const wire=(from,to,every,op="add",value=1,phase=0,digit=0)=>({from,to,every,event:"pulse",phase,
  action:op==="goto"?{op,value}:{op,value,digit}});
function same(g,p,s,t,w){
  const x=structuredClone(s),a=g.advance(x,t,w);
  assert.deepEqual(x,s);
  const r=p.native(s,t,w);
  assert.deepEqual(a.state,r.state);
  assert.deepEqual(a.hit,r.hit);
  stats.compared++;
}
function reject(f){
  assert.throws(f,RangeError);
  stats.rejected++;
}
for(let h=0;h<8;h++){
  const spec={nodes:[unit(row(2,1),row(3)),unit(row(3)),unit(row(7,0,[[1,1]],false))],
    wires:[wire(0,2,8,"add",7,h),wire(1,2,5,"xor",6,h%5),wire(0,2,4,"set",4,h%4),
      wire(0,2,8,"xor",5,h),wire(0,2,8,"add",3,h)]};
  const p=L.compile(spec),s=p.initial();
  s.parts[0].age=1;s.parts[0].pulses=s.parts[0].rounds=901n;
  s.parts[1].age=2;
  s.parts[2].age=6;
  const g=p.feedback(s),meta=g.info();
  assert(meta.accepted);
  assert.equal(meta.islands,3);
  assert.equal(meta.local[2].period,420n);
  const c=g.proof();
  assert.equal(c.receivers[2].edges[0].r,4n);
  const v=p.verifyFeedback(s,c);
  for(let t=0;t<=855;t++){
    same(t%2?g:v,p,s,BigInt(t));
  }
  for(let node=0;node<3;node++)same(g,p,s,850n,{node,event:"pulse"});
  for(const alter of [
    a=>a.receivers[2].edges[0].r--,a=>a.entry.phases[0]++,a=>a.receivers[2].events.reverse(),
    a=>a.groups[1].clock.trace.pop(),a=>a.receivers[2].period++,a=>a.receivers[2].effect.settle++,
    a=>a.program.wires[0].action.value--,a=>a.receivers[2].cut++
  ]){
    const b=structuredClone(c);alter(b);reject(()=>p.verifyFeedback(s,b));
  }
  const high=structuredClone(s);high.parts[2].x[0]=12;
  same(g,p,high,1012n);
  high.parts[0].pulses--;
  same(g,p,high,419n);
  const b=p.feedback(s,{tape:2});
  assert(!b.info().accepted);assert.equal(b.proof(),null);
  same(b,p,s,101n);
}
for(const d of [103,701,1021,2053]){
  const spec={nodes:[unit(row(3,1,[[1,7,8],[2,1,3]]),row(5,2,[[8,0,1],[1,3,2]]),row(1,1,[[1,3,5],[9,2,0]])),unit(row(1))],
    wires:[wire(1,0,d,"xor",5,3),wire(1,0,d,"add",3,3,1),wire(1,0,d,"set",9,8,1)]};
  const p=L.compile(spec),s=p.initial();
  s.parts[0].age=1;
  const compact=p.feedback(s,{tape:96});
  assert(compact.info().accepted);
  const meta=compact.info().local[0];
  assert(meta.compressed);
  stats.compressed++;
  const bad=compact.proof();
  bad.receivers[0].events.find(e=>e[1]<0)[2][0][0]^=1;
  reject(()=>p.verifyFeedback(s,bad,{tape:96}));
  for(let k=0;k<=9;k++)for(const a of [-9,-8,-7,-4,-3,-2,0,1,2,3,5,6]){
    const t=k*d+a;
    if(t>=0)same(compact,p,s,BigInt(t));
  }
}
{
  const d=999999937n;
  const p=L.compile({nodes:[unit(row(1,0,[[1,3]]))],wires:[wire(0,0,Number(d),"add",7,31)]});
  const s=p.initial(),g=p.feedback(s);
  assert(g.info().accepted&&g.info().local[0].compressed);
  for(const t of [0n,1n,d-32n,d-31n,d-30n,d,d*2n+99n,(1n<<4096n)-1n]){
    const a=g.advance(s,t),c=(t+31n)/d;
    assert.equal(a.state.counts[0],c);
    assert.equal(a.state.parts[0].rounds,t);
    assert.equal(a.state.parts[0].x[0],Number((3n*t+7n*c)%16n));
    stats.wide++;
  }
}
{
  const p=L.compile({nodes:[unit(row(1,1),row(4,1,[[3,1]],false)),unit(row(2)),unit(row(5))],
    wires:[wire(0,1,1,"set",8),wire(1,2,2,"goto",0),wire(2,1,1,"goto",0)]});
  const s=p.initial(),g=p.feedback(s);
  assert(g.info().accepted);
  for(let i=0n;i<99n;i++)same(g,p,s,i);
  const a=g.advance(s,1n<<3000n,{node:2,event:"pulse"});
  assert.equal(a.hit,null);
  assert.equal(a.state.parts[0].pulses,1n);
}
console.log(JSON.stringify(stats));
