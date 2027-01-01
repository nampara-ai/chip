"use strict";
const {timer,rank,floors,score,settle}=require("./bulk.js");
const min=(a,b)=>a<b?a:b;
function countClose(x,y,span,d){
  const a=x.next,b=y.next,p=x.period,r=y.period;
  const n=rank(span+1n,a,p),m=rank(span+1n,b,r);
  if(!n||!m)return 0n;
  function bound(offset){
    const z=a+offset-b+r;
    const left=min(n,rank(0n,z,p)),right=min(n,rank(m*r,z,p));
    return m*(n-right)+(left<right?floors(right-left,r,p,z+left*p):0n);
  }
  return bound(d-1n)-bound(-d);
}
function separate(x,y,b,d,span){
  if(x.period%d||y.period%d)return !countClose(x,y,span,d);
  let p=x.period/d,r=y.period/d;
  while(r)[p,r]=[r,p%r];
  const bucket=l=>(l.next+d-b)/d;
  if((bucket(x)-bucket(y))%p)return true;
  return !countClose(x,y,span,d);
}
function sparse(c,s,start,end,event,cost){
  if(!s.packing)return null;
  const dock=timer(c,start),feeds=c.lanes.map(l=>timer(l,start));
  const {next:b,period:d}=dock,live=[];
  let pending=-1;
  for(const [i,q] of s.q.entries()){
    if(q){
      if(q!==1||pending!==-1||!s.enabled[i])return null;
      pending=i;
    }
    if(s.enabled[i])live.push(i);
  }
  if(live.length<2)return null;
  const after=x=>b+d*rank(x+1n,b,d);
  let span=end-start,lanes=null;
  for(const [u,i] of live.entries()){
    const l=feeds[i];
    if(l.period<=d||pending>=0&&(l.next<b||pending===i&&l.next===b))return null;
    for(let j=0;j<u;j++)if(!separate(l,feeds[live[j]],b,d,end-start))return null;
    let at;
    if(event==="shipped")at=i===pending?b:after(l.next);
    else if(event==="full"&&c.lanes[i].capacity===1)at=l.next;
    else continue;
    if(at>span)continue;
    if(at<span||!lanes)lanes=[];
    lanes.push(i);span=at;
  }
  let last=0n,turn=s.turn;
  function project(arrivals,services,pair,ties,i){
    const {next:a,period:p}=feeds[i];
    const used=services?rank(b+(services-1n)*d,a,p):0n;
    const shipped=used+BigInt(services>0n&&pending===i);
    const final=BigInt(s.q[i])+arrivals-shipped;
    if(shipped){
      const tick=used?after(a+(used-1n)*p):b;
      if(tick>last){last=tick;turn=(i+1)%s.q.length}
    }
    const cap=BigInt(c.lanes[i].capacity);
    const sums=(services-shipped+arrivals-ties)*score(cost,cap,0n)+(shipped+arrivals)*score(cost,cap,1n);
    return {shipped,final,both:0n,sums,terms:2};
  }
  const out=settle(c,s,start,start+span,lanes,cost,dock,feeds,"many",project);
  s.turn=turn;
  return out;
}
module.exports={sparse,countClose};
