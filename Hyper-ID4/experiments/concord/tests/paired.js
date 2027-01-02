"use strict";
const assert=require("node:assert/strict");
const {compile}=require("../../invariant/web/invariant.js");
const {build}=require("../web/paired.js");
const count={graphs:0,native:0,literal:0,giant:0,resume:0,watch:0,declined:0,invalid:0};
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const node=rows=>({kind:"machine",width:rows[0].matrix.length,rows});
const row=(delay,next,emit,matrix=[])=>({delay,next,emit,matrix});
const link=(from,to,every,phase,op,value,digit)=>({from,to,event:"pulse",every,phase,
  action:op==="goto"?{op,value}:{op,value,digit}});
const watch=node=>({node,event:"pulse"});
const view=({state,hit})=>({state,hit});
const giant=(1n<<3055n)+117n;
function plan(spec){
  const p=compile(spec),law=build(p);
  assert(law);
  count.graphs++;
  return {p,law};
}
function check(law,s,t,w,reference){
  const before=structuredClone(s),answer=law.advance(s,t,w);
  assert(answer);
  assert.equal(answer.work.route,"paired");
  assert.deepEqual(view(answer),reference);
  assert.deepEqual(s,before);
  if(t>1000000000n)count.giant++;
  if(w!=null)count.watch++;
}
function tick(program,s){
  s.t++;
  const emitted=s.parts.map((p,i)=>{
    const r=program.nodes[i].rows[p.q];
    if(++p.age<r.delay)return false;
    p.x=r.matrix.map(a=>a.reduce((v,x,j)=>v+x*(p.x[j]??1),0)%16);
    p.age=0;p.q=r.next;p.rounds++;
    if(r.emit)p.pulses++;
    return r.emit;
  });
  for(const [j,w] of program.wires.entries()){
    if(!emitted[w.from]||(s.parts[w.from].pulses+BigInt(w.phase))%BigInt(w.every))continue;
    s.counts[j]++;
    const v=s.parts[w.to],{op,digit,value}=w.action;
    if(op==="goto"){v.age=0;v.q=value}
    else if(op==="add")v.x[digit]=(v.x[digit]+value)%16;
    else if(op==="xor")v.x[digit]^=value;
    else v.x[digit]=value;
  }
  return emitted;
}
function literal(p,input,dt,w){
  const state=structuredClone(input);
  for(let j=0n;j<dt;j++){
    const emits=tick(p.program,state);
    if(w!=null&&emits[w.node])return {state,hit:{...w,lanes:[],t:state.t}};
  }
  return {state,hit:null};
}
function bounded(p,law,s,t,w){
  const a=literal(p,s,t,w);
  const direct=p.native(s,t,w);
  assert.equal(direct.work.skipped,0n);
  assert.deepEqual(view(direct),a);
  count.native++;
  check(law,s,t,w,a);
  count.literal++;
}
function vary(p,j){
  const s=p.initial();
  s.t=(1n<<300n)+BigInt(j);
  s.calls=BigInt(3*j);
  s.clocks=23n;
  s.counts=s.counts.map((_,i)=>(1n<<210n)+BigInt(i+j));
  for(const [i,v] of s.parts.entries()){
    const rows=p.program.nodes[i].rows;
    v.pulses=(1n<<BigInt(61+j))+BigInt(i);
    v.rounds=v.pulses+1n;
    v.x=v.x.map((_,k)=>(i*9+k*11+j)&15);
    v.q=(i+j)%rows.length;
    v.age=(j+3)%rows[v.q].delay;
  }
  return s;
}
function orbit(p,s,t){
  const copy=structuredClone(s),seen=new Map();
  let k=0;
  for(;k<8192;k++){
    const key=JSON.stringify([copy.parts.map(v=>[v.q,v.age,v.x]),p.program.wires.map(w=>Number(copy.parts[w.from].pulses%BigInt(w.every)))]);
    if(seen.has(key)){
      const start=seen.get(key),span=copy.t-start.t,n=(t-BigInt(k))/span;
      const extrapolate=(a,b)=>b+n*(b-a);
      const remaining=t-BigInt(k)-span*n;
      copy.t+=span*n;
      for(const [i,v] of copy.parts.entries()){
        const u=start.parts[i];
        v.rounds=extrapolate(u.rounds,v.rounds);
        v.pulses=extrapolate(u.pulses,v.pulses);
      }
      copy.counts=copy.counts.map((v,i)=>extrapolate(start.counts[i],v));
      return literal(p,copy,remaining);
    }
    seen.set(key,structuredClone(copy));
    tick(p.program,copy);
  }
  assert.fail("reference horizon");
}
function render(width,offset){
  return list(width,i=>list(width+1,j=>(offset+5*i+j*13+i*j)&15));
}
for(let z=0;z<48;z++){
  const width=z%8+1;
  const nodes=[
    node([row(1+z%5,1,true,render(width,z)),row(2,2,false,render(width,z+1)),row(12,0,false,render(width,z+2))]),
    node([row(2+z%3,1,true),row(13,0,false)]),
    node([row(7,0,true,render(2,z))])
  ];
  const wires=[link(0,1,1,0,"goto",0),link(1,0,1,0,"goto",0),link(0,0,2,1,"add",11,width-1),
    link(1,0,3,1,"xor",13,width-1),link(2,0,4,2,"set",15,width-1),link(0,2,1,0,"xor",7,0),
    link(1,2,1,0,"goto",0),link(1,2,1,0,"add",3,0),link(0,2,1,0,"goto",0)];
  const {p,law}=plan({nodes,wires});
  for(const j of [0,1,2,1]){
    const s=vary(p,z+j);
    for(const t of [0n,1n,37n,1299n])bounded(p,law,s,t);
    bounded(p,law,s,73n,watch(j));
    const a=law.advance(s,103n).state;
    bounded(p,law,a,889n);
    assert.deepEqual(law.advance(a,889n).state,law.advance(s,992n).state);
    count.resume++;
  }
}
for(let z=0;z<18;z++){
  const nodes=[node([row(3,1,true,[[3,z%16]]),row(2,0,true,[[6,7]])]),
    node([row(1,0,true,[[1,4]])]),node([row(2,0,false)])];
  const wires=[link(1,0,2+z%2,0,"goto",0),link(1,0,3,1,"goto",1),link(0,1,2,1,"xor",11,0),
    link(1,0,3,2,"add",7,0),link(0,0,2,0,"set",12,0),link(1,1,2,1,"xor",5,0)];
  const {p,law}=plan({nodes,wires});
  for(let j=0;j<3;j++){
    const s=vary(p,z+j);
    const t=j?giant+BigInt(z):(1n<<4096n)-1n-s.t,expected=orbit(p,s,t);
    check(law,s,t,null,expected);
    check(law,s,t,watch(2),expected);
    bounded(p,law,s,189n);
    bounded(p,law,s,189n,watch(0));
  }
}
function slow(stride,dim=2){
  const matrix=list(dim,i=>list(dim+1,j=>j===dim?2*i+1:Number(i===j)));
  return plan({nodes:[node([row(1,0,true,matrix)])],
    wires:[link(0,0,1,0,"goto",0),link(0,0,stride,0,"xor",9,1)]});
}
{
  const stride=2579,{p,law}=slow(stride);
  const s=p.initial();
  s.parts[0].x=[1,12];
  for(const t of [giant,10n**18n,BigInt(stride)*13n]){
    const state=structuredClone(s),a=state.parts[0],d=BigInt(stride),n=t/d;
    const step=x=>((x+3*stride)%16)^9;
    const perm=list(16,x=>step(x));
    let v=a.x[1],f=perm;
    for(let k=n;k;k>>=1n){
      if(k&1n)v=f[v];
      f=f.map(x=>f[x]);
    }
    a.x=[Number((1n+t)%16n),(v+Number(t%d)*3)%16];
    state.t=t;state.counts=[t,n];a.rounds=a.pulses=t;
    check(law,s,t,null,{state,hit:null});
  }
}
{
  const d=1000000000n,m=127n;
  const nodes=[node(list(Number(m),i=>row(Number(d),(i+1)%Number(m),i+1===Number(m),[[1,1]])))];
  const {p,law}=plan({nodes,wires:[link(0,0,1,0,"goto",0),link(0,0,61,0,"add",3,0)]});
  const s=p.initial();
  for(const t of [giant,10n**18n-1n,m*d*62n+14n]){
    const state=structuredClone(s),a=state.parts[0],n=t/d,k=n/m;
    a.age=Number(t%d);a.q=Number(n%m);a.rounds=n;a.pulses=k;
    state.t=t;state.counts=[k,k/61n];a.x[0]=Number((n+3n*(k/61n))%16n);
    check(law,s,t,null,{state,hit:null});
  }
}
{
  const {p,law}=slow(1);
  const s=p.initial();
  for(const invalid of [()=>law.advance(s,1),()=>law.advance(s,-1n),()=>law.advance(s,1n<<4096n,watch(0)),
    ()=>law.advance(s,0n,{event:"full",node:0}),()=>law.advance({...s,clocks:-1n},3n)]){
    assert.throws(invalid);
    count.invalid++;
  }
  assert.equal(build({program:{nodes:p.program.nodes,wires:[]}}),null);
  assert.equal(build({program:{nodes:[{kind:"machine",width:9}],wires:p.program.wires}}),null);
  count.declined+=2;
}
for(const {p,law} of [slow(1000000000),slow(4001,8),plan({nodes:[node([row(3,0,true)])],wires:[link(0,0,599,0,"goto",0)]})]){
  const s=p.initial(),save=structuredClone(s);
  assert.equal(law.advance(s,giant),undefined);
  assert.deepEqual(s,save);
  count.declined++;
}
{
  const {p,law}=slow(3),s=p.initial();
  bounded(p,law,s,1n,watch(0));
  bounded(p,law,s,2n);
  s.parts[0].pulses=s.parts[0].rounds=1n;
  bounded(p,law,s,2n);
}
console.log(JSON.stringify(count));
