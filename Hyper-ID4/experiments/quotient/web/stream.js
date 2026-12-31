"use strict";
const Stream=(()=>{
  const smaller=(a,b)=>a<b?a:b;
  const greater=(a,b)=>a>b?a:b;
  function earliest(a,b){
    return a===null?b:b===null?a:smaller(a,b);
  }
  function profile(stage,seed){
    const seen=Array(16).fill(-1),rows=[],cost=[0],events=[0],delta=[0],pulse=[];
    const active=new Map();
    let state=seed,hit=null;
    while(seen[state]===-1){
      const i=rows.length,r=stage.rows[state];
      seen[state]=i;rows.push(r);
      cost.push(cost[i]+r.cost);
      events.push(events[i]+Number(r.more));
      delta.push(delta[i]+r.delta);
      if(r.more)pulse.push(BigInt(i+1));
      if(r.hit&&hit===null)hit=BigInt(i+1);
      for(let j=0;j<r.counts.length;j++)if(r.counts[j]){
        if(!active.has(j))active.set(j,Array(17).fill(0));
        active.get(j)[i+1]=r.counts[j];
      }
      state=r.next;
    }
    const end=rows.length,mu=seen[state],length=end-mu,start=BigInt(mu),period=BigInt(length);
    const weight=BigInt(cost[end]-cost[mu]),flow=BigInt(events[end]-events[mu]);
    const links=[];
    for(const [index,values] of active){
      for(let j=1;j<=end;j++)values[j]+=values[j-1];
      links.push({index,values,cycle:BigInt(values[end]-values[mu])});
    }
    function split(n){
      if(n<BigInt(end))return [0n,Number(n)];
      return [(n-start)/period,mu+Number((n-start)%period)];
    }
    function select(k){
      if(k===null)return null;
      if(k<=BigInt(pulse.length))return pulse[Number(k)-1];
      if(!flow)return null;
      const offset=k-BigInt(events[mu])-1n;
      return offset/flow*period+pulse[events[mu]+Number(offset%flow)];
    }
    function last(n,bit){
      const [q,index]=split(n);
      for(let j=index-1;j>=mu;j--)if(!(rows[j].keep&bit))return {visit:q*period+BigInt(j+1),value:rows[j].flags&bit};
      if(q)for(let j=end-1;j>=mu;j--)if(!(rows[j].keep&bit))
        return {visit:(q-1n)*period+BigInt(j+1),value:rows[j].flags&bit};
      for(let j=Math.min(index,mu)-1;j>=0;j--)if(!(rows[j].keep&bit))
        return {visit:BigInt(j+1),value:rows[j].flags&bit};
      return null;
    }
    return {digit:stage.digit,rows,cost,events,delta,links,start,period,mu,end,weight,flow,
      hit,split,select,last,pcCycle:BigInt(delta[end]-delta[mu])};
  }
  function prepareQuery(image,s){
    const chain=image.stages.map(st=>{
      const v=s.ram[st.digit];
      return st.profiles[v]??=profile(st,v);
    });
    let stop=null,degree=1n,rate=0n,low=0n,high=0n;
    for(const u of chain)degree*=u.period;
    for(let i=chain.length-1;i>=0;i--){
      const u=chain[i];
      stop=earliest(u.hit,u.select(stop));
      const num=degree*u.weight+rate*u.flow;
      if(num%u.period)throw Error("inexact slope");
      const next=num/u.period;
      let a=0n,b=0n;
      for(let j=0;j<u.end;j++){
        const r=BigInt(u.cost[j])*degree+BigInt(u.events[j])*rate-BigInt(j)*next;
        a=smaller(a,r);b=greater(b,r);
      }
      low+=a;high+=b;rate=next;
    }
    function evaluate(n,full=false){
      let count=n,clocks=0n,delta=0n;
      const visits=full?[]:null,counts=full?Array(image.wires).fill(0n):null;
      const state=full?{...s,ram:s.ram.slice()}:null;
      let terminal=null;
      for(const u of chain){
        if(!count)break;
        const [q,j]=u.split(count);
        clocks+=q*u.weight+BigInt(u.cost[j]);
        if(full){
          visits.push(count);
          delta+=q*u.pcCycle+BigInt(u.delta[j]);
          for(const w of u.links)counts[w.index]+=q*w.cycle+BigInt(w.values[j]);
          const row=u.rows[j===u.mu&&q?u.end-1:j-1];
          state.ram[u.digit]=row.next;
          if(!terminal&&!row.more)terminal=row;
        }
        count=q*u.flow+BigInt(u.events[j]);
      }
      if(!full)return clocks;
      if(n){
        state.pc=(s.pc+Number(delta&255n))&255;
        state.regs=(s.regs&65520)|terminal.reg;
        state.flags=terminal.flags;
        for(let bit=1;bit<=8;bit*=2)if(terminal.keep&bit){
          let best=null;
          for(let i=visits.length-1;i>=0;i--){
            const u=chain[i],candidate=u.last(visits[i],bit);
            if(best)best.visit=u.select(best.visit);
            if(candidate&&(!best||candidate.visit>best.visit))best=candidate;
          }
          state.flags|=best?best.value:s.flags&bit;
        }
      }
      return {states:[state],elapsed:clocks,counts,hits:[0n],visits,delta};
    }
    function invert(t){
      const scaled=t*degree;
      let lo=greater(0n,(scaled-high)/rate),hi=(scaled-low)/rate;
      if(stop!==null){
        lo=smaller(lo,stop-1n);hi=smaller(hi,stop-1n);
      }
      const width=hi-lo;
      let probes=0;
      while(lo<hi){
        const mid=(lo+hi+1n)/2n;
        if(evaluate(mid)<=t)lo=mid;
        else hi=mid-1n;
        probes++;
      }
      return {rounds:lo,probes,width};
    }
    return {evaluate,invert,stop};
  }
  return {prepareQuery};
})();
if(typeof module!=="undefined")module.exports=Stream;
