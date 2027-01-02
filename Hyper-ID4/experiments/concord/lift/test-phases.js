"use strict";
const assert=require("node:assert/strict");
const {compile}=require("./compile.js");
const {fit,phases}=require("./phases.js");
const {allocation}=require("../web/feedback.js");
const {controls}=require("../../lattice/web/clocks.js");
const {Refusal}=require("../../helix/web/clock.js");
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const stats={pairs:0,native:0,giant:0,claims:0,splits:0,residual:0,limits:0};
const op=(x,a)=>a<16?(x+a)&15:a<32?x^a-16:a-32;
for(let a=0;a<48;a++)for(let b=0;b<48;b++){
  const image=list(16,x=>op(op(x,a),b)),{period,slope}=fit(image);
  for(let x=0;x<16;x++)for(let y=0;y<16;y++)if((x-y)%period===0){
    assert.equal((image[x]-image[y]-slope*(x-y))&15,0);
    stats.residual++;
  }
  for(let m=1;m<period;m*=2)for(let s=0;s<16;s++){
    assert(image.some((y,x)=>((image[x+m&15]-y-s*m)&15)!==0));
  }
  stats.pairs++;
}
const machine=(delay,matrix=[])=>({kind:"machine",width:matrix.length,rows:[{next:0,matrix,delay,emit:true}]});
const view=({state,hit})=>({state,hit});
function program(D,B,i){
  const wire=(from,digit,every,op,value)=>({from,to:0,event:"pulse",every,phase:(i+from)%every,action:{op,value,digit}});
  const M=[[i%3,3,1],[5,(i&1)?2:7,11]];
  return {nodes:[machine(D,M),machine(B),machine(B)],wires:[wire(1,0,2,"xor",5),
    wire(2,1,3,"xor",i&15),wire(2,0,3,"add",3),wire(1,0,5,i%3?"xor":"set",7)]};
}
for(let i=0;i<16;i++){
  const D=13+i,B=[7,12,13,23,53,69][i%6],p=compile(program(D,B,i)),s=p.initial();
  s.parts[0].age=D-1;s.parts[0].x=[i,15-i];
  s.parts[1].age=s.parts[2].age=B-1;
  for(let j=1;j<=2;j++)s.parts[j].pulses=s.parts[j].rounds=BigInt(145+j*i);
  const b=allocation({}),sys=controls(p.program,s,b,{groups:[]}),law=phases(0,sys,p.program,s,b);
  for(let n=0;n<=48;n++){
    const t=BigInt(n<4?n:n*B+(n%3)-1);
    const x=[(i+n)&15,n&15],a=structuredClone(s);
    a.parts[0].x=x;
    assert.deepEqual(law.advance(x,t),p.native(a,t).state.parts[0].x);
    stats.native++;
  }
  const span=BigInt(30*B*D);
  const t=span*19n+BigInt(i);
  assert.deepEqual(law.advance(s.parts[0].x,t),p.native(s,t).state.parts[0].x);
  stats.native++;
  const far=(1n<<3072n)+t;
  const finite=p.feedback(s);
  assert(finite.cost().accepted);
  assert.equal(finite.info().local[0].type,"Finite");
  assert.deepEqual(law.advance(s.parts[0].x,far),finite.advance(s,far).state.parts[0].x);
  stats.giant++;
}
for(const [D,B] of [[125003,99991],[1000000000,999999999],[1003,999999937]]){
  const p=compile(program(D,B,5)),s=p.initial();
  s.parts[0].x=[5,9];
  s.parts[0].age=D-1;
  s.parts[1].age=s.parts[2].age=B-1;
  const law=p.feedback(s);
  assert(law.cost().accepted);
  assert.equal(law.info().local[0].type,"Phases");
  const runner=p.verifyFeedback(s,law.proof());
  for(const change of [v=>v.J++,v=>v.B++,v=>v.forms[0][0].slope^=1,v=>v.factor++,v=>v.nodes++]){
    const claim=law.proof();
    change(claim.receivers[0].groups[0]);
    assert.throws(()=>p.verifyFeedback(s,claim));
    stats.claims++;
  }
  for(const t of [1n,2n,BigInt(D),BigInt(B),1000000000n]){
    const expected=view(p.native(s,t));
    assert.deepEqual(view(runner.advance(s,t)),expected);
    stats.native++;
  }
  const t=(1n<<4012n)+77n,u=t/5n;
  const r=runner.advance(s,t),mid=runner.advance(s,u).state;
  const law2=p.feedback(mid);
  assert(law2.cost().accepted);
  assert.deepEqual(view(law2.advance(mid,t-u)),view(r));
  stats.splits++;
  const sys=controls(p.program,s,allocation({}),{groups:[]});
  for(const k of ["space","work"]) {
    assert.throws(()=>phases(0,sys,p.program,s,allocation({[k]:1})),Refusal);
    stats.limits++;
  }
}
console.log(JSON.stringify(stats));
