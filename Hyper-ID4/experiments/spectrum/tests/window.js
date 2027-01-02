"use strict";
const {compile}=require("../web/spectrum.js");
const assert=require("node:assert/strict");
const wire=(from,to,every,action)=>({from,to,event:"pulse",every,action});
const node=(n,k)=>({kind:"machine",width:1,rows:[
  {next:1,delay:n,emit:true,matrix:[[3,k]]},
  {next:1,delay:3,emit:true,matrix:[[5,n]]}
]});
let checks=0,declines=0;
for(let k=1;k<=12;k++){
  const nodes=[node(k,2),node(1,k),node(4,k)];
  const wires=[wire(0,1,3,{op:"goto",value:0}),wire(1,2,2,{op:"xor",digit:0,value:k}),
    wire(2,0,5,{op:"add",digit:0,value:k}),wire(0,2,2,{op:"set",digit:0,value:4})];
  if(k%2)wires.reverse();
  const p=compile({nodes,wires}),s=p.initial();
  s.t=1n<<715n;
  s.parts[0].pulses=1n<<513n;
  s.parts[0].rounds=s.parts[0].pulses;
  for(const d of [0n,1n,4n,9n,32n,761n,13231n])for(const id of [-1,0,1,2]){
    const w=id<0?null:{node:id,event:"pulse"};
    const x=p.window(s,d,w),y=p.native(s,d,w);
    assert(x.accepted,x.reason);
    assert.deepEqual(x.state,y.state);
    assert.deepEqual(x.hit,y.hit);
    checks++;
  }
  const keep=structuredClone(s);
  for(const cap of [{tape:1},{work:1},{space:1},{steps:1}]){
    const bad=p.window(s,15000n,null,cap);
    assert(!bad.accepted&&!bad.state);
    assert.deepEqual(s,keep);
    declines++;
  }
  assert.throws(()=>p.window(s,-1n));
  assert.throws(()=>p.window(s,1n<<4096n));
  assert.throws(()=>p.window(s,67n,{node:2,event:"other"}));
}
for(const reverse of [false,true]){
  const n=node(3,7);
  n.rows[1].next=0;
  const wires=[wire(0,0,1,{op:"set",digit:0,value:2}),wire(0,0,1,{op:"xor",digit:0,value:9})];
  if(reverse)wires.reverse();
  const p=compile({nodes:[n],wires}),s=p.initial();
  const result=p.window(s,3n);
  assert.equal(result.state.parts[0].x[0],reverse?2:11);
  checks++;
}
{
  const n=node(3,7);
  n.rows[1].next=0;
  const wires=[wire(0,0,1,{op:"add",digit:0,value:3})];
  const p=compile({nodes:[n],wires}),s=p.initial();
  for(let i=1n;i<8n;i++){
    assert.deepEqual(p.window(s,i*3n).state,p.native(s,i*3n).state);
    checks++;
  }
}
const nodes=[{kind:"machine",width:1,rows:[{delay:1,next:0,emit:false,matrix:[[1,7]]}]}];
const p=compile({nodes,wires:[]}),s=p.initial();
const end=(1n<<4096n)-1n,v=p.window(s,end);
assert(v.accepted);
assert.equal(v.state.parts[0].x[0],9);
assert.equal(v.state.parts[0].rounds,end);
assert.equal(v.state.t,end);
console.log(JSON.stringify({checks,declines,full:true}));
