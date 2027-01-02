"use strict";
const assert=require("node:assert/strict");
const {compile}=require("../web/spectrum.js");
const {allocation}=require("../web/feedback.js");
const {words}=require("../web/words.js");
const {controls}=require("../../lattice/web/clocks.js");
const row=(delay,next,matrix)=>({delay,next,emit:true,matrix});
const machine=rows=>({kind:"machine",width:rows[0].matrix.length,rows});
const wire=(from,every,phase,op,digit,value)=>({from,to:0,event:"pulse",every,phase,action:{op,digit,value}});
const stats={payloads:0,full:0,giant:0,refusals:0};
function banks(){
  const rows=[row(2,1,[[1,3,0,4],[2,1,0,9],[0,0,5,1]]),row(3,0,[[1,2,0,7],[5,1,0,13],[0,0,11,4]])];
  const wires=[wire(1,3,1,"xor",0,7),wire(1,7,5,"add",1,11),wire(0,4,0,"set",2,5)];
  function build(){
    const p=compile({nodes:[machine(rows),machine([row(2,0,[])])],wires}),s=p.initial();
    Object.assign(s.parts[1],{rounds:7n,pulses:7n});
    const budget=allocation({}),system=controls(p.program,s,budget,{groups:[]});
    return {p,s,law:words(0,system,p.program,s,budget)};
  }
  const {p,s,law}=build();
  assert.deepEqual(law.info.widths,[2,1]);
  assert.equal(law.info.period,210n);
  for(let i=0;i<4096;i++){
    const x=[i&15,i>>4&15,i>>8],t=210n+BigInt(i%210);
    s.parts[0].x=x;
    assert.deepEqual(law.advance(x,t),p.native(s,t).state.parts[0].x);
    stats.payloads++;
  }
  rows[0].matrix[0]=[0,0,0,4];
  assert.equal(build().law,undefined);
  rows[0].matrix[0]=[1,3,1,4];
  assert.equal(build().law,undefined);
  stats.refusals+=2;
}
function compressed(){
  const rows=[row(2,1,[[1,3,4],[2,1,9]]),row(3,0,[[1,2,7],[5,1,13]])];
  const wires=[wire(0,47,39,"set",0,7),wire(0,53,45,"xor",0,13),wire(0,59,51,"add",0,11),wire(0,47,38,"xor",1,5)];
  const p=compile({nodes:[machine(rows)],wires}),s=p.initial();
  Object.assign(s.parts[0],{x:[11,13],rounds:23n,pulses:7n});
  Object.assign(s,{t:51n,counts:[3n,4n,5n,6n],calls:8n,clocks:9n});
  const period=5n*47n*53n*59n,law=p.feedback(s),info=law.info();
  assert(info.accepted,info.reason);
  const [local]=info.local;
  assert.equal(local.type,"Frames");
  assert.equal(local.period,period);
  assert.deepEqual(local.widths,[2]);
  assert(local.compressed&&BigInt(local.ops)<period/5n);
  function check(t,expected,watch){
    const actual=law.advance(s,t,watch);
    assert.equal(actual.work.route,"feedback");
    assert.deepEqual(actual.state,expected.state);
    assert.deepEqual(actual.hit,expected.hit);
    stats.full++;
    return actual.state;
  }
  const watch={node:0,event:"pulse"};
  const hit=check(period,p.native(s,period,watch),watch);
  assert.deepEqual(hit.parts[0].x,[5,12]);
  for(const t of [0n,1n,2n,3n,4n,5n,6n,200n,98765n,period-1n,period,period+1n])check(t,p.native(s,t));
  const seen=new Map();
  let end=s,start;
  for(;;){
    const {q,age,x,pulses}=end.parts[0];
    const key=[q,age,...x,...wires.map(w=>pulses%BigInt(w.every))].join(",");
    if(seen.has(key)){start=seen.get(key);break}
    assert(seen.size<256);
    seen.set(key,end);
    end=p.native(end,period).state;
  }
  const span=end.t-start.t;
  for(const t of [(1n<<4095n)+73n,(1n<<1024n)*period+2n]){
    const remaining=s.t+t-start.t,copies=remaining/span;
    const expected=p.native(start,remaining%span),v=expected.state;
    v.t+=copies*span;
    for(const k of ["rounds","pulses"])v.parts[0][k]+=copies*(end.parts[0][k]-start.parts[0][k]);
    for(let i=0;i<wires.length;i++)v.counts[i]+=copies*(end.counts[i]-start.counts[i]);
    check(t,expected);
    stats.giant++;
  }
  const claim=law.proof();
  claim.receivers[0].words[0].table[0]^=1;
  assert.throws(()=>p.verifyFeedback(s,claim),/receiver proof mismatch/);
  stats.refusals++;
}
banks();compressed();
console.log(JSON.stringify(stats));
