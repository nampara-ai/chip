"use strict";
const dispatcher=require("../../dispatch/web/compiler.js");
const prior=require("../../projection/web/projection.js");
const weighted=require("../web/weighted.js");
const {features}=require("./features.js");
const model=require("./prices.json");
const names=["dispatch","projection","weighted"];
function copy(w){
  const out={};
  for(const k of ["op","pc","regs","flags"])if(w[k]!==undefined)out[k]=w[k].slice();
  if(w.ram!==undefined)out.ram=w.ram.map(a=>a.slice());
  return out;
}
function compile(devices,wires,policy="auto",options={}){
  if(policy!=="auto")return weighted.compile(devices,wires,policy,options);
  const hint=options.uses===undefined?0:options.uses;
  if(!Number.isSafeInteger(hint)||hint<0)throw RangeError("uses");
  const plans=[dispatcher.compile(devices,wires),null,null];
  const d=devices.map(u=>({rom:u.rom.slice(),watches:u.watches.map(copy),publish:u.publish}));
  const links=wires.map(w=>({...w}));
  let vector,decision=null,calls=0,gap=Infinity;
  const spent=[false,false,false],residual=[1,1,1];
  function price(limit){
    vector??=features(d,links);
    vector[10]=Math.min(limit,gap);
    let v=model.tree;
    while(v.length===4)v=vector[v[0]]<v[1]?v[2]:v[3];
    const uses=hint?Math.max(1,hint-calls):1;
    let best=Infinity,index=0,estimate,setup,saving,warm,base,baseWarm,baseStart,breakEven=null;
    for(let i=0;i<3;i++){
      const next=v[2*i+1]*residual[i];
      const start=spent[i]?0:Math.max(0,v[2*i]-v[2*i+1]);
      const total=start+uses*next;
      if(!i){base=total;baseWarm=next;baseStart=start}
      if(total<best||i===2&&limit>model.cap){
        best=estimate=total;
        index=i;
        setup=start;
        saving=base-best;
        warm=v[2*i+1];
        breakEven=baseWarm>next?Math.max(1,Math.ceil((start-baseStart)/(baseWarm-next))):null;
      }
    }
    return {index,chosen:names[index],uses,setup,saving,estimate,warm,breakEven,
      reason:limit>model.cap?"beyond training range":"calibrated portfolio"};
  }
  function exact(){
    return plans[2]??=weighted.compile(d,links,"weighted");
  }
  function run(states,t){
    const q=price(t),i=q.index;
    const start=performance.now();
    if(i===1)plans[1]??=prior.compile(d,links,"auto",{uses:hint?q.uses:0});
    if(i===2)exact();
    const r=plans[i].run(states,t);
    const ns=Math.max(1,Math.round((performance.now()-start)*1e6));
    if(spent[i]){
      const ratio=Math.max(0.25,Math.min(4,ns/q.warm));
      residual[i]=(3*residual[i]+ratio)/4;
    }
    if(r.hits.some(Boolean))gap=Number.isFinite(gap)?(gap+3*r.elapsed)/4:r.elapsed;
    else if(r.elapsed)gap=Math.max(gap,r.elapsed);
    spent[i]=true;
    calls++;
    decision={...q,actual:ns};
    r.work.compiled??=0;
    r.work.decision={...decision};
    return r;
  }
  function measure(states,rounds){
    const r=exact().measure(states,rounds);
    spent[2]=true;
    calls++;
    decision={...r.work.decision};
    return r;
  }
  return {run,measure,certificate:(s,n)=>exact().certificate(s,n),
    info:()=>({...plans[2]?.info(),decision:decision&&{...decision},calls,gap})};
}
module.exports={compile};
