"use strict";
const {stamp}=require("./cycle.js");
const {ensure,num,shape}=require("./schema.js");
const now=()=>process.hrtime.bigint();
function adaptive(engine,contract,options={}){
  shape(options,["uses","attempts","profiles"]);
  const {uses=1,attempts=128,profiles=4}=options;
  num(uses,1,1000000);num(attempts,1,4096);num(profiles,1,16);
  const entries=new Map();
  const totals={requests:0,trials:0,rejected:0,trialNs:0,errors:0,compiled:0,local:0};
  function advance(state,dt,watch){
    const {state:s}=contract.begin(state,dt,watch);
    const k=JSON.stringify(stamp(engine.program,s),(_,v)=>typeof v==="bigint"?String(v):v);
    const x=entries.get(k)??{last:0n,n:0,growth:0,local:0,cuts:0,fold:0,built:null,tried:false};
    if(entries.has(k))entries.delete(k);
    else if(entries.size===profiles)entries.delete(entries.keys().next().value);
    entries.set(k,x);
    const prior=x.last;
    if(x.n)x.growth=dt>prior?x.growth+1:0;
    const reuse=Math.max(uses-x.n,1+Math.min(x.growth,4));
    const ratio=prior?Number(dt*100n/prior)/100:1;
    const predicted=x.cuts*Math.min(1e6,ratio);
    const cost=attempts*engine.program.nodes.length;
    const price=x.local*Math.min(1e6,ratio);
    const attempt=()=>{
      if(x.tried)return;
      x.tried=true;
      totals.trials++;
      const begin=now();
      try{
        const p=engine.product(s,{attempts});
        if(p.factors.some(f=>f.claim))x.built=p;
        else totals.rejected++;
      }catch(error){
        if(!(error instanceof RangeError))throw error;
        totals.errors++;
      }finally{totals.trialNs+=Number(now()-begin)}
    };
    if(predicted*reuse>cost&&dt>=prior)attempt();
    const project=x.built&&(!x.fold||x.fold<price||x.n%16===0);
    const begin=now();
    let r,used=false;
    try{
      if(project){r=x.built.advance(s,dt,watch);used=true}
      else r=engine.advance(s,dt,watch);
    }catch(e){
      if(!(e instanceof RangeError)||!["interaction budget exhausted","event budget exhausted"].includes(e.message))throw e;
      totals.errors++;
      if(project)r=engine.advance(s,dt,watch);
      else{
        attempt();
        if(!x.built)throw e;
        r=x.built.advance(s,dt,watch);used=true;
      }
    }
    const ns=Number(now()-begin);
    ensure(r.hit||r.state.t===s.t+dt,"incomplete answer");
    if(used){
      totals.compiled++;x.fold=x.fold?(3*x.fold+ns)/4:ns;
    }else{
      totals.local++;x.local=ns;x.cuts=r.work.cuts;
    }
    totals.requests++;x.last=dt;x.n++;
    r.work.route=used?"product":"local";
    return r;
  }
  return Object.freeze({advance,info:()=>({...totals,profiles:entries.size})});
}
module.exports={adaptive};
