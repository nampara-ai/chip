"use strict";
const Prism=(()=>{
  const modules=typeof module!=="undefined";
  const {chooser,maxClock,maxRounds,Refusal,reject,range,records,one,prepare}=modules?require("../../confluence/web/stages.js"):Stages;
  const relay=modules?require("../../relay/web/relay.js"):Relay;
  const scalar=modules?require("../../steward/web/scalar.js"):StewardScalar;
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
    const cert={method:"prism",entry,upper,phase:board.mask,delay,erased,rank,coupled,passive:indices(passive),
      nodes:image.d.size(),instructions:image.steps,cyclic:image.cyclic,...image.bounds,
      components:components.map(g=>({bits:g.bits,basis:g.basis,rank:g.rank,coupled:g.coupled,
        rewards:g.terms.map(t=>t.i),public:!!g.hit}))};
    image.d.discard();
    const index=orbits.create(image,model,cfg);
    function answer(s,t,round,unit,direct){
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
  function compile(devices,wires,policy="auto",options={}){
    if(!["auto","prism","compiled"].includes(policy))return relay.compile(devices,wires,policy,options);
    const cfg={};
    for(const k of ["erase","symmetry","split"]){
      cfg[k]=options[k]===undefined?true:options[k];
      if(typeof cfg[k]!=="boolean")throw TypeError("boolean switch required");
    }
    for(const [k,max] of [["limit",4096],["slots",16384]]){
      cfg[k]=options[k]===undefined?max:range(options[k],max);
      if(!cfg[k])throw RangeError("positive size required");
    }
    const uses=options.uses===undefined?0:range(options.uses,Number.MAX_SAFE_INTEGER);
    const [d,w]=records(devices,wires);
    const parent=relay.compile(d,w,"auto",{uses});
    const banks=new Map(),key=s=>65536*s.pc+(s.regs&65520);
    let board,reason="",current=null,builds=0,requests=0;
    try{board=prepare(d,w)}catch(e){if(!(e instanceof Refusal))throw e;reason=e.message}
    const direct=board&&scalar.create(board);
    const picker=board&&policy==="auto"?chooser.create(board,uses):null;
    function lookup(s){
      if(!board)reject(reason);
      const k=key(s);
      if(!banks.has(k)){
        builds++;
        if(banks.size>=2)banks.delete(banks.keys().next().value);
        try{banks.set(k,specialize(board,s.pc,s.regs&65520,cfg))}
        catch(e){
          if(!(e instanceof Refusal))throw e;
          banks.set(k,{error:e.message});
        }
      }
      current=banks.get(k);
      reason=current.error||"";
      if(reason)reject(reason);
      return current;
    }
    function query(states,n,round,wide){
      if(wide){
        if(typeof n!=="bigint"||n<0n)throw RangeError("nonnegative BigInt required");
      }else range(n,round?maxRounds:maxClock);
      const method=(round?"measure":"run")+(wide?"Big":"");
      const s=board?one(states):null;
      function fallback(){
        if(policy==="prism")reject(reason);
        const r=parent[method](s?[s]:states,n);
        r.work.prismRefusal=reason;
        return r;
      }
      requests++;
      if(!board)return fallback();
      const k=key(s),ready=banks.has(k)&&!banks.get(k).error;
      const choice=picker&&!wide?picker.decide(s,k,n,round,ready):
        {decision:"compiled",reason:picker?"wide":"forced"};
      let q;
      if(choice.decision==="dense")q=direct(s,n,round,Number,0);
      else{
        try{q=lookup(s).answer(s,BigInt(n),round,wide?BigInt:Number,direct)}
        catch(e){
          if(!(e instanceof Refusal))throw e;
          reason=e.message;
          q=fallback();
        }
      }
      if(picker&&!wide)picker.record(k,n,round,q,choice);
      q.work.prismSelection={...choice,mode:q.work.mode};
      return q;
    }
    function info(){
      let live=0;
      for(const v of banks.values())live+=v.info?.().retained||0;
      return {policy,options:{...cfg},live,banks:banks.size,builds,requests,reason,
        profiles:0,retained:0,...current?.info?.()};
    }
    return {run:(s,n)=>query(s,n,false,false),runBig:(s,n)=>query(s,n,false,true),
      measure:(s,n)=>query(s,n,true,false),measureBig:(s,n)=>query(s,n,true,true),
      certificate:s=>structuredClone(lookup(one(s)).cert),info};
  }
  return {compile,Refusal};
})();
if(typeof module!=="undefined")module.exports=Prism;
