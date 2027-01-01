"use strict";
const {isDeepStrictEqual:same}=require("node:util");
const {ensure}=require("./schema.js");
function signature(program,state){
  const a=[];
  for(let i=0;i<program.nodes.length;i++){
    const node=program.nodes[i],u=state.parts[i];
    if(node.kind==="machine"){
      const group=[u.q,u.age];
      for(const w of program.wires)if(w.from===i&&w.every>1)group.push(u.pulses%BigInt(w.every));
      a.push(group);
    }else{
      const c=node.config,t=state.t;
      const group=[u.q.slice(),u.turn,u.enabled.slice(),u.packing,t%BigInt(c.period)];
      for(const lane of c.lanes)group.push(t%BigInt(lane.period));
      a.push(group);
    }
  }
  return a;
}
function validate(program,s,c,run){
  for(const {action:a} of program.wires)if(a.op==="xor"){
    const diff=((1^a.value)-a.value+16)%16;
    for(let v=1;v<16;v++)ensure(((v^a.value)-((v-1)^a.value)+16)%16===diff,"non-affine wire");
  }
  const seed=structuredClone(s);
  let width=0;
  for(const p of seed.parts)if(p.x)width=Math.max(width,p.x.length);
  else{
    p.bus=15;p.shipped.fill(0n);p.blocked.fill(0n);p.idle=0n;
  }
  const start=run(seed,c.lead).state;
  const origin=start.parts.map((p,i)=>p.x?.map((_,j)=>(i+3*j+1)%16));
  function probe(j){
    const v=structuredClone(start);
    for(const [i,x] of v.parts.entries())if(x.x)x.x=origin[i].map((k,h)=>(k+Number(h===j))%16);
    const y=run(v,c.span).state;
    ensure(same(signature(program,y),c.guard),"control changed after period");
    return y;
  }
  ensure(same(signature(program,start),c.guard),"entry guard");
  const out=probe(-1),images=Array.from({length:width},(_,j)=>probe(j));
  const diff=(b,a)=>b.map((v,i)=>v-a[i]);
  const effects=out.parts.map((p,i)=>{
    const u=start.parts[i];
    if(!p.x)return {type:"Translation",bus:(p.bus+16-u.bus)%16,
      shipped:diff(p.shipped,u.shipped),blocked:diff(p.blocked,u.blocked),idle:p.idle-u.idle};
    const matrix=p.x.map((v,r)=>{
      const row=p.x.map((_,k)=>(images[k].parts[i].x[r]+16-v)%16);
      const value=row.reduce((a,b,k)=>a+b*origin[i][k],0);
      row.push((v+16-value%16)%16);
      return row;
    });
    return {type:"AffinePower",matrix,rounds:p.rounds-u.rounds,pulses:p.pulses-u.pulses};
  });
  const verified={type:"ControlCycle",program,entry:signature(program,seed),guard:signature(program,start),
    counts:diff(out.counts,start.counts),calls:out.calls-start.calls,clocks:out.clocks-start.clocks,
    span:c.span,lead:c.lead,effects};
  ensure(same(c,verified),"false control cycle");
  return verified;
}
module.exports={validate};
