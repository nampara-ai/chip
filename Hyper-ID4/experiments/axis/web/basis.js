"use strict";
const {charge}=require("../../helix/web/clock.js");
const {ensure}=require("../../mosaic/web/schema.js");
const dot=(x,y)=>x.reduce((s,v,j)=>s+v*y[j],0)&15;
const transpose=m=>m[0].map((_,j)=>m.map(r=>r[j]));
const map=(M,v)=>M.map(r=>dot(v,r));
const product=(M,N)=>transpose(transpose(N).map(v=>map(M,v)));
const same=(A,B)=>A.every((row,i)=>row.every((x,j)=>x===B[i][j]));
const unit=(w,j)=>Array.from({length:w},(_,i)=>+(i===j));
function residual(v,basis,dual){
  for(let i=0;i<dual.length;i++){
    const a=dot(dual[i],v);
    if(a)for(let j=0;j<v.length;j++)v[j]=(v[j]-a*basis[i][j])&15;
  }
  return v;
}
function grow(ms,w,digits,budget){
  const B=digits.map(j=>unit(w,j)),O=digits.map(j=>unit(w,j));
  const images=(basis,dual,k)=>ms.flatMap(m=>basis.map(x=>residual(map(m[k],x),basis,dual)).filter(x=>x.some(Boolean)));
  for(;;){
    charge(budget,"work",2*ms.length*B.length*w*(w+2*B.length));
    const v=images(B,O,0),r=images(O,B,1);
    if(!v.length&&!r.length)break;
    if(!r.length||!v.length||B.length===w)return;
    charge(budget,"work",v.length*r.length*w);
    let found=false;
    for(const b of v){
      for(const o of r){
        const p=dot(b,o);
        if(!(p&1))continue;
        let a=1;
        while((p*a&15)!==1)a+=2;
        B.push(b);O.push(o.map(x=>(x*a)&15));
        found=true;
        break;
      }
      if(found)break;
    }
    if(!found)return;
  }
  return {O,B:transpose(B),digits};
}
function certify(home,block,budget){
  const {O,B,digits}=block,w=B.length,d=O.length;
  const BT=transpose(B);
  ensure(same(product(O,B),O.map((_,i)=>unit(d,i))),"basis inverse");
  for(let k=0;k<digits.length;k++){
    const port=unit(w,digits[k]);
    ensure(same([O[k],BT[k]],[port,port]),"port alignment");
  }
  const table=new Map();
  const ops=home.ops.map(op=>{
    const M=op.matrix;
    if(!table.has(M)){
      charge(budget,"work",6*w*w*d);
      const A=M.map(r=>r.slice(0,w)),left=product(O,A),right=product(A,B);
      const T=product(left,B),bias=map(O,M.map(r=>r[w]));
      ensure(same(product(T,O),left)&&same(product(B,T),right),"basis leakage");
      table.set(M,T.map((r,j)=>[...r,bias[j]]));
    }
    return {...op,matrix:table.get(M)};
  });
  return {...home,ops};
}
function reduce(home,terms,wires,w,budget){
  const active=terms.filter(t=>t.ids.length);
  if(!active.length||active.length>w||active.some(t=>t.factor!==1))return;
  const digits=active.map(t=>[...new Set(t.ids.map(j=>wires[j].action.digit))]);
  if(new Set(digits.flat()).size!==digits.flat().length)return;
  const distinct=[...new Set(home.ops.map(r=>r.matrix))];
  charge(budget,"work",distinct.length*w*w+4*w**3);
  const ms=distinct.map(m=>{
    const A=m.map(r=>r.slice(0,w));
    return [A,transpose(A)];
  });
  const blocks=[];
  let rank=0;
  for(const ports of digits){
    const block=grow(ms,w,ports,budget);
    if(!block)return;
    rank+=block.O.length;
    if(rank>w)return;
    blocks.push(block);
  }
  const O=blocks.flatMap(g=>g.O),B=transpose(blocks.flatMap(g=>transpose(g.B)));
  if(!same(product(O,B),O.map((_,j)=>unit(rank,j))))return;
  const rows=blocks.map(g=>certify(home,g,budget));
  const project=x=>map(O,x);
  function combine(x,ys){
    const z=ys.flat();
    if(rank===w)return map(B,z);
    const v=map(B,project(x)),u=map(B,z);
    return x.map((a,j)=>(a+u[j]-v[j])&15);
  }
  return {active,blocks,rows,rank,combine};
}
module.exports={reduce,map,certify};
