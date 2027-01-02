"use strict";
const {charge}=require("../../helix/web/clock.js");
const {ideals}=require("../../axis/web/module.js");
const {ensure}=require("../../mosaic/web/schema.js");
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const order=x=>x&15?Math.log2(x&-x):4;
const mask=n=>Array(n).fill(4);
function derivatives(action){
  const {op,value}=action;
  let row=list(16,x=>((op==="xor"?x^value:op==="set"?value:x+value)-x)&15);
  const weights=[];
  while(row.some(Boolean)){
    weights.push(Math.min(...row.map(order)));
    row=row.map((x,i)=>(row[(i+1)&15]-x)&15);
    ensure(weights.length<=16,"unbounded difference");
  }
  return weights;
}
function kernel(plan,wires,budget){
  const {ports,spaces}=plan,n=ports.length;
  if(n<3||n>Math.floor(Math.log2(budget.space/(8*n))))return;
  const size=2**n;
  charge(budget,"space",size*8*n);
  const impact=spaces.map(c=>[c,...c.rest].map(ideals));
  const costs=ports.map(a=>ports.map(b=>b.at.reduce((v,k)=>Math.min(v,order(impact[a.index][k][b.digit])),4)));
  const weights=ports.map(a=>derivatives(wires[a.j].action));
  const values=ports.map((_,i)=>{
    const v=mask(size);
    v[1<<i]=weights[i][0]??4;
    return v;
  });
  let changed=true,passes=0;
  while(changed){
    passes++;
    changed=false;
    for(let j=0;j<n;j++){
      const d=weights[j].length-1;
      if(d<=0)continue;
      const bit=1<<j;
      charge(budget,"work",size*(n+2*d));
      const inputs=[];
      for(let u=1;u<size;u++)if(!(u&bit)){
        let a=4;
        for(let i=0;i<n;i++)a=Math.min(a,costs[i][j]+Math.min(values[i][u],values[i][u|bit]));
        if(a<4)inputs.push([u,a]);
      }
      const dp=list(d+1,()=>mask(size));
      dp[0][0]=0;
      for(let k=0;k<d;k++)for(let z=0;z<size;z++){
        const b=dp[k][z];
        if(b>=4)continue;
        charge(budget,"work",inputs.length*(d-k));
        for(const [u,a] of inputs)for(let m=1;k+m<=d;m++){
          const h=b+Math.max(0,a-order(m));
          if(h<dp[k+m][z|u])dp[k+m][z|u]=h;
        }
      }
      for(let z=1;z<size;z++)for(let k=1;k<=d;k++){
        const v=weights[j][k]+dp[k][z];
        if(v<values[j][z|bit]){
          if((z|bit)===size-1)return;
          values[j][z|bit]=v;
          changed=true;
        }
      }
    }
  }
  const factors=list(size,m=>Number(!m||values.some(v=>v[m]<4)));
  const active=factors.flatMap((v,m)=>v?[m]:[]);
  for(let b=1;b<size;b*=2)for(let m=0;m<size;m++)if(!(b&m))factors[m]=(factors[m]-factors[m+b])&15;
  const terms=factors.flatMap((factor,m)=>factor?[{ids:ports.flatMap(({j},i)=>m&(1<<i)?[j]:[]),factor}]:[]);
  ensure((terms.reduce((a,t)=>a+t.factor,0)&15)===1,"interaction weights");
  return {terms,costs,weights,values,active,passes};
}
module.exports={kernel,derivatives};
