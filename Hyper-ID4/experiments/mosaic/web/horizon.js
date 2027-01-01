"use strict";
const Cadence=require("../../cadence/web/cadence.js");
const {timer,rank,floors,score,settle,bulk}=require("../../cadence/web/bulk.js");
const {countClose}=require("../../cadence/web/sparse.js");
const {rotate}=require("../../cadence/web/rotate.js");
const {solo}=require("../../cadence/web/solo.js");
const {cost}=require("../../cadence/web/library.js").load();
const limit=1n<<4096n,maxClasses=64n,maxPrefixes=32;
const min=(a,b)=>a<b?a:b;
const max=(a,b)=>a>b?a:b;
const gcd=(a,b)=>{while(b)[a,b]=[b,a%b];return a};
const mod=(a,b)=>(a%b+b)%b;
const slot=(x,b,d)=>b+d*((x+d-b)/d);
const last=(x,t)=>x.next+x.period*(rank(t+1n,x.next,x.period)-1n);
function demand(v){
  if(!v)throw RangeError("invalid horizon proof");
}
function input(c,s,start,dt){
  for(const v of [start,dt])demand(typeof v==="bigint"&&v>=0n&&v<limit);
  demand(start+dt<limit);
  const plan=Cadence.create([c]);
  const cell=plan.advance({t:start,cells:[s]},0n).state.cells[0];
  return {plan,cell,c:plan.config[0]};
}
function context(c,s,start){
  const {next:b,period:d}=timer(c,start),feeds=c.lanes.map(l=>timer(l,start));
  const order=s.q.map((_,i)=>(i+s.turn)%s.q.length).filter(i=>s.enabled[i]);
  const stock=s.q.reduce((a,v)=>a+v,0);
  const stranded=s.q.some((v,i)=>v&&!s.enabled[i]);
  const sparse=order.length>=2&&!stranded&&stock<=1&&order.every(i=>
    feeds[i].period>d&&(!stock||feeds[i].next>=b+BigInt(s.q[i])));
  let kind;
  if(!s.packing||!stock&&!order.length)kind="bulk";
  else if(stranded)kind="fallback";
  else if(order.length===1)kind="solo";
  else kind=sparse?"sparse":"rotation";
  return {kind,b,d,feeds,order};
}
function first(n,any){
  let lo=0n,hi=n;
  while(hi-lo>1n){
    const mid=(lo+hi)/2n;
    if(any(mid))hi=mid;
    else lo=mid;
  }
  return hi;
}
function pair(A,B,b,d,end){
  end=b+d*(rank(end+1n,b,d)-1n);
  const classes=d/gcd(A.period,d);
  if(end<b||!countClose(A,B,end-1n,d))return null;
  if(classes>maxClasses){
    const z=first(min(end-1n,A.period*B.period+d),t=>countClose(A,B,t,d));
    const x=last(A,z),y=last(B,z),at=slot(z,b,d);
    return {at,x,y,edge:slot(min(x,y),b,d)===at?"conflict":"candidate"};
  }
  if(A.next<b&&B.next<b)return {at:b,x:A.next,y:B.next,edge:"conflict"};
  const step=A.period*classes,r=B.period,orbit=r/gcd(r,step);
  let found=null;
  for(let i=0n;i<classes;i++){
    const x=A.next+i*A.period;
    if(x>=end)break;
    let t=slot(x,b,d);
    if(t===b)t+=step;
    if(t>end)continue;
    const v=mod(t-1n-B.next,r);
    if(v>=d){
      const n=min(orbit,(end-t)/step+1n);
      const any=m=>m+floors(m,r,step,v)-floors(m,r,step,v+r-d);
      if(!any(n))continue;
      t+=(first(n,any)-1n)*step;
    }
    found={at:t,x:last(A,t-1n),y:last(B,t-1n),edge:"conflict"};
    end=t-1n;
  }
  return found;
}
function propose(c,s,dt,{kind,b,d,feeds,order}){
  let proof={kind,edge:"end",span:dt};
  if(kind==="fallback")return {kind,edge:"unsupported",span:0n};
  if(kind==="rotation"){
    const k=d*BigInt(order.length);
    for(const [j,lane] of order.entries()){
      const firstVisit=b+BigInt(j)*d,{period:p,next:a}=feeds[lane];
      const q=BigInt(s.q[lane]),early=BigInt(p>k&&s.q[lane]===c.lanes[lane].capacity&&a<firstVisit);
      const z=(q-early)*p+firstVisit-a-1n;
      if(z>=0n&&p<=k)continue;
      const at=firstVisit+(z<0n?0n:(z/(p-k)+1n)*k);
      if(at<=proof.span)proof={kind,edge:"shortage",lane,at,span:at-1n};
    }
  }
  if(kind==="sparse"){
    const lanes=order.slice().sort((i,j)=>Number(gcd(feeds[j].period,d)-gcd(feeds[i].period,d)));
    for(let j=1;j<lanes.length;j++)for(let i=0;i<j;i++){
      const lane=lanes[i],other=lanes[j];
      const witness=pair(feeds[lane],feeds[other],b,d,proof.span);
      if(witness)proof={kind,...witness,lane,other,span:witness.at-1n};
    }
  }
  return proof;
}
function separate(A,B,b,d,until){
  if(until<b)return true;
  if(A.next<b&&B.next<b)return false;
  if(gcd(B.period,d)>gcd(A.period,d))[A,B]=[B,A];
  const classes=d/gcd(A.period,d);
  if(classes>maxClasses)return countClose(A,B,until-1n,d)===0n;
  const step=A.period*classes,r=B.period;
  for(let j=0n;j<classes;j++){
    const x=A.next+j*A.period;
    if(x>=until)break;
    let t=b+rank(x+1n,b,d)*d;
    if(t===b)t+=step;
    if(t>until)continue;
    const n=(until-t)/step+1n,offset=t-1n+r-B.next;
    if(floors(n,r,step,offset)!==floors(n,r,step,offset-d))return false;
  }
  return true;
}
function verify(c,s,dt,{kind,b,d,feeds,order},claim){
  demand(claim&&Object.getPrototypeOf(claim)===Object.prototype);
  const {edge,span,lane,other,x,y,at}=claim;
  demand(claim.kind===kind&&typeof span==="bigint"&&span>=0n&&span<=dt);
  const keys=["kind","span","edge"];
  if(kind==="fallback")demand(edge==="unsupported"&&!span);
  else if(edge==="end")demand(span===dt);
  else{
    demand(at===span+1n&&at<=dt&&order.includes(lane));
    keys.push("lane","at");
    if(kind==="sparse"){
      keys.push("other","x","y");
      demand(other!==lane&&order.includes(other));
      const A=feeds[lane],B=feeds[other];
      demand(x>0n&&y>0n&&last(A,x)===x&&last(B,y)===y);
      const sx=b+d*rank(x+1n,b,d),sy=b+d*rank(y+1n,b,d);
      if(edge==="conflict")demand(at===sx&&at===sy);
      else demand(edge==="candidate"&&sx!==sy&&max(sx,sy)===at&&x-y<d&&y-x<d&&
        min(d/gcd(d,A.period),d/gcd(d,B.period))>maxClasses&&
        !countClose(A,B,max(x,y)-1n,d));
    }else demand(kind==="rotation"&&edge==="shortage");
  }
  demand(Reflect.ownKeys(claim).length===keys.length&&keys.every(k=>Object.hasOwn(claim,k)));
  if(kind==="sparse"){
    const until=b+d*(rank(span+1n,b,d)-1n);
    for(let j=1;j<order.length;j++)for(let i=0;i<j;i++)
      demand(separate(feeds[order[i]],feeds[order[j]],b,d,until));
  }
  if(kind==="rotation"){
    const k=d*BigInt(order.length);
    for(const [j,i] of order.entries()){
      const f=b+BigInt(j)*d,{period:p,next:a}=feeds[i];
      const stock=BigInt(s.q[i]),cap=BigInt(c.lanes[i].capacity);
      const initial=min(cap,stock+rank(f,a,p)),visits=rank(span+1n,f,k);
      const available=n=>initial+rank(f+n*k,a,p)-rank(f,a,p)>n;
      if(visits)demand(initial>0n&&(p<=k||available(visits-1n)));
      if(edge==="shortage"&&i===lane)demand(at===f+visits*k&&!available(visits));
    }
  }
  return claim;
}
function discover(config,s,start,dt){
  const {c,cell}=input(config,s,start,dt);
  return propose(c,cell,dt,context(c,cell,start));
}
function check(config,s,start,dt,claim){
  const {c,cell}=input(config,s,start,dt);
  return verify(c,cell,dt,context(c,cell,start),claim);
}
function sparse(c,s,start,span,event,{b,d,feeds,order}){
  let lanes=null;
  for(const i of order){
    const next=feeds[i].next;
    let t;
    if(event==="shipped")t=s.q[i]?b:slot(next,b,d);
    else if(event==="full"&&c.lanes[i].capacity===1)t=next;
    else continue;
    if(t>span)continue;
    if(t<span||!lanes)lanes=[];
    span=t;
    lanes.push(i);
  }
  if(lanes)lanes.sort((a,b)=>a-b);
  let latest=0n,turn=s.turn;
  function project(arrivals,services,pair,ties,i){
    const {next:a,period:p}=feeds[i],q=BigInt(s.q[i]),cap=BigInt(c.lanes[i].capacity);
    const used=services?rank(b+(services-1n)*d,a,p):0n;
    const shipped=services?used+q:0n;
    if(shipped){
      const t=used?slot(a+(used-1n)*p,b,d):b;
      if(t>latest){latest=t;turn=(i+1)%s.q.length}
    }
    const sums=(services-shipped+arrivals-ties)*score(cost,cap,0n)+(shipped+arrivals)*score(cost,cap,1n);
    return {shipped,final:q+arrivals-shipped,both:0n,sums,terms:2};
  }
  const out=settle(c,s,start,start+span,lanes,cost,{next:b,period:d},feeds,"many",project);
  s.turn=turn;
  return out;
}
function coordinate(config,s,start,dt,event=null){
  demand([null,"full","blocked","shipped"].includes(event));
  const {plan,c,cell}=input(config,s,start,dt);
  const work={blocks:0,windows:0,records:0,repeatedCellTicks:0n,terms:0,bulk:0,solo:0,
    rotation:0,sparse:0,prefixes:0,conflicts:0,candidates:0,fallbacks:0};
  let current=cell,t=start,calls=0n,clocks=0n,hit=null;
  const end=start+dt,watch=event?{event,cell:0}:null;
  function bridge(length){
    const out=plan.advance({t,cells:[current]},length,watch);
    current=out.state.cells[0];t=out.state.t;
    if(out.hit)hit={event,lanes:out.hit.lanes};
    calls+=out.work.calls;clocks+=out.work.clocks;
    for(const k of Object.keys(work))if(Object.hasOwn(out.work,k))work[k]+=out.work[k];
    work.fallbacks++;
    if(work.blocks>2000000)throw RangeError("event budget exhausted");
  }
  for(let i=0;i<maxPrefixes&&t<end&&!hit;i++){
    const ctx=context(c,current,t),left=end-t;
    const proof=verify(c,current,left,ctx,propose(c,current,left,ctx));
    const {kind,span,edge}=proof;
    if(span){
      const out=kind==="sparse"?sparse(c,current,t,span,event,ctx):
        ({bulk,solo,rotation:rotate})[kind](c,current,t,t+span,event,cost);
      if(!out)throw Error("inconsistent horizon");
      t=out.t;calls+=out.calls;clocks+=out.clocks;
      work[kind]++;work.prefixes++;work.terms+=out.terms;
      if(out.lanes)hit={event,lanes:out.lanes};
      if(hit||t===end)break;
    }
    if(edge==="conflict")work.conflicts++;
    if(edge==="candidate")work.candidates++;
    const quantum=ctx.d*BigInt(c.lanes.length);
    bridge(min(end-t,kind==="fallback"?end-t:quantum));
  }
  if(t<end&&!hit)bridge(end-t);
  for(const v of [current.idle,...current.shipped,...current.blocked])
    if(v<0n||v>=limit)throw RangeError("factory clock or counter range");
  return {cell:current,elapsed:t-start,hit,calls,clocks,work};
}
module.exports=Object.freeze({discover,check,coordinate});
