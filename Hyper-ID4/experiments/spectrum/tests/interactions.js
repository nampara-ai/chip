"use strict";
const assert=require("node:assert/strict");
const {kernel,derivatives}=require("../web/interactions.js");
const {coordinates}=require("../../axis/web/coordinates.js");
const {controls}=require("../../lattice/web/clocks.js");
const {compile}=require("../web/spectrum.js");
const {allocation}=require("../web/feedback.js");
const make=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const apply=(op,v,x)=>op==="set"?v:op==="add"?(x+v)%16:x^v;
const result={derivatives:0,systems:0,closed:0,omitted:0,sums:0,divisibilities:0,broken:0,pairs:0};
for(const op of ["add","set","xor"])for(let value=0;value<16;value++){
  const v=derivatives({op,value});
  for(let x=0;x<16;x++)for(let y=0;y<16;y++){
    let choose=1,z=0;
    for(let k=0;k<=y;k++){
      let diff=0,c=1;
      for(let j=0;j<=k;j++){
        const a=(x+j)%16;
        diff+=(-1)**(k-j)*c*(apply(op,value,a)-a);
        c=c*(k-j)/(j+1);
      }
      assert.equal((diff&15)%2**(v[k]??4),0);
      z+=choose*diff;
      choose=choose*(y-k)/(k+1);
    }
    assert.equal((x+y+z)&15,apply(op,value,(x+y)%16));
    result.derivatives++;
  }
}
let seed=23671;
const next=n=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>8)%n;
for(let sample=0;sample<256;sample++){
  const n=4,w=3+next(3),d=sample%4;
  const rows=Array(1+next(3));
  for(let k=0;k<rows.length;k++)rows[k]={next:(k+1)%rows.length,delay:1,emit:true,
    matrix:make(w,i=>make(w+1,j=>i===j||j===w?next(16):2**d*next(16)&15))};
  const wires=make(n,j=>({from:0,to:0,event:"pulse",every:1,
    action:{digit:j%w,op:sample%3?["xor","add","set"][next(3)]:"xor",value:next(16)}}));
  const p=compile({nodes:[{width:w,kind:"machine",rows}],wires}),s=p.initial(),b=allocation({});
  const sys=controls(p.program,s,b,{groups:[]});
  const plan=coordinates(0,sys,p.program,s,b);
  const g=kernel(plan,p.program.wires,b);
  result.systems++;
  if(!g){result.omitted++;continue}
  result.closed++;
  const start=make(w,()=>next(16)),states=make(16,()=>start.slice());
  for(let t=0;t<30;t++){
    const M=rows[t%rows.length].matrix;
    for(const [m,x] of states.entries())states[m]=M.map(r=>x.reduce((y,v,i)=>y+v*r[i],r[w])&15);
    for(const j of make(n,i=>i).filter(()=>next(2))){
      const {digit:k,op,value}=wires[j].action;
      const shock=states.map((x,m)=>{
        if(!(m&1<<j))return 0;
        const before=x[k];
        x[k]=apply(op,value,before);
        return x[k]-before;
      });
      for(let bit=1;bit<16;bit*=2)for(let m=0;m<16;m++)if(m&bit)shock[m]-=shock[m-bit];
      for(const [m,v] of shock.entries()){
        assert.equal((v&15)%2**g.values[j][m],0);
        if((v&15)&&(m&(m-1)))result.pairs++;
        result.divisibilities++;
      }
      for(let k=0;k<w;k++){
        const z=g.terms.reduce((a,{ids,factor})=>a+factor*states[ids.reduce((y,id)=>y|1<<id,0)][k],0);
        assert.equal(z&15,states[15][k]);
        result.sums++;
        if((z-states[g.terms[0].ids.reduce((y,id)=>y|1<<id,0)][k]*g.terms[0].factor&15)!==states[15][k])result.broken++;
      }
    }
  }
}
assert(result.closed>0&&result.omitted>0&&result.broken>0&&result.pairs>0);
console.log(JSON.stringify(result));
