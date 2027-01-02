"use strict";
const {ensure}=require("../../mosaic/web/schema.js");
const {powers}=require("../../helix/web/fiber.js");
const {eye,mul,power,gcd}=require("../../invariant/web/floors.js");
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
function apply(A,x,b){
  const y=Array(x.length);
  for(let i=0;i<y.length;i++){
    const r=A[i];
    let t=b?b[i]:0;
    for(let j=0;j<x.length;j++)t+=r[j]*x[j];
    y[i]=t&15;
  }
  return y;
}
function repeat(x,n,space,M,advance){
  if(!n)return x;
  const seen=new Map(),path=[];
  while(BigInt(path.length)<n){
    const k=space.key(x),a=seen.get(k);
    if(a!==undefined){
      const d=path.length-a,C=BigInt(d),u=n-BigInt(a),q=u/C,r=Number(u%C);
      const P=power(M,C),v=apply(P,path[a]);
      const run=powers(P.map((row,j)=>row.concat((x[j]-v[j])&15)));
      const y=run(path[a],q);
      const z=y.map((w,j)=>(w-path[a][j])&15);
      return apply(power(M,BigInt(r)),z,path[a+r]);
    }
    ensure(path.length<space.size,"observation bound");
    seen.set(k,path.length);
    path.push(x);
    x=advance(x);
  }
  return x;
}
function then(a,b){
  if(!a)return b;
  if(!b)return a;
  const k=a.next.length;
  const v=Array(k),next=Array(k);
  for(let i=0;i<k;i++){
    const j=a.next[i];
    next[i]=b.next[j];
    v[i]=apply(b.M,a.v[i],b.v[j]);
  }
  return {M:mul(b.M,a.M),v,next};
}
function copies(g,n){
  let p;
  while(n){
    if(n&1n)p=then(p,g);
    if(n>>=1n)g=then(g,g);
  }
  return p;
}
function word(n,m,a,b,H,V){
  if(!n)return;
  if(a>=m){H=then(H,copies(V,a/m));a%=m}
  const r=(a*n+b)/m;
  if(!r)return copies(H,n);
  const s=m-b+a-1n,first=s/a,last=(m*r-b+a-1n)/a;
  const mid=word(r-1n,a,m,s%a,V,H);
  return then(then(then(copies(H,first),mid),V),copies(H,n-last));
}
function periodic(row,age,edges,first,stride,space,grid=[edges]){
  const D=BigInt(row.delay),w=row.matrix.length,A=row.matrix.map(r=>r.slice(0,w)),c=row.matrix.map(r=>r[w]);
  const applyRows=powers(row.matrix),phase=BigInt(grid.length),base=D/gcd(D,stride);
  const blocks=base/gcd(base,phase)*phase;
  const offset=BigInt(age)+first,pre=offset/D,b=offset%D;
  const V={M:A,v:[],next:[]},H={M:eye(w),v:[],next:[]};
  for(let i=0;i<grid.length;i++)for(let k=0;k<space.size;k++){
    const x=space.represent(k),y=x.slice();
    ensure(space.key(x)===k,"representative");
    for(const {op,digit:j,value} of grid[i]){
      y[j]=op==="xor"?y[j]^value:op==="set"?value:(y[j]+value)&15;
    }
    H.v.push(y.map((t,i)=>(t-x[i])&15));
    H.next.push(space.key(y)+(i+1)%grid.length*space.size);
    V.v.push(c);
    V.next.push(space.key(apply(A,x,c))+i*space.size);
  }
  const summary=n=>word(n,D,stride,b,H,V);
  const step=(g,x,i=0)=>g?apply(g.M,x,g.v[i*space.size+space.key(x)]):x;
  const lap=summary(blocks);
  return function advance(x,t){
    const total=(BigInt(age)+t)/D;
    if(t<first)return applyRows(x,total);
    const n=(t-first)/stride;
    let z=applyRows(x,pre);
    z=repeat(z,n/blocks,space,lap.M,u=>step(lap,u));
    z=step(summary(n%blocks),z);
    z=step(H,z,Number(n%phase));
    return applyRows(z,total-(offset+n*stride)/D);
  };
}
module.exports={repeat,periodic,apply,word,then};
