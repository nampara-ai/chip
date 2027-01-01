"use strict";
const {ensure}=require("../../mosaic/web/schema.js");
const {time}=require("../../mosaic/web/state.js");
const {stamp}=require("../../mosaic/web/cycle.js");
const {isDeepStrictEqual:equal}=require("node:util");
function payload(s){
  return s.parts.map(p=>p.x?p.x.slice():p.bus);
}
function match(s,key){
  if(s.parts.length!==key.length)return false;
  for(let i=0;i<key.length;i++){
    const p=s.parts[i],a=key[i];
    if(p.x){
      if(p.x.length!==a.length)return false;
      for(let j=0;j<a.length;j++)if(a[j]!==p.x[j])return false;
    }else if(p.bus!==a)return false;
  }
  return true;
}
function returnLaw(engine,program,s,lead,period){
  ensure(period>0n);
  const pre=engine.native(s,lead);
  const lap=engine.native(pre.state,period);
  const a=pre.state,b=lap.state;
  if(!equal(stamp(program,a),stamp(program,b))||!match(b,payload(a)))return null;
  const key=payload(s),guard=structuredClone(s.parts);
  const phases=program.nodes.map(()=>[]);
  for(const w of program.wires)if(w.every>1)phases[w.from].push(BigInt(w.every));
  const origin=s.t;
  function bound(input){
    if(!match(input,key))return false;
    for(let i=0;i<guard.length;i++){
      const u=guard[i],v=input.parts[i];
      if(u.x){
        if(v.q!==u.q||v.age!==u.age)return false;
        for(const d of phases[i])if((u.pulses-v.pulses)%d)return false;
      }else{
        const c=program.nodes[i].config,dt=input.t-origin;
        if(u.turn!==v.turn||u.packing!==v.packing||dt%BigInt(c.period))return false;
        for(let j=0;j<u.q.length;j++){
          if(u.q[j]!==v.q[j]||u.enabled[j]!==v.enabled[j]||dt%BigInt(c.lanes[j].period))return false;
        }
      }
    }
    return true;
  }
  const diff=(x,y)=>y.map((v,i)=>v-x[i]);
  const increments=b.parts.map((y,i)=>{
    const x=a.parts[i];
    return x.x?{rounds:y.rounds-x.rounds,pulses:y.pulses-x.pulses}:
      {idle:y.idle-x.idle,shipped:diff(x.shipped,y.shipped),blocked:diff(x.blocked,y.blocked)};
  });
  const counts=diff(a.counts,b.counts);
  const calls=b.calls-a.calls,clocks=b.clocks-a.clocks;
  const eligible=(input,t)=>t>=lead+period&&bound(input);
  function advance(input,t){
    time(time(input.t)+time(t));
    ensure(eligible(input,t),"return guard failed");
    const n=(t-lead)/period;
    const result=engine.native(input,t-period*n);
    const z=result.state;
    z.t+=period*n;z.clocks+=n*clocks;z.calls+=n*calls;
    for(let j=0;j<counts.length;j++)z.counts[j]+=n*counts[j];
    for(let i=0;i<increments.length;i++){
      const e=increments[i],p=z.parts[i];
      if(p.x){p.rounds+=n*e.rounds;p.pulses+=n*e.pulses}
      else{
        p.idle=time(p.idle+n*e.idle);
        for(let j=0;j<e.blocked.length;j++){
          p.blocked[j]=time(p.blocked[j]+n*e.blocked[j]);
          p.shipped[j]=time(p.shipped[j]+n*e.shipped[j]);
        }
      }
    }
    Object.assign(result.work,{route:"orbit",reused:true,skipped:period*n,lead,period,
      calls:z.calls-input.calls,clocks:z.clocks-input.clocks});
    return result;
  }
  return {eligible,advance};
}
module.exports={returnLaw};
