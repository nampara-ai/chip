"use strict";
const {isDeepStrictEqual:equal}=require("node:util");
const {ensure,num,shape,event}=require("../../mosaic/web/schema.js");
const {time}=require("../../mosaic/web/state.js");
const {Refusal}=require("../../helix/web/clock.js");
const {controls}=require("../../lattice/web/clocks.js");
const {volume}=require("../../residue/web/discover.js");
const {finite}=require("./finite.js");
const {phases:ordered}=require("./phases.js");
const parent=require("../web/concord.js");
const {allocation}=require("../web/feedback.js");
const now=()=>process.hrtime.bigint();
function build(plan,input,options={}){
  const started=now(),{program}=plan,{nodes,wires}=program;
  const budget=allocation(options);
  const initial={...budget},s=plan.native(input,0n).state;
  const stats={accepted:false,reason:"",transient:0n,periods:[],local:[],islands:0,fibers:0};
  const proof={type:"Lift",program,groups:[],receivers:[]},runs=[];
  const phases=wires.map(w=>w.every===1?0n:s.parts[w.from].pulses%BigInt(w.every));
  let sources;
  try{
    if(nodes.some(n=>n.kind!=="machine"))throw new Refusal("cell");
    const system=controls(program,s,budget,proof);
    sources=system.sources;
    stats.periods=proof.groups.map(({clock:c})=>BigInt(c.end-c.lead));
    stats.islands=stats.periods.length;
    for(let i=0;i<nodes.length;i++){
      const z=volume(sources[i],sources,program.wires,system.incoming[i],s);
      const method=z.entries+z.deliveries<=BigInt(budget.tape)?finite:ordered;
      const law=method(i,system,program,s,budget);
      stats.local.push(law.info);
      if(law.settle>stats.transient)stats.transient=law.settle;
      proof.receivers.push(law.proof);
      runs.push(law.advance);
    }
    proof.entry={control:s.parts.map(p=>[p.q,p.age]),phases};
    stats.accepted=true;
  }catch(e){
    if(!(e instanceof Refusal))throw e;
    stats.reason=e.message;
  }
  for(const k in initial)stats[k]=initial[k]-Math.max(0,budget[k]);
  stats.buildNs=Number(now()-started);
  function eligible(x){
    if(!stats.accepted)return false;
    for(let i=0;i<nodes.length;i++)if(s.parts[i].q!==x.parts[i].q||s.parts[i].age!==x.parts[i].age)return false;
    for(let j=0;j<wires.length;j++){
      const w=wires[j];
      if(w.every>1&&x.parts[w.from].pulses%BigInt(w.every)!==phases[j])return false;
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
  const cost=()=>Object.fromEntries(["accepted","reason","buildNs",...Object.keys(initial)].map(k=>[k,stats[k]]));
  return Object.freeze({cost,advance,matches,info:()=>structuredClone(stats),proof:()=>stats.accepted?structuredClone(proof):null});
}
function compile(spec,options){
  const p=parent.compile(spec,options);
  if(options!==undefined||p.program.nodes.some(n=>n.kind!=="machine"))return p;
  function feedback(s,cap){
    const law=build(p,s,cap);
    return law.cost().accepted?law:p.feedback(s,cap);
  }
  function verifyFeedback(s,claim,cap){
    if(claim?.type!=="Lift")return p.verifyFeedback(s,claim,cap);
    const law=build(p,s,cap);
    ensure(law.cost().accepted&&equal(law.proof(),structuredClone(claim)),"lift mismatch");
    return law;
  }
  function session(opts){
    const base=p.session(opts);
    let last,attempts=0,hits=0;
    function advance(s,t,w){
      if(t>1000000000n){
        if(last?.matches(s)){hits++;return last.advance(s,t,w)}
        attempts++;
        const law=build(p,s);
        if(law.cost().accepted){last=law;return law.advance(s,t,w)}
      }
      return base.advance(s,t,w);
    }
    return Object.freeze({advance,info:()=>({attempts,hits,base:base.info()})});
  }
  let current;
  const automatic=()=>current??=session();
  return Object.freeze({...p,session,feedback,verifyFeedback,
    advance:(...args)=>automatic().advance(...args),info:()=>automatic().info()});
}
module.exports={compile,build};
