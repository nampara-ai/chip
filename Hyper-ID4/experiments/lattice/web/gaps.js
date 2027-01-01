"use strict";
const {charge}=require("../../helix/web/clock.js");
function gaps(home,width,total,budget){
  const rows=home.ops.map(op=>op.matrix);
  const size=rows.length,lap=Number(home.rounds),pre=size-lap;
  const d=width+1,cost=d*d*d;
  const memo=[];
  function join(a,b){
    if(!a)return b;
    if(!b)return a;
    return b.map(r=>Array.from({length:d},(_,j)=>{
      let x=j===width?r[width]:0;
      for(let k=0;k<width;k++)x+=r[k]*a[k][j];
      return x&15;
    }));
  }
  function build(l,r){
    if(l>=r)return null;
    if(l+1===r)return rows[l];
    const m=(l+r)>>>1;
    return memo[m]=join(build(l,m),build(m,r));
  }
  function interval(a,b,l=0,r=size){
    if(a>=b||r<=a||b<=l)return null;
    const m=(l+r)>>>1;
    if(a<=l&&r<=b)return r-l===1?rows[l]:memo[m];
    return join(interval(a,b,l,m),interval(a,b,m,r));
  }
  charge(budget,"work",cost*size);
  build(0,size);
  const p=BigInt(pre),n=BigInt(lap),powers=[];
  if(n&&total>p){
    const bits=((total-p)/n).toString(2).length;
    charge(budget,"work",cost*(bits+2*Math.ceil(Math.log2(size+1))));
    powers.push(interval(pre,size));
    while(powers.length<bits)powers.push(join(powers.at(-1),powers.at(-1)));
  }
  function range(a,b,account){
    if(a>=b)return null;
    if(account)charge(budget,"work",cost*(6*Math.ceil(Math.log2(size+1))+(b-a).toString(2).length));
    let m=null;
    if(a<p){
      m=interval(Number(a),Number(b<p?b:p));
      if(b<=p)return m;
      a=p;
    }
    const offset=(a-p)%n;
    if(offset){
      const span=n-offset>b-a?b-a:n-offset;
      m=join(m,interval(pre+Number(offset),pre+Number(offset+span)));
      a+=span;
    }
    for(let i=0,k=(b-a)/n;k;k>>=1n,i++)if(k&1n)m=join(m,powers[i]);
    return join(m,interval(pre,pre+Number((b-a)%n)));
  }
  return range;
}
module.exports={gaps};
