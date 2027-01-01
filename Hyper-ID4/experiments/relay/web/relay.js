"use strict";
const Relay=(()=>{
  const modules=typeof module!=="undefined";
  const {previous,direct,chooser,maxClock,maxRounds,Refusal,reject,range,records,
    one,prepare,tables,diagram}=modules?require("../../confluence/web/stages.js"):Stages;
  const graph=modules?require("../../steward/web/graph.js"):StewardGraph;
  const scalar=modules?require("../../steward/web/scalar.js"):StewardScalar;
  function compile(devices,wires,policy="auto",options={}){
    if(!["auto","compiled","steward","scalar"].includes(policy))
      return (modules?require("../../weave/web/weave.js"):Weave).compile(devices,wires,policy,options);
    const cfg={};
    for(const [k,v,max] of [["roots",8,64],["slots",4096,8192]]){
      cfg[k]=options[k]===undefined?v:range(options[k],max);
      if(!cfg[k])throw RangeError("positive graph limit required");
    }
    for(const k of ["share","interior","project","adaptive"]){
      cfg[k]=options[k]===undefined?true:options[k];
      if(typeof cfg[k]!=="boolean")throw TypeError("boolean switch required");
    }
    const uses=options.uses===undefined?0:range(options.uses,Number.MAX_SAFE_INTEGER);
    const [d,w]=records(devices,wires),dense=direct.compile(d,w,"dense");
    let board,reason="",old,current=null,builds=0,reuses=0,requests=0,stepper,selection;
    const legacy=()=>old??=previous.compile(d,w,"auto",{uses});
    try{board=prepare(d,w)}catch(e){if(!(e instanceof Refusal))throw e;reason=e.message}
    const banks=new Map(),key=s=>65536*s.pc+(s.regs&65520);
    const picker=board&&policy==="auto"?chooser.create(board,uses):null;
    function lookup(s){
      if(!board)reject(reason);
      const k=key(s);
      if(!banks.has(k)){
        builds++;
        if(banks.size>=2)banks.delete(banks.keys().next().value);
        try{
          const image=tables(board,s.pc,s.regs&65520);
          image.cert.method="steward";
          const owned=new Set(image.stages.map(st=>st.digit));
          image.cert.passive=Array.from({length:16},(_,i)=>i).filter(i=>!owned.has(i));
          banks.set(k,image);
        }catch(e){
          if(!(e instanceof Refusal))throw e;
          banks.set(k,{error:e.message});
        }
      }else reuses++;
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
      const fallback=()=>{
        if(policy==="steward"||policy==="scalar")reject(reason);
        try{
          const r=legacy()[method](s?[s]:states,n);
          r.work.stewardRefusal=reason;
          return r;
        }catch(e){if(e instanceof previous.Refusal)reject(reason);throw e}
      };
      requests++;
      if(!board)return fallback();
      const unit=wide?BigInt:Number;
      const k=key(s),ready=banks.has(k)&&!banks.get(k).error;
      const choice=picker&&!wide?picker.decide(s,k,n,round,ready):
        {decision:policy==="scalar"?"dense":"compiled",reason:picker?"wide":"forced"};
      let q;
      if(choice.decision==="dense"){
        if(wide&&n>(round?maxRounds:maxClock))reject("scalar horizon");
        stepper??=scalar.create(board);
        q=stepper(s,Number(n),round,unit,banks.get(key(s))?.index?.retained()||0);
      }else{
        try{
          const image=lookup(s);
          let seed=s;
          const passive=image.cert.passive;
          if(cfg.project&&passive.length){
            seed={...s,ram:s.ram.slice()};
            for(const i of passive)seed.ram[i]=0;
          }
          image.index??=graph.index(image,cfg);
          q=image.index.ask(seed,BigInt(n),round,unit,(state,m)=>dense.run([state],m));
          if(seed!==s)for(const i of passive)q.states[0].ram[i]=s.ram[i];
          q.work.projected=seed!==s;
        }catch(e){
          if(!(e instanceof Refusal))throw e;
          reason=e.message;
          q=fallback();
        }
      }
      if(picker&&!wide)picker.record(k,n,round,q,choice);
      selection={...choice,dense:choice.decision==="dense",mode:q.work.mode};
      q.work.selection={...selection};
      return q;
    }
    function info(){
      const c=current?.cert;
      let live=0;
      for(const image of banks.values())if(image.index)live+=image.index.retained();
      return {policy,limits:{...cfg},live,retained:0,roots:0,join:null,reason,requests,builds,reuses,
        method:c?.method,peak:c?.peak,rows:c?.rows||0,classes:c?.classes||0,branches:c?.branches||0,
        stages:c?.stages.length||0,passive:c?.passive.slice()||[],intervals:0,graph:[],depth:0,dropped:0,
        scans:0,hits:0,bypassed:0,disabled:0,selection:selection?{...selection}:null,...current?.index?.info()};
    }
    return {run:(s,n)=>query(s,n,false,false),runBig:(s,n)=>query(s,n,false,true),
      measure:(s,n)=>query(s,n,true,false),measureBig:(s,n)=>query(s,n,true,true),
      certificate:s=>structuredClone(lookup(one(s)).cert),diagram:s=>diagram(lookup(one(s))),info};
  }
  return {compile,Refusal};
})();
if(typeof module!=="undefined")module.exports=Relay;
