"use strict";
const StewardPaths=(()=>{
  const modules=typeof module!=="undefined";
  const {stream,interact}=modules?require("../../confluence/web/stages.js"):Stages;
  function signature(s){
    const r=s.ram;
    return String.fromCharCode(s.pc|(s.flags<<8),s.regs,
      r[0]|r[1]<<4|r[2]<<8|r[3]<<12,r[4]|r[5]<<4|r[6]<<8|r[7]<<12,
      r[8]|r[9]<<4|r[10]<<8|r[11]<<12,r[12]|r[13]<<4|r[14]<<8|r[15]<<12);
  }
  function route(state,id,wires,serial){
    const start={state,rounds:0n,clocks:0n,counts:Array(wires).fill(0n)};
    return {id,serial,points:[start],seen:new Map([[id,start]]),segments:new Map(),
      end:start,tip:id,tail:null,origin:null,link:null,extensions:0,depth:0,pins:0,cycle:null};
  }
  function point(start,m,n){
    if(!n)return start;
    const p=m.evaluate(n,true);
    return {state:p.states[0],rounds:start.rounds+n,clocks:start.clocks+p.elapsed,
      counts:start.counts.map((x,i)=>x+p.counts[i])};
  }
  function connect(path,donor,at,kind){
    if(!donor.tail||path===donor||signature(path.end.state)!==signature(at.state))throw Error("bad crossing");
    path.link={donor,at,kind};
    path.depth=donor.depth+1;
    donor.pins++;
    path.tail=donor.tail;
    const c=donor.cycle;
    if(c){
      const later=c.start>at.rounds;
      path.cycle={start:path.end.rounds+(later?c.start-at.rounds:0n),
        clock:path.end.clocks+(later?c.clock-at.clocks:0n),rounds:c.rounds,clocks:c.clocks};
    }
  }
  function crossing(image,source,m,n,donor,seg,stats,best){
    const d=seg.n,base=seg.start;
    let lo=best?source.rounds+n-best.source.rounds+1n:0n,hi=n<d?n:d;
    if(lo>hi)return best;
    const r=stream.prepareQuery(image,base.state);
    function equal(back){
      const a=m.evaluate(n-back,true),b=r.evaluate(d-back,true);
      stats.searches++;
      return signature(a.states[0])===signature(b.states[0]);
    }
    if(lo&&!equal(lo))return best;
    while(lo<hi){
      const back=(lo+hi+1n)>>1n;
      if(equal(back))lo=back;
      else hi=back-1n;
    }
    return {source:point(source,m,n-lo),at:point(base,r,d-lo),donor};
  }
  function advance(image,path,donors,interior,stats){
    const end=path.end,m=stream.prepareQuery(image,end.state);
    path.extensions++;
    if(m.stop===null){path.tail="independent";return}
    const n=m.stop-1n;
    const prefix=m.evaluate(n,true);
    if(interior){
      const key=signature(prefix.states[0]);
      let best=null;
      for(const d of donors){
        const rows=d.segments.get(key);
        if(!rows)continue;
        for(const seg of rows){
          best=crossing(image,end,m,n,d,seg,stats,best);
        }
      }
      if(best){
        if(best.source!==end){
          path.end=best.source;
          path.tip=signature(path.end.state);
          path.points.push(path.end);
          if(!path.seen.has(path.tip))path.seen.set(path.tip,path.end);
        }
        connect(path,best.donor,best.at,"interior");
        return;
      }
      if(!path.segments.has(key))path.segments.set(key,[]);
      path.segments.get(key).push({start:end,n});
    }
    if(stats.terminal){
      const key=signature(prefix.states[0]);
      for(const d of donors){
        const at=d.boundary;
        if(!at)continue;
        stats.searches++;
        if(key!==signature(at.state))continue;
        if(n){
          path.end={state:prefix.states[0],rounds:end.rounds+n,clocks:end.clocks+prefix.elapsed,
            counts:end.counts.map((v,j)=>v+prefix.counts[j])};
          path.tip=key;
          path.points.push(path.end);
          path.seen.set(key,path.end);
        }
        connect(path,d,at,"interior");
        return;
      }
    }
    const event=interact(image,prefix.states[0]);
    if(!event){
      path.tail="public";
      if(stats.boundary){
        const at={state:prefix.states[0],rounds:end.rounds+n,clocks:end.clocks+prefix.elapsed,
          counts:end.counts.map((x,i)=>x+prefix.counts[i])};
        path.boundary=at;
        path.seen.set(signature(at.state),at);
      }
      return;
    }
    const counts=end.counts.map((v,j)=>v+prefix.counts[j]+event.counts[j]);
    const p={state:event.state,rounds:end.rounds+n+1n,clocks:end.clocks+prefix.elapsed+event.cost,counts};
    const key=signature(p.state);
    path.end=p;
    path.tip=key;
    const origin=path.seen.get(key);
    if(origin){
      path.origin=origin;
      path.tail="cycle";
      path.cycle={start:origin.rounds,clock:origin.clocks,rounds:p.rounds-origin.rounds,clocks:p.clocks-origin.clocks};
    }else{
      path.seen.set(key,p);
      path.points.push(p);
    }
  }
  function seek(image,path,t,round,scalar){
    const weight=round?"rounds":"clocks";
    const {origin,end,points}=path;
    let copies=0n,budget=t;
    if(origin&&t>=origin[weight]){
      const period=end[weight]-origin[weight];
      copies=(t-origin[weight])/period;
      budget-=copies*period;
    }
    let left=0,right=points.length,comparisons=0;
    while(left+1<right){
      const mid=(left+right)>>1;
      comparisons++;
      if(points[mid][weight]<=budget)left=mid;
      else right=mid;
    }
    const base=points[left];
    const add=(value,last,first)=>copies?value+copies*(last-first):value;
    let elapsed=add(base.clocks,end.clocks,origin?.clocks),rounds=add(base.rounds,end.rounds,origin?.rounds);
    let state={...base.state,ram:base.state.ram.slice()},counts=base.counts.map((v,j)=>add(v,end.counts[j],origin?.counts[j]));
    let hits=[0n],steps=0n,partial=0n,probes=0;
    const extra=budget-base[weight];
    if(extra){
      const m=stream.prepareQuery(image,state);
      const inv=round?null:m.invert(extra);
      probes=inv?.probes||0;
      const n=round?(m.stop===null||extra<m.stop?extra:m.stop-1n):inv.rounds;
      const q=m.evaluate(n,true);
      state=q.states[0];
      elapsed+=q.elapsed;rounds+=n;
      counts=counts.map((v,j)=>v+q.counts[j]);
      const rem=t-(round?rounds:elapsed);
      if(rem){
        const cap=BigInt(image.cert.max);
        const r=scalar(state,Number(round||rem>cap?cap:rem));
        steps=BigInt(r.elapsed);elapsed+=steps;
        hits=r.hits;state=r.states[0];
        counts=counts.map((v,j)=>v+BigInt(r.counts[j]));
        if(!((state.pc^image.entry)&image.cert.phase))rounds++;
        else partial=steps;
      }
    }
    return {state,elapsed,rounds,counts,hits,partial,steps,copies,probes,comparisons};
  }
  function answer(image,path,t,round,scalar){
    const weight=round?"rounds":"clocks";
    let target=t,cursor=path,hops=0;
    while(cursor.link&&target>cursor.end[weight]){
      target=cursor.link.at[weight]+(target-cursor.end[weight]);
      cursor=cursor.link.donor;
      hops++;
    }
    const r=seek(image,cursor,target,round,scalar);
    if(hops){
      cursor=path;
      for(let k=0;k<hops;k++){
        const {at,donor}=cursor.link,end=cursor.end;
        r.elapsed+=end.clocks-at.clocks;
        r.rounds+=end.rounds-at.rounds;
        for(let j=0;j<image.wires;j++)r.counts[j]+=end.counts[j]-at.counts[j];
        cursor=donor;
      }
      const c=path.cycle;
      if(c){
        const origin=round?c.start:c.clock;
        r.copies=t>origin?(t-origin)/c[weight]:0n;
      }
    }
    r.hops=hops;
    return r;
  }
  return {signature,route,connect,advance,answer};
})();
if(typeof module!=="undefined")module.exports=StewardPaths;
