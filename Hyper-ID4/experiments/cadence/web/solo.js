"use strict";
const {rank,timer,weighted,score,settle}=require("./bulk.js");
const min=(a,b)=>a<b?a:b;
const clipped=(x,lo,hi)=>x<lo?lo:x>hi?hi:x;
function sequence(cost,cap,n,m,a,b,lo,hi){
  if(!n)return {value:0n,terms:0};
  if(!a||lo===hi)return {value:n*score(cost,cap,clipped(b/m,lo,hi)),terms:1};
  if(a<0n){b+=a*(n-1n);a=-a}
  const left=min(n,rank(lo*m,b,a)),right=min(n,rank(hi*m,b,a));
  const center=weighted(cost,cap,right-left,m,a,b+left*a);
  return {value:left*score(cost,cap,lo)+center+(n-right)*score(cost,cap,hi),
    terms:Number(!!left)+Number(left<right)+Number(right<n)};
}
function solo(c,s,start,end,event,cost){
  const i=s.enabled.indexOf(true);
  if(!s.packing||i<0||s.enabled.some((v,k)=>k!==i&&(v||s.q[k])))throw RangeError("expected one live lane");
  const dock=timer(c,start),feeds=c.lanes.map(l=>timer(l,start)),feed=feeds[i];
  const q=BigInt(s.q[i]),cap=BigInt(c.lanes[i].capacity);
  const {next:a,period:p}=feed,{next:b,period:d}=dock;
  const fast=p<=d,drift=d-p;
  const idle=BigInt(fast&&!q&&a>=b);
  const blocked=BigInt(!fast&&q===cap&&a<b);
  const y0=(q+1n+idle-blocked)*d+b-a-1n;
  const z0=(q+idle-blocked)*p+b-a-1n;
  function hit(){
    if(event==="shipped")return q?b:b+rank(a+1n,b,d)*d;
    if(event==="blocked"){
      if(!fast)return blocked?a:null;
      if(!drift&&y0<(cap+1n)*d)return null;
      return a+rank((cap+1n)*d,y0,drift)*p;
    }
    if(event!=="full")return null;
    if(!fast){
      if(cap>1n&&y0<cap*d)return null;
      if(q<cap||b<a)return a;
      return cap===1n||y0+drift>=cap*d?a+p:null;
    }
    if(q<cap){
      if(!drift&&y0<cap*d)return null;
      return a+rank(cap*d,y0,drift)*p;
    }
    let unpaired=b;
    if((b-a)%p===0n){
      if(d%p===0n)return null;
      unpaired+=d;
    }
    return a+rank(unpaired+1n,a,p)*p;
  }
  function project(arrivals,services,pair,ties){
    const feedLast=a+(arrivals-1n)*p,serviceLast=b+(services-1n)*d;
    const final=feedLast>=serviceLast?
      clipped((y0+drift*(arrivals-1n))/d,1n,cap):
      clipped((z0+drift*(services-1n))/p,0n,cap-1n);
    const shipped=fast?services-min(idle,services):q+arrivals-min(blocked,arrivals)-final;
    const y=sequence(cost,cap,arrivals,d,drift,y0,1n,cap);
    const z=sequence(cost,cap,services,p,drift,z0,0n,cap-1n);
    let terms=y.terms+z.terms+2,both=0n;
    let sums=score(cost,cap,q)-score(cost,cap,final)+2n*y.value+z.value;
    if(ties){
      const first=(a+pair.first*p-b)/d,stride=pair.stride*p/d;
      const overlap=sequence(cost,cap,ties,p,drift*stride,z0+drift*first,0n,cap-1n);
      sums-=overlap.value;
      terms+=overlap.terms;
      both=fast?ties-(a===b?idle:0n):min(ties,rank(y0-d+1n,-drift*pair.first,-drift*pair.stride));
    }
    return {final,shipped,both,sums,terms};
  }
  const at=hit(),stop=at!==null&&start+at<=end;
  return settle(c,s,start,stop?start+at:end,stop?[i]:null,cost,dock,feeds,i,project);
}
module.exports={solo,sequence};
