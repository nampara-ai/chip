"use strict";
const assert=require("node:assert/strict");
const {compile,depth}=require("../web/split.js");
const {Refusal}=require("../../helix/web/clock.js");
const old=require("../../helix/web/fiber.js");
const vec=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const budget=()=>({lifts:131072,work:48000000});
const bit=(digit,value)=>({op:"xor",digit,value});
const stats={laws:0,split:0,points:0,orbits:0,ordered:0,guards:0,refusals:0};
function literal(ops,x){
  const z=x.slice();
  for(const op of ops){
    if(op.matrix){
      const a=[...z,1];
      for(const [i,row] of op.matrix.entries())z[i]=row.reduce((t,m,j)=>t+m*a[j],0)%16;
    }else if(op.op==="xor")z[op.digit]^=op.value;
    else if(op.op==="add")z[op.digit]=(z[op.digit]+op.value)%16;
    else if(op.op==="set")z[op.digit]=op.value;
    else assert.fail();
  }
  return z;
}
function orbit(ops,initial){
  const keys=new Map(),trail=[];
  let y=initial;
  for(;;){
    const key=y.join();
    if(keys.has(key)){
      stats.orbits++;
      const lead=keys.get(key),span=trail.length-lead;
      const index=t=>t<BigInt(lead)?Number(t):lead+Number((t-BigInt(lead))%BigInt(span));
      return {lead,span,at:t=>trail[index(t)]};
    }
    assert(trail.length<65537);
    keys.set(key,trail.length);
    trail.push(y);
    y=literal(ops,y);
  }
}
const big=(1n<<4095n)+1177n;
function compare(g,x,t,expected){
  const before=x.slice();
  assert.deepEqual(g.advance(x,t),expected);
  assert.deepEqual(x,before);
  stats.points++;
}
for(let b=0;b<16;b++)for(let a=0;a<16;a++){
  const ops=[bit(0,b),{matrix:[[a,2+(a%2),5],[4+(a%2),a,8]]},bit(1,15-b)];
  for(let i=0;i<4;i++){
    const start=[i,(i+a)%4];
    const g=compile(ops,start,budget());
    assert.equal(g.proof.depth,depth(ops,start.length));
    stats.laws++;
    if(g.guard){
      assert.equal(g.proof.type,a%2?"Fiber":"Split");
      assert.throws(()=>g.advance([start[0]^1,start[1]],big),/invalid (split|fiber) entry/);
      stats.guards++;
      if(g.proof.type==="Split")stats.split++;
    }
    for(let j=0;j<4;j++){
      const x=[start[0]+4*j,start[1]+4*(3-j)],r=orbit(ops,x);
      assert(g.proof.settle>=r.lead);
      for(const n of [0n,1n,7n,BigInt(r.lead+r.span),4294967297n,big])compare(g,x,n,r.at(n));
    }
  }
}
assert(stats.split>0&&stats.split<stats.guards);
for(let width=3;width<=16;width++){
  const matrix=t=>({matrix:vec(width,i=>vec(width+1,j=>
    j===width?t:(j===i?3:j===0?2:4*((i*j+t)%4))))});
  const ops=[matrix(1),bit(2,5),{op:"set",digit:1,value:9},bit(1,12),matrix(2),
    {op:"add",digit:0,value:11},bit(width-1,4),matrix(3),bit(0,2)];
  const init=vec(width,i=>(i*i+width)%16);
  const g=compile(ops,init,budget());
  assert.equal(g.proof.depth,depth(ops,width));
  assert.equal(g.proof.type,"Split");
  for(const x of [init,init.map(n=>n^12)]){
    let z=x;
    for(let t=0;t<=150;t++){
      compare(g,x,BigInt(t),z);
      z=literal(ops,z);
      stats.ordered++;
    }
    const at=g.advance(x,big);
    const next=compile(ops,at,budget());
    compare(g,x,big+49n,next.advance(at,49n));
  }
}
const widths=[3,4,5],starts=widths.map((_,i)=>widths.slice(0,i).reduce((a,b)=>a+b,0));
const n=widths.reduce((a,b)=>a+b);
const blocks=widths.map((w,k)=>{
  const r=vec(w,i=>vec(w+1,j=>i===w-1?Number(j===0||j===(k===2?2:1)):Number(j===i+1)));
  r[w-1][w]=1;
  return [{matrix:r},bit(w-1,1)];
});
const mixed=vec(n,()=>vec(n+1,()=>0));
for(const [i,[op]] of blocks.entries()){
  const base=starts[i];
  for(const [j,row] of op.matrix.entries()){
    row.slice(0,-1).forEach((v,k)=>mixed[j+base][k+base]=v);
    mixed[j+base][n]=row.at(-1);
  }
}
const loop=[{matrix:mixed},...starts.map((off,i)=>bit(off+widths[i]-1,1))];
const input=vec(n,i=>+starts.includes(i)),copies=blocks.map((ops,i)=>orbit(ops,input.slice(starts[i],starts[i]+widths[i])));
const low=300,small={lifts:low,work:48000000};
const law=compile(loop,input,small);
assert.equal(law.proof.type,"Split");
stats.periods=law.proof.terms.map(t=>t.span);
stats.lifts=low-small.lifts;
for(const t of [0n,100n,1000n,1n<<80n,big])compare(law,input,t,copies.flatMap(q=>q.at(t)));
function refused(f,reason){
  assert.throws(f,e=>e instanceof Refusal&&e.message===reason+" limit");
  stats.refusals++;
}
refused(()=>old.compile(loop,input,{work:48000000,lifts:low}),"lifts");
for(const key of ["work","lifts"])refused(()=>compile(loop,input,{...budget(),[key]:1}),key);
const W=16,taps=[0,2,3,5],dense=[{matrix:vec(W,i=>vec(W+1,j=>
  i===W-1?Number(taps.includes(j)||j===W):Number(j===i+1)))},bit(W-1,1)];
const basis=vec(W,i=>Number(i===0));
let u=basis,len=0;
do{
  u=[...u.slice(1),((1+taps.reduce((a,i)=>a+u[i],0))%16)^1];
  len++;
  assert(len<=budget().lifts);
}while(u.some((v,i)=>(v%4)!==basis[i]));
assert(len*2*(W+1)**2>budget().work);
const denseLaw=compile(dense,basis,budget());
assert.equal(denseLaw.proof.type,"Fiber");
assert.equal(denseLaw.proof.span,len);
compare(denseLaw,basis,BigInt(len),u);
compare(denseLaw,basis,BigInt(len)+1n,literal(dense,u));
stats.densePeriod=len;
const smallOps=[bit(0,3)];
const tight={lifts:64,work:76},smallInput=[9,4,2];
const fallback=compile(smallOps,smallInput,tight);
assert.equal(fallback.proof.type,"Fiber");
compare(fallback,smallInput,big,literal(smallOps,smallInput));
const delay=vec(W,i=>vec(W+1,j=>Number(j===(i+1)%W)));
const shift=[{matrix:delay},bit(W-1,1),bit(W-1,2)];
const zeros=vec(W,()=>0);
const rotating=compile(shift,zeros,budget());
assert.equal(rotating.proof.type,"Fiber");
const hidden=vec(W,i=>vec(W+1,j=>Number(j===(i+1)%(W-1)&&i<W-1)));
const concealed=[{matrix:hidden},bit(W-2,1)];
const cycle=compile(concealed,zeros,budget());
assert.equal(cycle.proof.type,"Split");
const hiddenOracle=orbit(concealed,zeros);
assert.equal(cycle.proof.terms[0].span,hiddenOracle.span);
compare(cycle,zeros,big,hiddenOracle.at(big));
assert.equal(denseLaw.proof.settle,0);
assert.equal(depth([],0),0);
assert.equal(compile([{matrix:[]}],[],budget()).proof.settle,0);
stats.binary=0;
for(let m=0;m<512;m++){
  const a=vec(3,i=>vec(4,j=>j<3?((m>>(i*3+j))&1)+2*((i+j+m)%8):m%16));
  const ops=[bit(0,5),{matrix:a},bit(2,9)];
  const f=z=>literal(ops,vec(3,i=>(z>>i)&1)).reduce((s,v,i)=>s+((v&1)<<i),0);
  let image=vec(8,i=>i),d=0;
  for(;;){
    const next=Array.from(new Set(image.map(z=>f(z)^f(0))));
    if(next.length===image.length)break;
    image=next;
    d++;
  }
  const p=compile(ops,[0,0,0],budget()).proof;
  assert.equal(depth(ops,3),d);
  assert.equal(p.depth,d);
  assert.equal(p.settle,4*d);
  stats.binary++;
}
stats.sharp=0;
for(let width=1;width<=16;width++)for(const extra of [0,1]){
  if(width+extra>16)continue;
  const size=width+extra;
  const matrix=vec(size,i=>vec(size+1,j=>i===width-1?2*Number(j===0):Number(j===(i===width?i:i+1))));
  const transform=bit(0,1),ops=[transform,{matrix},transform];
  const stable=vec(size,i=>Number(i===0));
  const start=literal([transform],vec(size,i=>Number(i===width-1)));
  const g=compile(ops,start,budget());
  assert.equal(g.proof.depth,width);
  assert.equal(g.proof.settle,4*width);
  const before=stable.slice();
  before[0]^=8;
  compare(g,start,BigInt(4*width-1),before);
  compare(g,start,BigInt(4*width),stable);
  compare(g,start,big,stable);
  assert.deepEqual(literal(ops,stable),stable);
  stats.sharp++;
}
console.log(JSON.stringify(stats));
