"use strict";
const radix=16n;
const min=(a,b)=>a<b?a:b;
const mod=(x,m)=>(x%m+m)%m;
function rank(end,offset,stride){
  return end<=offset?0n:(end-1n-offset)/stride+1n;
}
function floors(n,m,a,b){
  let total=0n;
  for(;;){
    if(a>=m){
      total+=a/m*(n-1n)*n/2n;
      a%=m;
    }
    if(b>=m){
      total+=b/m*n;
      b%=m;
    }
    const height=a*n+b;
    if(height<m)return total;
    n=height/m;
    b=height%m;
    [a,m]=[m,a];
  }
}
function intersection(feed,dock){
  const offset=dock.next-feed.next;
  let a=feed.period,b=dock.period,u=1n,v=0n;
  while(b){
    const k=a/b;
    [a,b]=[b,a%b];
    [u,v]=[v,u-k*v];
  }
  if(offset%a)return null;
  const stride=dock.period/a;
  return {first:mod(u*(offset/a),stride),stride};
}
function timer(c,start){
  const period=BigInt(c.period);
  return {period,next:period-(start+BigInt(c.phase))%period};
}
function score(cost,cap,q){
  let value=0n;
  for(let r=1n;r<=cap;r*=radix){
    value+=BigInt(cost.summary[Number(cap/r%radix)][Number(q/r%radix)]);
  }
  return value;
}
function weighted(cost,cap,n,m,a,b){
  if(!n)return 0n;
  let value=0n;
  for(let r=1n;r<=cap;r*=radix){
    const table=cost.summary[Number(cap/r%radix)];
    const scale=r*m,den=radix*scale,base=floors(n,den,a,b);
    value+=n*BigInt(table[0]);
    for(let j=1;j<table.length;j++){
      const change=table[j]-table[j-1];
      if(change){
        const count=floors(n,den,a,b+(radix-BigInt(j))*scale)-base;
        value+=BigInt(change)*count;
      }
    }
  }
  return value;
}
function quiet(cost,q,cap,feed,dock,arrivals,services,pair,ties,enabled){
  const p=feed.period,growth=enabled?min(cap-q,arrivals):0n,final=q+growth;
  const early=pair?rank(growth,pair.first,pair.stride):0n;
  const bias=dock.next-1n+p-feed.next;
  const visits=min(services,rank(growth*p,bias,dock.period));
  const constant=2n*(arrivals-growth)+(services-visits)-(ties-early);
  let terms=Number(!!constant),sums=constant*score(cost,cap,final);
  function add(n,m,a,b,sign=1n){
    if(!n)return;
    terms++;
    sums+=sign*weighted(cost,cap,n,m,a,b+q*m);
  }
  add(growth,1n,1n,0n);
  add(growth,1n,1n,1n);
  add(visits,p,dock.period,bias);
  if(early)add(early,1n,pair.stride,pair.first,-1n);
  return {final,shipped:0n,both:0n,sums,terms};
}
function settle(c,s,start,t,lanes,cost,dock,feeds,active=-1,project=null){
  const until=t-start+1n;
  const services=rank(until,dock.next,dock.period);
  if(s.packing)s.idle+=services;
  let bus=BigInt(s.bus)+services*(radix/2n),terms=0;
  let calls=services,clocks=services*BigInt(cost.signal);
  for(let i=0;i<feeds.length;i++){
    const feed=feeds[i],arrivals=rank(until,feed.next,feed.period);
    if(!services&&!arrivals)continue;
    const q=BigInt(s.q[i]),cap=BigInt(c.lanes[i].capacity);
    const pair=services&&arrivals?intersection(feed,dock):null;
    const ties=pair?rank(arrivals,pair.first,pair.stride):0n;
    const x=(i===active||active==="many"&&s.enabled[i])?project(arrivals,services,pair,ties,i)
      :quiet(cost,q,cap,feed,dock,arrivals,services,pair,ties,s.enabled[i]);
    const updates=arrivals+x.shipped-x.both;
    let width=0n,carry=0n;
    for(let r=1n;r<=cap;r*=radix){
      width++;
      carry+=x.final/(r*radix)-q/(r*radix);
    }
    terms+=x.terms;
    clocks+=services*BigInt(cost.dispatch)+x.shipped*BigInt(cost.selected);
    clocks+=arrivals*BigInt(cost.signal+cost.admit+cost.edge);
    clocks+=updates*width*BigInt(cost.adjust)-carry*BigInt(cost.flux)+x.sums;
    calls+=services*(1n+width)+arrivals*(3n+2n*width)+(updates-ties)*width;
    bus+=arrivals*BigInt(2*i+1);
    s.q[i]=Number(x.final);
    if(s.enabled[i])s.blocked[i]+=arrivals-x.shipped+q-x.final;
    if(x.shipped){
      s.shipped[i]+=x.shipped;
      s.turn=(i+1)%feeds.length;
      s.idle-=x.shipped;
    }
  }
  s.bus=Number(bus%radix);
  return {t,lanes,calls,clocks,terms};
}
function bulk(c,s,start,end,event,cost){
  if(s.packing&&(s.enabled.some(Boolean)||s.q.some(Boolean)))throw RangeError("active dispatch in bulk");
  const dock=timer(c,start),feeds=c.lanes.map(l=>timer(l,start));
  let t=end,lanes=null;
  if(event==="full"||event==="blocked"){
    for(let i=0;i<feeds.length;i++){
      if(!s.enabled[i])continue;
      const gap=c.lanes[i].capacity-s.q[i];
      if(!gap&&event==="full")continue;
      const at=start+feeds[i].next+feeds[i].period*BigInt(gap-Number(event==="full"));
      if(at>t)continue;
      if(at<t||lanes===null)lanes=[];
      t=at;
      lanes.push(i);
    }
  }
  return settle(c,s,start,t,lanes,cost,dock,feeds);
}
module.exports={bulk,rank,timer,weighted,score,settle,floors,intersection};
