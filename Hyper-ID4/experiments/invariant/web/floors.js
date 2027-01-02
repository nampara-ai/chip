"use strict";
const {ensure}=require("../../mosaic/web/schema.js");
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const eye=n=>list(n,i=>list(n,j=>+(i===j)));
const gcd=(a,b)=>b?gcd(b,a%b):a;
const orders=[];
function order(d){
  if(orders[d])return orders[d];
  let q=16n<<BigInt(Math.ceil(Math.log2(d)));
  for(let i=1;i<=d;i++){
    const m=(1n<<BigInt(i))-1n;
    q=q/gcd(q,m)*m;
  }
  return orders[d]=q;
}
function mul(A,B){
  const n=A.length,C=Array(n);
  for(let i=0;i<n;i++){
    const row=C[i]=Array(n).fill(0);
    for(let k=0;k<n;k++){
      const a=A[i][k];
      if(!a)continue;
      const b=B[k];
      for(let j=0;j<n;j++)row[j]+=a*b[j];
    }
    for(let j=0;j<n;j++)row[j]&=15;
  }
  return C;
}
function power(A,n){
  const d=A.length,warm=BigInt(4*d);
  if(n>0xffffffffn)n=warm+(n-warm)%order(d);
  let out;
  while(n){
    if(n&1n)out=out?mul(out,A):A;
    if(n>>=1n)A=mul(A,A);
  }
  return out??eye(d);
}
function small(n,m,a,b){
  let answer=0;
  for(;;){
    if(a>=m){answer+=n*(n-1)/2*Math.floor(a/m);a%=m}
    if(b>=m){answer+=n*Math.floor(b/m);b%=m}
    const y=a*n+b;
    if(y<m)return answer&15;
    n=Math.floor(y/m);b=y%m;
    const old=m;m=a;a=old;
  }
}
function floors(n,m,a,b){
  if(!n)return 0;
  if(b<0n){
    const skip=(a-1n-b)/a;
    if(skip>=n)return 0;
    n-=skip;b+=skip*a;
  }
  n%=32n*m;
  if(m<=32768n&&a<=32768n&&b<=65536n)return small(Number(n),Number(m),Number(a),Number(b));
  let answer=0n;
  for(;;){
    if(a>=m){answer+=n*(n-1n)/2n*(a/m);a%=m}
    if(b>=m){answer+=n*(b/m);b%=m}
    const y=a*n+b;
    if(y<m)return Number(answer&15n);
    n=y/m;b=y%m;
    const old=m;m=a;a=old;
  }
}
function word(n,m,a,b,H,V){
  if(!n)return eye(H.length);
  if(a>=m){H=mul(power(V,a/m),H);a%=m}
  const r=(a*n+b)/m;
  if(!r)return power(H,n);
  const start=m-b+a-1n,first=start/a,last=(m*r-b+a-1n)/a;
  const middle=word(r-1n,a,m,start%a,V,H);
  return mul(power(H,n-last),mul(V,mul(middle,power(H,first))));
}
function weighted(A,v,n,m,a,b){
  const w=v.length;
  if(b<0n){
    const skip=(a-1n-b)/a;
    if(skip>=n)return Array(w).fill(0);
    n-=skip;b+=skip*a;
  }
  const H=eye(w+2),V=eye(w+2);
  for(let i=0;i<w;i++)H[i]=A[i].concat(v[i],0);
  V[w][w+1]=1;
  const c=Number((b/m)&15n),B=word(n,m,a,b%m,H,V);
  return list(w,i=>(B[i][w]*c+B[i][w+1])&15);
}
function rank(M){
  const p=[];
  for(const row of M){
    let x=row.reduce((v,a,j)=>v|((a&1)<<j),0);
    while(x){
      const j=31-Math.clz32(x);
      if(!p[j]){p[j]=x;break}
      x^=p[j];
    }
  }
  return p.filter(Boolean).length;
}
function stable(A){
  const q=order(A.length),P=power(A,q);
  ensure(mul(P,P).every((r,i)=>r.every((x,j)=>x===P[i][j])),"projection");
  return {P,rank:rank(P)};
}
module.exports={eye,gcd,mul,power,floors,weighted,stable};
