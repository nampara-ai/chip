"use strict";
const nat=x=>{
  if(typeof x==="bigint"&&x>=0n)return x;
  if(Number.isSafeInteger(x)&&x>=0)return BigInt(x);
  throw RangeError("clock must be a nonnegative integer");
};
function rate(costs){
  let p=costs.reduce((s,c)=>s+c,0n),d=BigInt(costs.length),a=p,b=d;
  while(b)[a,b]=[b,a%b];
  return [p/a,d/a];
}
function graph(size,edges,p,d){
  p=nat(p);d=nat(d);
  if(!d||p<d||!Number.isSafeInteger(size)||size<1||size>65536)throw RangeError("rate or size");
  const links=Array.from({length:size},()=>[]),phase=Array(size);
  for(const [u,v,c] of edges){
    const cost=nat(c);
    if(!cost||![u,v].every(i=>Number.isInteger(i)&&i>=0&&i<size))throw RangeError("invalid edge");
    const delta=d*cost-p;
    links[u].push([v,delta]);links[v].push([u,-delta]);
  }
  let width=0n;
  for(let root=0;root<size;root++){
    if(phase[root]!==undefined)continue;
    phase[root]=0n;
    const queue=[root];
    let least=0n;
    for(const u of queue)for(const [v,delta] of links[u]){
      const h=phase[u]+delta;
      if(phase[v]===undefined){
        phase[v]=h;
        if(h<least)least=h;
        queue.push(v);
      }else if(phase[v]!==h)return null;
    }
    for(const u of queue){
      phase[u]-=least;
      if(phase[u]>width)width=phase[u];
    }
  }
  return {p,d,phase,width,direct:width<d};
}
function periodic(input){
  const costs=Array.from(input,nat);
  if(!costs.length||costs.some(c=>!c))throw RangeError("empty or zero cost cycle");
  const [p,d]=rate(costs),len=costs.length,L=BigInt(len);
  const law=graph(len,costs.map((c,i)=>[i,(i+1)%len,c]),p,d);
  const prefix=[0n];
  for(const c of [...costs,...costs])prefix.push(prefix.at(-1)+c);
  function check(q){
    if(!Number.isInteger(q)||q<0||q>=len)throw RangeError("phase");
  }
  function elapsed(q,n){
    check(q);n=nat(n);
    return n/L*prefix[len]+prefix[q+Number(n%L)]-prefix[q];
  }
  function decode(q,t){
    check(q);
    const z=nat(t)*d+law.phase[q],top=z/p;
    if(law.direct)return {n:top,probes:0};
    let lo=z<law.width?0n:(z-law.width)/p,hi=top+1n,probes=0;
    while(lo+1n<hi){
      const mid=(lo+hi)>>1n;
      if(elapsed(q,mid)<=t)lo=mid;else hi=mid;
      probes++;
    }
    return {n:lo,probes};
  }
  return {elapsed,decode,law:structuredClone(law)};
}
module.exports={graph,periodic,nat};
