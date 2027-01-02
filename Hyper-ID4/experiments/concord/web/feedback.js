"use strict";
const {isDeepStrictEqual:equal}=require("node:util");
const {ensure,num,shape,event}=require("../../mosaic/web/schema.js");
const {time}=require("../../mosaic/web/state.js");
const {Refusal}=require("../../helix/web/clock.js");
const {controls}=require("../../lattice/web/clocks.js");
const {discover}=require("../../residue/web/discover.js");
const {receiver}=require("../../invariant/web/receiver.js");
const {signal}=require("./signal.js");
const now=()=>process.hrtime.bigint();
const limits={steps:32768,lifts:131072,space:4000000,work:48000000,tape:262144};
function allocation(options){
  shape(options,Object.keys(limits));
  const budget={...limits};
  for(const k in limits)if(Object.hasOwn(options,k))budget[k]=num(options[k],1,limits[k]);
  return budget;
}
function build(plan,input,options={},claim){
  const started=now(),{program}=plan,{nodes,wires}=program;
  const budget=allocation(options);
  const initial={...budget},s=plan.native(input,0n).state;
  const stats={accepted:false,reason:"",transient:0n,periods:[],local:[],islands:0,fibers:0};
  const proof={type:"Signals",program,groups:[],receivers:[]},low=[],runs=[];
  const phases=wires.map(w=>w.every===1?0n:s.parts[w.from].pulses%BigInt(w.every));
  let sources;
  try{
    if(nodes.some(n=>n.kind!=="machine"))throw new Refusal("cell");
    const {compile}=require("../../lattice/web/split.js");
    const system=controls(program,s,budget,proof);
    sources=system.sources;
    stats.periods=proof.groups.map(({clock:c})=>BigInt(c.end-c.lead));
    stats.islands=stats.periods.length;
    for(let i=0;i<nodes.length;i++){
      let law;
      const grant={...budget};
      try{law=signal(i,system,program,s,grant)}
      catch(e){if(!(e instanceof Refusal))throw e}
      for(const k in grant)budget[k]=Math.max(0,grant[k]);
      if(!law){
        const view=discover(i,system,program,s,budget);
        law=receiver(i,system,program,s,budget,compile,view);
      }
      if(law.guard)low.push(i);
      stats.local.push(law.info);
      if(law.settle>stats.transient)stats.transient=law.settle;
      proof.receivers.push(law.proof);
      runs.push(law.advance);
    }
    proof.entry={control:s.parts.map(p=>[p.q,p.age]),phases,low:low.map(i=>[i,s.parts[i].x.map(v=>v&3)])};
    if(claim!==undefined)ensure(equal(claim,proof),"receiver proof mismatch");
    stats.fibers=low.length;
    stats.accepted=true;
  }catch(e){
    if(claim!==undefined||!(e instanceof Refusal))throw e;
    stats.reason=e.message;
  }
  for(const k in limits)stats[k]=initial[k]-Math.max(0,budget[k]);
  stats.buildNs=Number(now()-started);
  function eligible(x){
    if(!stats.accepted)return false;
    for(let i=0;i<nodes.length;i++)if(s.parts[i].q!==x.parts[i].q||s.parts[i].age!==x.parts[i].age)return false;
    for(let j=0;j<wires.length;j++){
      const w=wires[j];
      if(w.every>1&&x.parts[w.from].pulses%BigInt(w.every)!==phases[j])return false;
    }
    for(const i of low){
      const a=x.parts[i].x,b=s.parts[i].x;
      for(let j=0;j<a.length;j++)if((a[j]^b[j])&3)return false;
    }
    return true;
  }
  function matches(x){
    if(!stats.accepted)return false;
    try{return eligible(plan.native(x,0n).state)}
    catch(e){
      if(e instanceof RangeError||e instanceof TypeError)return false;
      throw e;
    }
  }
  function advance(x,t,w){
    if(!stats.accepted)return plan.advance(x,t,w);
    const state=plan.native(x,0n).state;
    time(state.t+time(t));
    if(!eligible(state))return plan.advance(x,t,w);
    let stop=t,hit=null;
    if(w!=null){
      shape(w,["node","event"]);
      const id=num(w.node,0,nodes.length-1);
      event(nodes[id],w.event);
      const at=sources[id].first;
      if(at!==undefined&&at<=stop){stop=at;hit={node:id,event:"pulse",lanes:[],t:state.t+at}}
    }
    let skipped=stop;
    for(let i=0;i<nodes.length;i++){
      const p=state.parts[i],v=sources[i].at(stop),a=stats.local[i];
      p.q=v.q|0;p.age=v.age;p.rounds+=v.rounds;p.pulses+=v.pulses;
      p.x=runs[i](p.x,stop).map(a=>a|0);
      const covered=stop>a.head?(stop-a.head)/a.period*a.period:0n;
      if(covered<skipped)skipped=covered;
    }
    for(let j=0;j<wires.length;j++){
      const w=wires[j],h=BigInt(w.phase),d=BigInt(w.every);
      state.counts[j]+=(state.parts[w.from].pulses+h)/d-(x.parts[w.from].pulses+h)/d;
    }
    state.t+=stop;
    return {state,hit,work:{route:"feedback",cuts:0,skipped,calls:0n,clocks:0n}};
  }
  const cost=()=>Object.fromEntries(["accepted","reason","buildNs",...Object.keys(limits)].map(k=>[k,stats[k]]));
  return Object.freeze({cost,advance,matches,info:()=>structuredClone(stats),proof:()=>stats.accepted?structuredClone(proof):null});
}
module.exports={build,allocation};
