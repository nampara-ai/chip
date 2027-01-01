"use strict";
const {rank,timer,floors,score,intersection,settle}=require("./bulk.js");
const {sequence}=require("./solo.js");
const mod=(a,b)=>(a%b+b)%b;
const min=(a,b)=>a<b?a:b;
function rotate(c,s,start,end,event,cost){
  const n=s.q.length,order=[];
  if(!s.packing)return null;
  for(let j=0;j<n;j++){
    const i=(s.turn+j)%n;
    if(s.enabled[i])order.push(i);
    else if(s.q[i])return null;
  }
  if(order.length<2)return null;
  const dock=timer(c,start),feeds=c.lanes.map(l=>timer(l,start));
  const {next:b,period:d}=dock,k=d*BigInt(order.length),profiles=Array(n);
  let t=end,lanes=null;
  function accept(i,x){
    if(start+x>t)return;
    if(start+x<t||!lanes)lanes=[];
    t=start+x;lanes.push(i);
  }
  for(const [u,i] of order.entries()){
    const {period:p,next:a}=feeds[i],first=b+BigInt(u)*d;
    const cap=BigInt(c.lanes[i].capacity),q=BigInt(s.q[i]),slope=k-p;
    const early=BigInt(p>k&&q===cap&&a<first);
    const y=(q+1n-early)*k+first-a-1n;
    const z=(q-early)*p+first-a-1n;
    const visits=rank(end-start+1n,first,k);
    if(visits&&z+min(0n,(visits-1n)*slope)<0n)return null;
    profiles[i]={p,a,first,cap,q,slope,early,y,u};
    if(event==="shipped")accept(i,first);
    if(event==="blocked"){
      if(early||y>=(cap+1n)*k)accept(i,a);
      else if(slope>0n)accept(i,a+p*rank((cap+1n)*k,y,slope));
    }
    if(event==="full"){
      if(q<cap){
        if(y>=cap*k)accept(i,a);
        else if(slope>0n)accept(i,a+p*rank(cap*k,y,slope));
      }else if(slope>=0n){
        let departure=first;
        if((first-a)%p===0n){
          if(k%p===0n)continue;
          departure+=k;
        }
        accept(i,a+p*rank(departure+1n,a,p));
      }else{
        let j=rank(first+1n,a,p);
        if((a+p*j-first)%k===0n){
          if(p%k===0n)continue;
          j++;
        }
        if(y+j*slope>=cap*k)accept(i,a+p*j);
      }
    }
  }
  const span=t-start;
  function project(arrivals,services,pair,ties,i){
    const {p,a,first,cap,q,slope,early,y,u}=profiles[i];
    const shipped=rank(span+1n,first,k);
    const aligned=intersection(feeds[i],{next:first,period:k});
    const both=aligned?rank(arrivals,aligned.first,aligned.stride):0n;
    const missing=shipped&&first+(shipped-1n)*k>a+(arrivals-1n)*p;
    const final=min(q+arrivals-shipped-min(early,arrivals),cap-BigInt(!!missing));
    const feed=sequence(cost,cap,arrivals,k,slope,y,1n,cap);
    let terms=feed.terms+2;
    let sums=score(cost,cap,q)-score(cost,cap,final)+2n*feed.value;
    if(ties){
      const overlap=sequence(cost,cap,ties,k,slope*pair.stride,y+pair.first*slope,1n,cap);
      sums-=overlap.value;terms+=overlap.terms;
    }
    const change=score(cost,cap,cap-1n)-score(cost,cap,cap);
    for(let r=0;r<order.length;r++){
      const offset=b+BigInt(r)*d,count=rank(span+1n,offset,k);
      if(!count)continue;
      const base=(q+1n-early-BigInt(r>=u))*p+offset-a;
      const visits=sequence(cost,cap,count,p,slope,base,0n,cap);
      sums+=visits.value;terms+=visits.terms;
      if(early&&offset<a)sums-=change;
      if(slope<0n||!change)continue;
      const lag=mod(offset-first,k);
      if(lag>=p-1n)continue;
      if(!slope&&base<cap*p)continue;
      let j=slope?rank(cap*p,base,slope):0n;
      if(r<u&&!j)j++;
      if(j>=count)continue;
      const m=count-j,v=mod(offset-a+j*k,p);
      const low=floors(m,p,k%p,v+p-1n-lag)-floors(m,p,k%p,v);
      sums+=low*change;terms+=2;
    }
    return {final,shipped,both,sums,terms};
  }
  if(lanes)lanes.sort((x,y)=>x-y);
  const out=settle(c,s,start,t,lanes,cost,dock,feeds,"many",project);
  const total=rank(span+1n,b,d);
  if(total)s.turn=(order[Number((total-1n)%BigInt(order.length))]+1)%n;
  return out;
}
module.exports={rotate};
