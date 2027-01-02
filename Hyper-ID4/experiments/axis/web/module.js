"use strict";
const {ensure}=require("../../mosaic/web/schema.js");
const {charge}=require("../../helix/web/clock.js");
const vec=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const unit=(n,j)=>vec(n,i=>+(i===j));
const eye=n=>vec(n,i=>unit(n,i));
const product=(A,x)=>A.map(r=>x.reduce((a,y,j)=>a+r[j]*y,0)&15);
const divisor=x=>x?(x&-x):16;
function smith(width,columns){
  const Q=eye(width),inverse=eye(width),diag=vec(width,()=>16);
  const B=vec(width,i=>columns.map(c=>c[i]));
  function scale(r,s){for(let j=0;j<r.length;j++)r[j]=(r[j]*s)&15}
  function subtract(r,s,t){for(let j=0;j<r.length;j++)r[j]=(r[j]-s[j]*t)&15}
  for(let k=0;k<width;k++){
    let p=16,a,b;
    for(let i=k;i<width;i++)for(let j=k;j<columns.length;j++){
      const v=divisor(B[i][j]);
      if(v<p){a=i;b=j;p=v}
    }
    if(p===16)break;
    diag[k]=p;
    for(const M of [Q,B])[M[a],M[k]]=[M[k],M[a]];
    for(const row of inverse)[row[a],row[k]]=[row[k],row[a]];
    for(const row of B)[row[b],row[k]]=[row[k],row[b]];
    const u=B[k][k]/p;
    let v=1;
    while((v*u&15)!==1)v+=2;
    scale(B[k],v);scale(Q[k],v);
    for(const row of inverse)row[k]=row[k]*u&15;
    for(let i=k+1;i<width;i++){
      const t=B[i][k]/p;
      subtract(B[i],B[k],t);subtract(Q[i],Q[k],t);
      for(const row of inverse)row[k]=(row[k]+row[i]*t)&15;
    }
    for(let j=k+1;j<columns.length;j++)B[k][j]=0;
  }
  return {Q,inverse,diag};
}
function inside(space,x){
  return product(space.Q,x).every((v,i)=>v%space.diag[i]===0);
}
function generators({inverse,diag}){
  return diag.flatMap((p,j)=>p===16?[]:[inverse.map(row=>row[j]*p&15)]);
}
function check(spaces,digit,at,arcs){
  const w=spaces[0].diag.length;
  for(const k of at)ensure(inside(spaces[k],unit(w,digit)),"missing impulse");
  for(const [k,space] of spaces.entries()){
    const {diag,Q,inverse}=space;
    for(let j=0;j<w;j++){
      ensure([1,2,4,8,16].includes(diag[j]),"invalid ideal");
      for(let i=0;i<w;i++){
        let s=0;
        for(let h=0;h<w;h++)s+=Q[i][h]*inverse[h][j];
        ensure((s&15)===+(i===j),"bad coordinate inverse");
      }
      if(diag[j]===16)continue;
      for(const [to,M] of arcs[k]){
        const dest=spaces[to];
        for(let i=0;i<w;i++){
          let coefficient=0;
          for(let h=0;h<w;h++){
            let row=0;
            for(let l=0;l<w;l++)row+=M[h][l]*inverse[l][j];
            coefficient+=dest.Q[i][h]*row;
          }
          ensure((coefficient*diag[j])%dest.diag[i]===0,"open module");
        }
      }
    }
  }
}
function closure(w,digit,at,arcs,budget){
  const d=w+1;
  charge(budget,"space",arcs.length*(2*d*d+d));
  charge(budget,"work",arcs.length*d**3);
  const spaces=arcs.map(()=>smith(w,[])),queue=[];
  function insert(k,v){
    charge(budget,"work",d*d);
    if(inside(spaces[k],v))return;
    charge(budget,"work",4*d**3);
    charge(budget,"space",d);
    spaces[k]=smith(w,[...generators(spaces[k]),v]);
    queue.push([k,v]);
  }
  for(const k of at)insert(k,unit(w,digit));
  for(const [k,v] of queue)for(const [to,M] of arcs[k]){
    charge(budget,"work",d*d);
    insert(to,product(M,v));
  }
  ensure(queue.length<=4*w*arcs.length,"module growth");
  const edges=arcs.reduce((n,a)=>n+a.length,0);
  charge(budget,"work",edges*d**4+arcs.length*d**3);
  check(spaces,digit,at,arcs);
  return {digit,at,growth:queue.length,...spaces[0],rest:spaces.slice(1)};
}
function ideals(space){
  return space.inverse.map(r=>r.reduce((p,y,i)=>Math.min(p,divisor(y*space.diag[i]&15)),16));
}
module.exports={smith,inside,generators,check,closure,ideals};
