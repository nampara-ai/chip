"use strict";
const Continuity=(()=>{
  const modules=typeof module!=="undefined";
  const {chooser,maxClock,maxRounds,Refusal,reject,range,records,one,prepare}=modules?require("../../confluence/web/stages.js"):Stages;
  const relay=modules?require("../../relay/web/relay.js"):Relay;
  const scalar=modules?require("./scalar.js"):ContinuityScalar;
  const {indices}=modules?require("./diagram.js"):PrismDiagram;
  const {trace}=modules?require("./return.js"):PrismReturn;
  const {analyze}=modules?require("./factor.js"):PrismFactor;
  const orbits=modules?require("./orbits.js"):PrismOrbits;
  function pack(s){
    let x=BigInt((s.regs&15)|(s.flags<<4));
    for(let i=15;i>=0;i--)x=(x<<4n)|BigInt(s.ram[i]);
    return x;
  }
  function unpack(x,pc,upper){
    const ram=Array(16);
    for(let i=0;i<16;i++){ram[i]=Number(x&15n);x>>=4n}
    return {pc,regs:upper|Number(x&15n),flags:Number(x>>4n),ram};
  }
  function specialize(board,entry,upper,cfg){
    const image=trace(board,entry,upper),model=analyze(image,cfg);
    const {delay,erased,rank,coupled,passive,components}=model;
    const cert={method:"prism",halt:model.halt,entry,upper,phase:board.mask,delay,erased,rank,coupled,passive:indices(passive),
      nodes:image.d.size(),instructions:image.steps,cyclic:image.cyclic,...image.bounds,
      components:components.map(g=>({bits:g.bits,complete:g.complete,basis:g.basis,rank:g.rank,coupled:g.coupled,
        rewards:g.terms.map(t=>t.i),public:!!g.hit}))};
    image.d.discard();
    const index=orbits.create(image,model,cfg);
    function answer(s,t,round,unit,direct){
      if(model.halt)return direct(s,round?1:Number(t>256n?256n:t),round,unit,0);
      const {n,y,amounts,stop,work}=index.solve(pack(s),t,round);
      let [elapsed,delta,...counts]=amounts;
      let state=unpack(y,(entry+Number(delta&255n))&255,upper);
      let rounds=n,hits=[0n],partial=0n,steps=0n;
      const rem=t-(round?n:elapsed);
      if(rem<0n)throw Error("clock overshoot");
      if(rem){
        const r=direct(state,round?1:rem>256n?256:Number(rem),round,BigInt,0);
        steps=r.elapsed;elapsed+=steps;
        state=r.states[0];hits=r.hits;
        partial=r.work.partial;rounds+=r.work.rounds;
        counts=counts.map((v,i)=>v+r.counts[i]);
        if((hits[0]&&stop!==n)||(!hits[0]&&(round||r.work.rounds||elapsed!==t)))
          throw Error("incorrect stop");
      }
      return {states:[state],elapsed:unit(elapsed),counts:counts.map(unit),hits,
        work:{mode:"prism",method:"prism",rounds:unit(rounds),steps:unit(steps),partial:unit(partial),
          folded:unit(elapsed-steps),cuts:0,components:components.length,rank,coupled,erased:erased.length,...work}};
    }
    return {cert,answer,info:index.info};
  }
  const search=modules?require("./search.js"):ContinuitySearch;
  const {key}=search;
  const segments=modules?require("./segments.js"):ContinuitySegments;
  function finish(q,t,round,unit){
    const w=q.work,hit=q.hits.some(Boolean);
    if((round&&w.cuts&&!hit)||(!hit&&(round?w.rounds:q.elapsed)==null)||
      (!hit&&BigInt(round?w.rounds:q.elapsed)!==t)||BigInt(q.elapsed)>t&&!round)
      reject("incomplete request");
    if(unit===Number&&!Number.isSafeInteger(Number(q.elapsed)))reject("elapsed exceeds safe integer range, use "+(round?"measureBig":"runBig"));
    if(w.cuts){w.backendCuts=w.cuts;w.cuts=0}
    if(!round&&(w.switches||w.rounds==null||w.partial==null)){
      w.backendRounds=w.rounds;w.backendPartial=w.partial;
      w.rounds=null;w.partial=null;
    }
    for(const k of ["rounds","partial","steps","folded","prefix"]){
      if(w[k]!=null)w[k]=unit(w[k]);
      else if(k!=="prefix")w[k]=null;
    }
    q.elapsed=unit(q.elapsed);q.counts=q.counts.map(unit);
    if(w.steps===null||w.folded===null)throw Error("missing clock accounting");
    if(q.states.length>1){
      w.deviceTicks=unit(q.states.length)*q.elapsed;
      w.accounting="device";
      if(w.steps+w.folded+unit(w.compiled||0)<w.deviceTicks)throw Error("device accounting");
    }else if(w.steps+w.folded!==q.elapsed){
      w.backendSteps=w.steps;
      w.steps+=unit(w.compiled||0);
      if(w.steps+w.folded!==q.elapsed)throw Error("clock accounting");
    }
    if(unit===Number&&(!Number.isSafeInteger(w.steps)||
      !Number.isSafeInteger(w.folded)||(w.deviceTicks!=null&&!Number.isSafeInteger(w.deviceTicks))||
      !q.counts.every(Number.isSafeInteger)))reject("result exceeds safe integer range, use "+(round?"measureBig":"runBig"));
    q.complete=true;q.status=hit?"published":"deadline";
    return q;
  }
  function compile(devices,wires,policy="auto",options={}){
    const cfg={};
    for(const k of ["erase","symmetry","split","complete","native"]){
      cfg[k]=options[k]===undefined?(k==="complete"?undefined:true):options[k];
      if(cfg[k]!==undefined&&typeof cfg[k]!=="boolean")throw TypeError("boolean switch required");
    }
    for(const [k,max] of [["limit",4096],["slots",16384],["anchors",6]]){
      cfg[k]=options[k]===undefined?max:range(options[k],max);
      if(!cfg[k])throw RangeError("positive size required");
    }
    const uses=options.uses===undefined?0:range(options.uses,Number.MAX_SAFE_INTEGER);
    const [d,w]=records(devices,wires);
    const forced=policy==="prism";
    const delegate=!["auto","prism","compiled","scalar","segments"].includes(policy);
    const parent=relay.compile(d,w,delegate?policy:"auto",delegate?options:{uses});
    const banks=new Map(),failed=new Map();
    let board,reason="",current=null,builds=0,requests=0;
    try{board=prepare(d,w)}catch(e){if(!(e instanceof Refusal))throw e;reason=e.message}
    const direct=board&&scalar.create(board);
    const quiet=board&&w.length===0&&!board.publish;
    const cache=quiet?segments.create(board,direct):null;
    const picker=board&&policy==="auto"?chooser.create(board,uses):null;
    function lookup(s){
      if(!board)reject(reason);
      const k=key(s);
      if(failed.has(k))reject(failed.get(k));
      if(!banks.has(k)){
        builds++;
        let model;
        try{model=specialize(board,s.pc,s.regs&65520,cfg)}
        catch(e){
          if(!(e instanceof Refusal))throw e;
          if(failed.size===32)failed.delete(failed.keys().next().value);
          failed.set(k,e.message);
          throw e;
        }
        if(banks.size>=2)banks.delete(banks.keys().next().value);
        banks.set(k,model);
      }
      current=banks.get(k);
      return current;
    }
    function query(states,n,round,wide){
      const max=round?maxRounds:maxClock;
      if(wide){
        if(typeof n!=="bigint"||n<0n)throw RangeError("nonnegative BigInt required");
      }else range(n,max);
      const t=BigInt(n),unit=wide?BigInt:Number;
      const s=board?one(states):null;
      requests++;
      const method=round?"measure":"run";
      const call=(z,time,useBig)=>{
        const fn=parent[method+(useBig?"Big":"")];
        if(!fn)reject("unsupported delegated request");
        return fn(z,useBig?time:Number(time));
      };
      if(delegate||!board){
        if(!delegate&&policy!=="auto"&&policy!=="compiled")reject(reason);
        return finish(call(s?[s]:states,t,delegate?wide:t>max),t,round,unit);
      }
      if(policy==="segments"){
        if(!cache||round)reject("segments requires a quiet clock request");
        const r=cache.solve(s,t,262144n);
        if(!r)reject("segment budget");
        return finish(r,t,false,unit);
      }
      if(!t)return finish(direct(s,0,round,unit,0),t,round,unit);
      const k=key(s),ready=banks.has(k);
      const choice=picker&&t<=max?picker.decide(s,k,Number(t),round,ready):
        {decision:"compiled",reason:picker?"wide":"forced"};
      let q;
      reason="";
      const attempt=fn=>{
        try{return fn()}
        catch(e){if(!(e instanceof Refusal))throw e;if(!reason)reason=e.message;return null}
      };
      function compiled(z,time){
        return lookup(z).answer(z,time,round,BigInt,direct);
      }
      function legacy(z,time,allowOrdinary){
        const b=!allowOrdinary||time>max||time>1048576n;
        const r=call([z],time,b);
        if((round&&r.work.cuts&&!r.hits[0])||(!r.hits[0]&&round&&r.work.rounds!==time&&r.work.rounds!==Number(time)))return null;
        return r;
      }
      if(policy==="scalar"||choice.decision==="dense"){
        if(t>max)reject("scalar horizon");
        if(round)q=attempt(()=>search.direct(board,direct,s,t,true,Number,1048576));
        else q=direct(s,Number(t),false,Number,0);
        if(!q&&policy==="scalar")reject(reason);
      }
      if(!q){
        if(forced)q=compiled(s,t);
        else{
          if(!round&&quiet&&!ready&&t>512n)q=cache.solve(s,t,8192n);
          if(!q&&!ready&&!round&&banks.size&&t>512n)
            q=search.seek(board,direct,s,t,id=>banks.has(id),(z,m)=>attempt(()=>compiled(z,m)),{anchors:0});
          q??=attempt(()=>compiled(s,t));
          if(!q&&!round&&t>512n){
            q=search.seek(board,direct,s,t,id=>banks.has(id),(z,m)=>
              attempt(()=>compiled(z,m))||attempt(()=>legacy(z,m,false)),cfg);
          }
          if(!q)q=attempt(()=>legacy(s,t,true));
          if(!q)q=search.cycle(board,direct,s,t,round,1048576);
          if(!q&&!round&&quiet)q=cache.solve(s,t,262144n);
          if(!q&&!round&&modules&&cfg.native&&w.length===0&&!board.publish)
            q=require("./native.js").query(board,s,t);
          if(!q)reject(reason||"no complete route");
        }
      }
      if(reason)q.work.prismRefusal=reason;
      if(picker&&t<=max)picker.record(k,Number(t),round,q,choice.decision==="dense"&&q.work.mode!=="dense"?{decision:"compiled"}:choice);
      q.work.prismSelection={...choice,mode:q.work.mode};
      return finish(q,t,round,unit);
    }
    function info(){
      let live=0;
      for(const v of banks.values())live+=v.info().retained;
      return {policy,options:{...cfg},live,banks:banks.size,builds,requests,reason,
        profiles:0,retained:0,...current?.info()};
    }
    return {run:(s,n)=>query(s,n,false,false),runBig:(s,n)=>query(s,n,false,true),
      measure:(s,n)=>query(s,n,true,false),measureBig:(s,n)=>query(s,n,true,true),
      certificate:s=>structuredClone(lookup(one(s)).cert),info};
  }
  return {compile,Refusal};
})();
if(typeof module!=="undefined")module.exports=Continuity;
