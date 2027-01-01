"use strict";
const PrismOrbits=(()=>{
  const modules=typeof module!=="undefined";
  const {reduce}=modules?require("./factor.js"):PrismFactor;
  const {bits,indices}=modules?require("./diagram.js"):PrismDiagram;
  const {reject}=modules?require("../../confluence/web/stages.js"):Stages;
  function power(rows,x,n,bias=0n){
    if(!n||(!x&&!bias))return x;
    let a=rows,b=bias;
    while(n){
      const linear=y=>reduce(a,y).image;
      if(n&1n)x=linear(x)^b;
      n>>=1n;
      if(!n||(!x&&!b))break;
      const d=linear(b)^b;
      const next=a.map(r=>({...r,image:linear(r.image)}));
      if(d===b&&next.every((r,i)=>a[i].image===r.image)){
        x=linear(x)^b;
        break;
      }
      b=d;a=next;
    }
    return x;
  }
  function lift(q,n){
    const {p,at,offset}=q;
    const {g,start,period,states,drift}=p;
    const k=n+BigInt(at);
    let x;
    if(k<BigInt(states.length))x=states[Number(k)];
    else{
      const m=k-BigInt(start),r=m%period,copies=m/period;
      x=states[start+Number(r)];
      if(drift){
        const z=p.steady?(copies&1n?drift:0n):power(p.lap,0n,copies,drift);
        x^=power(g.basis,z,r);
      }
    }
    return x^power(g.basis,offset,n);
  }
  function advance(d,next,ids,x){
    let value=0n;
    for(const i of ids)if(d.evaluate(next[i],x))value|=bits[i];
    return value;
  }
  function orbit(image,g,x,limit){
    const {d,next}=image;
    const states=[],seen=new Map(),events=[],sums=g.terms.map(t=>({i:t.i,node:t.node,values:[0]}));
    let key=x;
    while(!seen.has(key)){
      if(states.length>=limit)reject("component orbit budget");
      const k=states.length;
      seen.set(key,k);
      states.push(x);
      if(d.evaluate(g.hit,x))events.push(k);
      for(const t of sums)t.values.push(t.values[k]+d.evaluate(t.node,x));
      x=advance(d,next,g.bits,x);
      key=reduce(g.basis,x).rest;
    }
    const start=seen.get(key),end=states.length,len=end-start,period=BigInt(len);
    const drift=x^states[start],steady=!drift||power(g.basis,drift,period)===drift;
    const lap=steady?null:g.basis.map(r=>({...r,image:power(g.basis,r.mask,period)}));
    let clock=null,error=0;
    for(const t of sums){
      const gain=t.values[end]-t.values[start];
      t.gain=BigInt(gain);
      if(t.i===0){
        clock=t;
        let lower=0,upper=0;
        for(let j=start;j<end;j++){
          const diff=(t.values[j]-t.values[start])*len-gain*(j-start);
          lower=Math.min(diff,lower);upper=Math.max(diff,upper);
        }
        error=Math.ceil((upper-lower)/len);
      }
    }
    const stops=Array(end);
    let hit=events.find(i=>i>=start);
    hit=hit===undefined?null:hit+len;
    for(let j=end-1;j>=0;j--){
      if(events.at(-1)===j)hit=events.pop();
      stops[j]=hit===null?null:BigInt(hit-j);
    }
    return {states,seen,start,period,end,drift,steady,lap,sums,g,clock,error,stops};
  }
  function position(q,n){
    const {p,at}=q;
    const k=BigInt(at)+n;
    if(k<BigInt(p.end))return {i:Number(k),laps:0n};
    const m=k-BigInt(p.start);
    return {i:p.start+Number(m%p.period),laps:m/p.period};
  }
  function change(t,at,pos){
    return BigInt(t.values[pos.i]-t.values[at])+pos.laps*t.gain;
  }
  function clock(model,parts,n){
    let total=model.base[0]*n;
    for(const q of parts)if(q.p.clock)total+=change(q.p.clock,q.at,position(q,n));
    return total;
  }
  function totals(model,parts,n){
    const out=model.base.map(a=>a*n);
    for(const q of parts){
      const pos=position(q,n);
      for(const t of q.p.sums)out[t.i]+=change(t,q.at,pos);
    }
    return out;
  }
  function invert(model,parts,budget,stop){
    let probes=0,lo=0n,hi=budget+1n;
    const cost=n=>{probes++;return clock(model,parts,n)};
    if(stop!==null&&stop<hi){
      if(cost(stop)<=budget)return {n:stop,probes};
      hi=stop;
    }
    let top=0,den=1n,num=model.base[0],error=0n;
    for(const {p,at} of parts)if(p.clock){
      top=Math.max(top,p.start-at);
      num=num*p.period+den*p.clock.gain;
      den*=p.period;
      error+=BigInt(p.error);
    }
    if(num<den)throw Error("nonpositive cost");
    const start=BigInt(top);
    if(start<hi){
      const used=start?cost(start):0n;
      if(used>budget)hi=start;
      else{
        const estimate=start+(budget-used)*den/num;
        lo=estimate-error>start?estimate-error:start;
        const bound=estimate+error+1n;
        if(bound<hi)hi=bound;
      }
    }
    while(hi-lo>1n){
      const m=(hi+lo)>>1n;
      if(cost(m)<=budget)lo=m;
      else hi=m;
    }
    return {n:lo,probes};
  }
  function create(image,model,cfg){
    const {d,next}=image;
    const {components,delay,passive,active,erased}=model;
    model.base=model.fixed.map(BigInt);
    const dynamic=indices(active).concat(erased);
    const saved=new Set();
    let retained=0,evictions=0;
    for(const g of components)g.lookup=new Map();
    const limit=Math.min(cfg.slots,Math.floor(1048576/Math.max(1,model.fixed.length)));
    function retain(p){
      while(retained+p.end>limit){
        const z=saved.values().next().value;
        for(const key of z.seen.keys()){
          const owners=z.g.lookup.get(key);
          if(owners===z)z.g.lookup.delete(key);
          else{
            if(!(owners instanceof Set)||!owners.delete(z))throw Error("missing orbit owner");
            if(owners.size===1)z.g.lookup.set(key,owners.values().next().value);
          }
        }
        saved.delete(z);retained-=z.end;evictions++;
      }
      for(const key of p.seen.keys()){
        const owners=p.g.lookup.get(key);
        if(!owners)p.g.lookup.set(key,p);
        else if(owners instanceof Set)owners.add(p);
        else p.g.lookup.set(key,new Set([owners,p]));
      }
      saved.add(p);retained+=p.end;
    }
    function solve(x,target,round){
      const parts=[];
      let stop=model.halt?0n:null,built=0,reused=0,used=0;
      const before=evictions;
      for(const g of components){
        const seed=x&g.mask,key=reduce(g.basis,seed).rest;
        const owners=g.lookup.get(key);
        let p=owners instanceof Set?owners.values().next().value:owners;
        if(p){
          reused++;
          saved.delete(p);saved.add(p);
        }else{
          p=orbit(image,g,key,Math.min(cfg.limit,limit-used));
          built+=p.end;
          retain(p);
        }
        const at=p.seen.get(key),offset=seed^p.states[at];
        used+=p.end-Math.min(at,p.start);
        if(used>limit)reject("combined orbit budget");
        parts.push({at,p,offset});
        const t=p.stops[at];
        if(t!==null&&(stop===null||t<stop))stop=t;
      }
      const {n,probes}=round?{n:stop===null||target<=stop?target:stop,probes:0}:invert(model,parts,target,stop);
      const amounts=totals(model,parts,n);
      const count=n<BigInt(delay)?Number(n):delay,prior=n-BigInt(count);
      let y=x;
      if(prior){
        y=x&passive;
        for(const q of parts)y|=lift(q,prior);
      }
      for(let j=0;j<count;j++)y=(x&passive)|advance(d,next,dynamic,y);
      return {n,y,amounts,stop,work:{built,reused,profiles:saved.size,retained,evicted:evictions-before,
        rows:used,suffix:count,probes,periods:parts.map(q=>Number(q.p.period))}};
    }
    return {solve,info:()=>({retained,profiles:saved.size,evictions,capacity:limit})};
  }
  return {create,power};
})();
if(typeof module!=="undefined")module.exports=PrismOrbits;
