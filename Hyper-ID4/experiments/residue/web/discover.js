"use strict";
const {coordinates}=require("../../axis/web/coordinates.js");
const {gcd}=require("../../axis/web/phases.js");
const {charge}=require("../../helix/web/clock.js");
const {infer}=require("./memory.js");
const lcm=(a,b)=>a/gcd(a,b)*b;
function volume(home,sources,wires,ids,s){
  let span=home.period,head=home.head;
  for(const j of ids){
    const w=wires[j],src=sources[w.from],d=BigInt(w.every);
    if(src.pulses)span=lcm(span,src.period*(d/gcd(d,src.pulses)));
    if(src.head>head)head=src.head;
  }
  const end=head+span,entries=home.at(end).rounds;
  let deliveries=0n;
  for(const j of ids){
    const w=wires[j],src=sources[w.from],d=BigInt(w.every);
    const v=s.parts[w.from].pulses+BigInt(w.phase);
    deliveries+=(v+src.at(end).pulses)/d-v/d;
  }
  return {entries,deliveries,head,span};
}
function discover(i,system,program,s,budget){
  const ids=system.incoming[i],width=s.parts[i].x.length;
  const {sources}=system,{wires}=program,home=sources[i];
  charge(budget,"work",ids.length*(1+ids.length));
  const estimate=sub=>volume(home,sources,wires,sub,s);
  const total=estimate(ids),{entries,deliveries}=total;
  const dense=entries<=16n*(deliveries+1n);
  const cost=BigInt((width+1)**3)*4n*(dense?entries:deliveries+1n);
  const heavy=ids.length>0&&(entries>262144n||deliveries>262144n||entries>2048n&&cost>48000000n);
  const group={width,ports:ids.length,split:false,coupled:false,terms:[{width,...total}]};
  if(!heavy)return {group};
  const cert=infer(i,system,program,s,total,budget);
  if(cert){
    group.memory={rows:cert.rows,deliveries:cert.deliveries};
    return {group,cert};
  }
  if(ids.length<2)return {group};
  const plan=coordinates(i,system,program,s,budget);
  if(plan.terms.length===1){
    group.coupled=true;
    return {group,plan};
  }
  group.split=true;
  const ranks=new Map(plan.ports.map(p=>[p.j,plan.spaces[p.index].diag.filter(d=>d<16).length]));
  group.terms=plan.terms.map(({ids})=>({
    width:ids.length?Math.max(1,Math.min(width,ids.reduce((n,j)=>n+ranks.get(j),0))):width,
    ...estimate(ids)
  }));
  return {group,plan};
}
module.exports={discover,volume};
