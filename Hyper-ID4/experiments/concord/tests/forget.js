"use strict";
const assert=require("node:assert/strict");
const {compile}=require("../../invariant/web/invariant.js");
const {forget}=require("../web/forget.js");
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const stats={matrices:0,nilpotent:0,native:0,sharp:0,giant:0,watch:0,refused:0,invalid:0};
const node=(delay,matrix,emit=true)=>({kind:"machine",width:matrix.length,rows:[{next:0,delay,emit,matrix}]});
const wire=(from,to,digit,op,value,every=1,phase=0)=>({from,to,event:"pulse",every,phase,
  action:op==="goto"?{op,value}:{op,value,digit}});
const watch=node=>({node,event:"pulse"});
const view=({state,hit})=>({state,hit});
const giant=(1n<<4095n)+135n;
function plan(nodes,wires=[]){
  const p=compile({nodes,wires}),law=forget(p);
  assert(law);
  return {p,law};
}
function check(law,s,t,w,reference){
  const before=structuredClone(s),answer=law.advance(s,t,w);
  assert.equal(answer.work.route,"clockwork");
  assert.deepEqual(view(answer),reference);
  assert.deepEqual(s,before);
  if(t>1000000000n)stats.giant++;
  if(w!=null)stats.watch++;
}
function bound(p,law,s,t,w){
  const a=p.native(s,t,w);
  assert.equal(a.work.skipped,0n);
  check(law,s,t,w,view(a));
  stats.native++;
}
for(let d=1;d<=3;d++)for(let code=0;code<2**(d*d);code++){
  const A=list(d,i=>list(d+1,j=>j===d?3:(code>>(i*d+j))&1));
  let vectors=list(1<<d,i=>list(d,j=>i>>j&1)),depth=0;
  for(let k=1;k<=d;k++){
    vectors=vectors.map(x=>A.map(r=>x.reduce((s,v,j)=>s+v*r[j],0)%2));
    if(vectors.every(x=>x.every(v=>v===0))){depth=k;break}
  }
  const law=forget({program:{nodes:[node(5,A)],wires:[]}});
  assert.equal(law?.tail??null,depth?20n*BigInt(depth):null);
  stats.matrices++;
  if(depth)stats.nilpotent++;
}
for(let w=1;w<=16;w++){
  const A=list(w,i=>list(w+1,j=>i===0&&j===w-1?2:i===j+1?1:0));
  const {p,law}=plan([node(w,A)]);
  const s=p.initial();
  s.parts[0].x[0]=1;
  assert.equal(law.tail,4n*BigInt(w*w));
  const last=law.tail-1n;
  for(const t of [last,law.tail,law.tail+1n,law.tail*5n+7n])bound(p,law,s,t);
  assert(p.native(s,last).state.parts[0].x.some(Boolean));
  assert(p.native(s,law.tail).state.parts[0].x.every(v=>v===0));
  stats.sharp++;
}
const nodes=[node(3,[[2,1]]),node(5,[[6,13]]),node(101,[]),node(2,[],false)];
const wires=[wire(1,0,0,"xor",7,3,1),wire(0,1,0,"add",3),wire(0,0,0,"xor",11),
  wire(1,1,0,"xor",13,2),wire(1,0,0,"add",1),wire(2,1,0,"add",15),wire(3,0,0,"xor",1)];
const {p,law}=plan(nodes,wires);
assert.equal(law.tail,20n);
function start(j){
  const s=p.initial();
  s.t=BigInt(137*j);
  s.calls=17n;s.clocks=177n;
  for(const [i,a] of s.parts.entries()){
    a.age=(j+i)%nodes[i].rows[0].delay;
    if(a.x.length)a.x[0]=(i+7*j)%16;
    a.pulses=(1n<<107n)+BigInt(7*i+j);
    a.rounds=a.pulses+9n;
  }
  s.counts.fill(1n<<233n);
  return s;
}
for(let j=0;j<24;j++){
  const s=start(j);
  for(const t of [0n,1n,19n,20n,21n,31n,999n,5003n])bound(p,law,s,t);
  for(let i=0;i<4;i++){
    const t=BigInt(nodes[i].rows[0].delay-s.parts[i].age);
    for(const at of [t-1n,t,t+1n,777n])bound(p,law,s,at,watch(i));
    if(nodes[i].rows[0].emit)check(law,s,giant,watch(i),view(p.native(s,t,watch(i))));
  }
}
function periodic(s,t){
  const stride=9090n,first=p.native(s,stride).state,last=p.native(first,stride).state;
  first.parts.forEach((a,i)=>{
    assert.deepEqual(a.x,last.parts[i].x);
    assert.equal(a.age,last.parts[i].age);
  });
  const extra=p.native(first,t%stride).state,m=t/stride-1n;
  extra.t+=m*stride;
  extra.parts.forEach((a,i)=>{
    for(const k of ["pulses","rounds"])a[k]+=m*(last.parts[i][k]-first.parts[i][k]);
  });
  extra.counts=extra.counts.map((v,j)=>v+m*(last.counts[j]-first.counts[j]));
  return {state:extra,hit:null};
}
for(const j of [0,5,11,20]){
  const s=start(j);
  for(const t of [10n**18n,(1n<<4096n)-1n-s.t]){
    const expected=periodic(s,t);
    check(law,s,t,undefined,expected);
    check(law,s,t,watch(3),expected);
  }
}
{
  const {p,law}=plan([node(1000000000,[])]);
  assert.equal(law.tail,1n);
  const s=p.initial();
  check(law,s,giant,watch(0),view(p.native(s,1000000000n,watch(0))));
}
const f=[node(1,[]),node(200000000,[[0,1]])];
const small=node(1,[[0,3]]);
for(const bad of [
  {nodes:[small],wires:[wire(0,0,0,"set",1)]},
  {nodes:[small],wires:[wire(0,0,0,"goto",0)]},
  {nodes:[{kind:"cell"}],wires:[]},
  {nodes:[{...small,rows:small.rows.concat(small.rows)}],wires:[]},
  {nodes:[node(1000000000,[[0,1]])],wires:[]},
  {nodes:f,wires:[wire(0,1,0,"add",6)]},
  {nodes:[small],wires:list(513,()=>wire(0,0,0,"xor",3))}]){
  assert.equal(forget({program:bad}),null);
  stats.refused++;
}
for(const invalid of [()=>law.advance(start(0),-1n),()=>law.advance(start(0),1),()=>law.advance(start(1),(1n<<4096n)-1n,watch(0)),
  ()=>law.advance(start(0),giant,watch(4)),()=>law.advance({...start(0),clocks:-1n},giant)]){
  assert.throws(invalid);
  stats.invalid++;
}
console.log(JSON.stringify(stats));
