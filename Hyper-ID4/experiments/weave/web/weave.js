"use strict";
const Weave=(()=>{
  const modules=typeof module!=="undefined";
  const {previous,direct,stream,chooser,maxClock,maxRounds,Refusal,reject,range,records,
    one,prepare,tables,diagram,interact}=modules?require("../../confluence/web/stages.js"):Stages;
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
    const event=interact(image,prefix.states[0]);
    if(!event){path.tail="public";return}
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
  function index(image,cfg){
    const roots=new Map(),capacity=Math.min(cfg.slots,Math.floor(2097152/Math.max(image.wires,1)));
    let active=null,used=0,serial=0,dropped=0;
    function makeRoom(admit){
      while(used>=capacity||(admit&&roots.size>=cfg.roots)){
        let victim=null;
        for(const p of roots.values())if(!p.pins&&(admit||p!==active)){victim=p;break}
        if(!victim)reject("graph slot budget");
        if(victim.link)victim.link.donor.pins--;
        used-=1+victim.extensions;
        roots.delete(victim.id);
        dropped++;
      }
    }
    function extend(path,t,weight,stats){
      if(path.tail||t<=path.end[weight])return;
      let donors=cfg.share?Array.from(roots.values()).filter(p=>p.tail).sort((a,b)=>a.serial-b.serial):[];
      while(!path.tail){
        for(const d of donors){
          const at=d.seen.get(path.tip);
          if(at){connect(path,d,at,"anchor");return}
        }
        if(path.end[weight]>=t)return;
        if(path.extensions>=4096||image.wires*(path.extensions+1)>1048576)reject("interaction index budget");
        if(used>=capacity){
          makeRoom(false);
          donors=donors.filter(p=>roots.has(p.id));
        }
        used++;
        advance(image,path,donors,cfg.interior&&cfg.share,stats);
      }
    }
    function ask(s,id,last,t,round,unit,scalar){
      const evictions=dropped;
      active=roots.get(id);
      if(active)roots.delete(id);
      else{
        makeRoom(true);
        active=route(s,id,image.wires,++serial);
        used++;
      }
      roots.set(id,active);
      const path=active,restored=path.warm===true&&id!==last;
      const before=path.extensions,had=!!path.link,stats={searches:0};
      extend(path,t,round?"rounds":"clocks",stats);
      const r=answer(image,path,t,round,scalar);
      if(!r.hits[0]&&(round?r.rounds:r.elapsed)!==t)throw Error("incomplete answer");
      path.warm=true;
      const work={mode:"weave",method:"weave",rounds:unit(r.rounds),steps:unit(r.steps),
        partial:unit(r.partial),folded:unit(r.elapsed-r.steps),compiled:unit(0n),skips:unit(r.copies),
        rows:image.cert.rows,branches:image.cert.branches,intervals:path.extensions,built:path.extensions-before,
        tail:path.tail,comparisons:r.comparisons,probes:r.probes,joined:!had&&!!path.link,shared:r.hops>0,
        restored,retained:used,evicted:dropped-evictions,interior:path.link?.kind==="interior",
        hops:r.hops,depth:path.depth,searches:stats.searches,reusedClocks:unit(r.hops?r.elapsed-path.end.clocks:0n),
        cuts:0,replays:0,groups:1,switches:0};
      return {states:[r.state],elapsed:unit(r.elapsed),hits:r.hits,counts:r.counts.map(unit),work};
    }
    function info(){
      const p=active;
      const totals=a=>({rounds:a.rounds,clocks:a.clocks,counts:a.counts.slice()});
      const join=p.link?{source:totals(p.end),donor:totals(p.link.at),state:structuredClone(p.end.state),
        kind:p.link.kind,id:p.link.donor.serial}:null;
      const graph=Array.from(roots.values(),x=>({id:x.serial,parent:x.link?.donor.serial??null,
        depth:x.depth,pins:x.pins,slots:x.extensions+1,tail:x.tail}));
      return {id:p.serial,depth:p.depth,intervals:p.extensions,tail:p.tail,points:p.points.length,
        roots:roots.size,retained:used,capacity,dropped,graph,join,cycle:p.cycle?{...p.cycle}:null};
    }
    return {ask,info,retained:()=>used};
  }
  function compile(devices,wires,policy="auto",options={}){
    if(!["auto","compiled","weave"].includes(policy))
      return (modules?require("../../confluence/web/confluence.js"):Confluence).compile(devices,wires,policy,options);
    const cfg={};
    for(const [k,v,max] of [["roots",8,64],["slots",4096,8192]]){
      cfg[k]=options[k]===undefined?v:range(options[k],max);
      if(!cfg[k])throw RangeError("positive graph limit required");
    }
    for(const k of ["share","interior"]){
      cfg[k]=options[k]===undefined?true:options[k];
      if(typeof cfg[k]!=="boolean")throw TypeError("boolean graph switch required");
    }
    let last=null;
    const [d,w]=records(devices,wires),dense=direct.compile(d,w,"dense");
    const uses=options.uses===undefined?0:range(options.uses,Number.MAX_SAFE_INTEGER);
    let board,reason="",old,measured,ranked,current=null,builds=0,reuses=0,requests=0;
    const legacy=()=>old??=previous.compile(d,w,"auto",{uses});
    try{board=prepare(d,w)}catch(e){if(!(e instanceof Refusal))throw e;reason=e.message}
    const picker=board?chooser.create(board,uses):null;
    const banks=new Map(),key=s=>65536*s.pc+(s.regs&65520);
    function lookup(s){
      if(!board)reject(reason);
      const k=key(s);
      if(!banks.has(k)){
        builds++;
        if(banks.size>=2)banks.delete(banks.keys().next().value);
        try{
          const image=tables(board,s.pc,s.regs&65520);
          image.cert.method="weave";
          banks.set(k,image);
        }
        catch(e){
          if(!(e instanceof Refusal))throw e;
          banks.set(k,{error:e.message});
        }
      }else reuses++;
      current=banks.get(k);
      reason=current.error||"";
      if(reason)reject(reason);
      return current;
    }
    function certificate(states){
      const s=one(states);
      return structuredClone(lookup(s).cert);
    }
    function query(states,n,round,wide){
      if(wide){
        if(typeof n!=="bigint"||n<0n)throw RangeError("nonnegative BigInt required");
      }else range(n,round?maxRounds:maxClock);
      const method=(round?"measure":"run")+(wide?"Big":"");
      const s=board?one(states):null;
      const fallback=()=>{
        if(policy==="weave")reject(reason);
        try{
          const r=legacy()[method](s?[s]:states,n);
          r.work.weaveRefusal=reason;
          return r;
        }catch(e){if(e instanceof previous.Refusal)reject(reason);throw e}
      };
      requests++;
      if(!board)return fallback();
      const k=key(s);
      const decision=policy==="auto"&&!wide?picker.decide(s,k,n,round,banks.has(k)):null;
      let q;
      if(decision?.decision==="dense"){
        q=round?(measured??=previous.compile(d,w,"dense")).measure([s],n):dense.run([s],n);
        q.work.compiled=0;
      }
      else{
        try{
          const image=lookup(s),id=signature(s);
          if(policy==="auto"&&image.cert.peak===1n&&image.direct===undefined){
            ranked??=previous.compile(d,w,"compiled");
            try{image.direct=ranked.certificate([s]).method==="rank"}
            catch(e){if(!(e instanceof previous.Refusal))throw e;image.direct=false}
          }
          if(image.direct)q=ranked[method]([s],n);
          else{
            image.index??=index(image,cfg);
            q=image.index.ask(s,id,last,BigInt(n),round,wide?x=>x:Number,(state,m)=>dense.run([state],m));
            last=id;
          }
        }catch(e){
          if(!(e instanceof Refusal))throw e;
          reason=e.message;
          q=fallback();
        }
      }
      if(decision){
        picker.record(k,n,round,q,decision);
        q.work.weavePlan={...decision,route:q.work.mode};
      }
      return q;
    }
    function info(){
      const c=current?.cert;
      let live=0;
      for(const image of banks.values())if(image.index)live+=image.index.retained();
      return {policy,limits:{...cfg},live,retained:0,roots:0,join:null,reason,requests,builds,reuses,method:c?.method,peak:c?.peak,rows:c?.rows||0,
        classes:c?.classes||0,branches:c?.branches||0,stages:c?.stages.length||0,intervals:0,...current?.index?.info()};
    }
    return {run:(s,n)=>query(s,n,false,false),runBig:(s,n)=>query(s,n,false,true),
      measure:(s,n)=>query(s,n,true,false),measureBig:(s,n)=>query(s,n,true,true),certificate,diagram:s=>diagram(lookup(one(s))),info};
  }
  return {compile,Refusal};
})();
if(typeof module!=="undefined")module.exports=Weave;
