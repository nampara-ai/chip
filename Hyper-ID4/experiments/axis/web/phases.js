"use strict";
const {charge}=require("../../helix/web/clock.js");
const mod=(x,m)=>(x%m+m)%m;
function gcd(a,b){
  while(b)[a,b]=[b,a%b];
  return a;
}
function solve(a,b,m){
  let x=1n,y=0n,r=a,s=m;
  while(s){
    const q=r/s;
    [r,s]=[s,r%s];
    [x,y]=[y,x-q*y];
  }
  if(b%r)return null;
  return {first:mod(b/r*x,m/r),step:m/r};
}
function schedule(home,src,w,s,budget){
  const windows=[],P=home.period,at=new Set();
  const n=Number(home.rounds);
  charge(budget,"work",(n+1)*(src.ops.length+1)*4);
  let left=1n;
  for(let j=1;j<=n;j++){
    const right=home.completion(BigInt(j))[0];
    if(left<right)windows.push([j-1,left,right]);
    left=right;
  }
  windows.push([0,left,P+1n]);
  const stride=BigInt(w.every),v=s.parts[w.from].pulses+BigInt(w.phase);
  const pre=src.at(src.head).pulses;
  for(let k=1n;k<=pre+src.pulses;k++){
    const t=src.arrival(k);
    if(k<=pre){
      if(!((k+v)%stride))at.add(Number(home.at(t).rounds%home.rounds));
      continue;
    }
    const pair=solve(src.pulses,-v-k,stride);
    if(!pair)continue;
    const first=t+pair.first*src.period,gap=gcd(P,pair.step*src.period);
    for(const [phase,l,r] of windows)if(l+mod(first-l,gap)<r)at.add(phase);
  }
  return [...at].sort((a,b)=>a-b);
}
function transitions(home){
  if(home.head||home.rounds<=1n)return [Array.from(new Set(home.ops.map(o=>o.matrix)),m=>[0,m])];
  return home.ops.map((op,j)=>[[(j+1)%home.ops.length,op.matrix]]);
}
module.exports={schedule,transitions,solve,gcd};
