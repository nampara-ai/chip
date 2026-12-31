"use strict";
const Confluence=(()=>{
  const modules=typeof module!=="undefined";
  const {previous,direct,stream,chooser,maxClock,maxRounds,Refusal,reject,range,records,
    one,prepare,tables,diagram,interact}=modules?require("./stages.js"):Stages;
  function signature(s){
    const r=s.ram;
    return String.fromCharCode(s.pc|(s.flags<<8),s.regs,
      r[0]|r[1]<<4|r[2]<<8|r[3]<<12,r[4]|r[5]<<4|r[6]<<8|r[7]<<12,
      r[8]|r[9]<<4|r[10]<<8|r[11]<<12,r[12]|r[13]<<4|r[14]<<8|r[15]<<12);
  }
  function route(state,id,wires){
    const start={state,rounds:0n,clocks:0n,counts:Array(wires).fill(0n)};
    return {id,points:[start],seen:new Map([[id,start]]),end:start,tip:id,tail:null,origin:null,
      link:null,extensions:0};
  }
  function advance(image,path){
    if(path.extensions>=4096||image.wires*(path.extensions+1)>1048576)reject("interaction index budget");
    const end=path.end,m=stream.prepareQuery(image,end.state);
    path.extensions++;
    if(m.stop===null){path.tail="independent";return}
    const n=m.stop-1n;
    const prefix=m.evaluate(n,true);
    const event=interact(image,prefix.states[0]);
    if(!event){path.tail="public";return}
    const counts=end.counts.map((v,j)=>v+prefix.counts[j]+event.counts[j]);
    const point={state:event.state,rounds:end.rounds+n+1n,clocks:end.clocks+prefix.elapsed+event.cost,counts};
    const key=signature(point.state);
    path.end=point;
    path.tip=key;
    const origin=path.seen.get(key);
    if(origin){
      path.origin=origin;
      path.tail="cycle";
    }else{
      path.seen.set(key,point);
      path.points.push(point);
    }
  }
  function extend(image,path,donor,t,weight){
    if(path.tail||path.end[weight]>=t)return false;
    for(;;){
      if(donor){
        const at=donor.seen.get(path.tip);
        if(at){
          path.link={donor,at};
          path.tail=donor.tail;
          return true;
        }
      }
      if(path.end[weight]>=t)return false;
      advance(image,path);
      if(path.tail)return false;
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
  function translate(image,path,t,round,scalar){
    const {donor,at}=path.link,end=path.end;
    const weight=round?"rounds":"clocks";
    const remaining=t-end[weight];
    const r=seek(image,donor,at[weight]+remaining,round,scalar);
    r.elapsed=end.clocks+(r.elapsed-at.clocks);
    r.rounds=end.rounds+(r.rounds-at.rounds);
    r.counts=r.counts.map((v,j)=>end.counts[j]+(v-at.counts[j]));
    if(donor.origin&&at[weight]>donor.origin[weight])
      r.copies=remaining/(donor.end[weight]-donor.origin[weight]);
    return r;
  }
  function index(image,share){
    const roots=[];
    function retained(){
      return roots[0].extensions+(roots[1]?.extensions||0);
    }
    function ask(s,id,last,t,round,unit,scalar){
      const weight=round?"rounds":"clocks";
      let path=roots[0];
      if(path?.id!==id){
        if(roots[1]?.id===id)roots.reverse();
        else{
          if(roots.length===2)roots.splice(path.link?0:1,1);
          roots.unshift(route(s,id,image.wires));
        }
      }
      path=roots[0];
      const restored=path.warm===true&&id!==last;
      const before=path.extensions,peer=roots[1];
      const donor=share&&peer?.tail&&!peer.link?peer:null;
      const joined=extend(image,path,donor,t,weight);
      const shared=!!path.link&&t>path.end[weight];
      const r=shared?translate(image,path,t,round,scalar):seek(image,path,t,round,scalar);
      if(!r.hits[0]&&(round?r.rounds:r.elapsed)!==t)throw Error("incomplete answer");
      path.warm=true;
      const work={mode:"confluence",method:"confluence",rounds:unit(r.rounds),steps:unit(r.steps),
        partial:unit(r.partial),folded:unit(r.elapsed-r.steps),compiled:unit(0n),skips:unit(r.copies),
        rows:image.cert.rows,branches:image.cert.branches,intervals:path.extensions,built:path.extensions-before,
        tail:path.tail,comparisons:r.comparisons,probes:r.probes,joined,shared,restored,retained:retained(),
        cuts:0,replays:0,groups:1,switches:0};
      return {states:[r.state],elapsed:unit(r.elapsed),hits:r.hits,counts:r.counts.map(unit),work};
    }
    function info(){
      const p=roots[0],q=p.link?.donor||p;
      const totals=a=>({rounds:a.rounds,clocks:a.clocks,counts:a.counts.slice()});
      const join=p.link?{source:totals(p.end),donor:totals(p.link.at),state:structuredClone(p.end.state)}:null;
      let cycle=null;
      if(q.origin){
        const gap=join?q.origin.rounds-join.donor.rounds:0n;
        const start=join?join.source.rounds+(gap>0n?gap:0n):q.origin.rounds;
        cycle={start,rounds:q.end.rounds-q.origin.rounds,clocks:q.end.clocks-q.origin.clocks};
      }
      return {intervals:p.extensions,tail:p.tail,points:p.points.length,roots:roots.length,retained:retained(),join,cycle};
    }
    return {ask,info,retained};
  }
  function compile(devices,wires,policy="auto",options={}){
    if(policy==="quotient")return (modules?require("../../quotient/web/quotient.js"):Quotient).compile(devices,wires,policy,options);
    const share=options.share===undefined?true:options.share;
    if(typeof share!=="boolean")throw TypeError("boolean share required");
    let last=null;
    if(!["auto","compiled","confluence"].includes(policy))return previous.compile(devices,wires,policy,options);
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
        try{banks.set(k,tables(board,s.pc,s.regs&65520))}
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
        if(policy==="confluence")reject(reason);
        try{
          const r=legacy()[method](s?[s]:states,n);
          r.work.confluenceRefusal=reason;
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
            image.index??=index(image,share);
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
        q.work.confluencePlan={...decision,route:q.work.mode};
      }
      return q;
    }
    function info(){
      const c=current?.cert;
      let live=0;
      for(const image of banks.values())if(image.index)live+=image.index.retained();
      return {policy,share,live,retained:0,roots:0,join:null,reason,requests,builds,reuses,method:c?.method,peak:c?.peak,rows:c?.rows||0,
        classes:c?.classes||0,branches:c?.branches||0,stages:c?.stages.length||0,intervals:0,...current?.index?.info()};
    }
    return {run:(s,n)=>query(s,n,false,false),runBig:(s,n)=>query(s,n,false,true),
      measure:(s,n)=>query(s,n,true,false),measureBig:(s,n)=>query(s,n,true,true),certificate,diagram:s=>diagram(lookup(one(s))),info};
  }
  return {compile,Refusal};
})();
if(typeof module!=="undefined")module.exports=Confluence;
