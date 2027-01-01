"use strict";
const {isDeepStrictEqual:equal}=require("node:util");
const {ensure}=require("../../mosaic/web/schema.js");
const {time}=require("../../mosaic/web/state.js");
const {returnLaw}=require("../../strata/web/return.js");
const now=()=>process.hrtime.bigint();
function dimension({nodes,wires}){
  let width=0;
  for(const n of nodes){
    ensure(n.kind==="machine","anchor: unsupported node");
    width=Math.max(width,n.width);
  }
  for(const {action:a} of wires)if(a.op==="xor"){
    const b=a.value,m=((1^b)-b)&3,d=((4^b)-b)&15;
    for(let x=0;x<16;x++){
      ensure(((x^b)&3)===((b+x*m)&3),"anchor: invalid low map");
      ensure((((x+4)&15)^b)===(((x^b)+d)&15),"anchor: invalid difference");
    }
  }
  return width;
}
function snapshot({wires},s){
  return {
    states:s.parts.map(({q,age,x})=>({q,age,x})),
    residues:wires.map(w=>s.parts[w.from].pulses%BigInt(w.every))
  };
}
function scan({nodes,wires},entry,work){
  const n=nodes.length;
  const q=Uint8Array.from(entry.states,p=>p.q);
  const at=Int32Array.from(entry.states,(p,i)=>nodes[i].rows[p.q].delay-p.age);
  const emit=new Uint8Array(n);
  const phase=Int32Array.from(entry.residues,(v,j)=>(Number(v)+wires[j].phase)%wires[j].every);
  const lastQ=q.slice(),lastAt=at.slice(),lastPhase=phase.slice();
  let checkpoint=0;
  function match(dt){
    for(let i=0;i<n;i++)if(lastQ[i]!==q[i]||at[i]-lastAt[i]!==dt)return false;
    for(let j=0;j<phase.length;j++)if(phase[j]!==lastPhase[j])return false;
    return true;
  }
  const end=Number(work.lead+work.period);
  for(let cuts=1;cuts<=work.checks;cuts++){
    let t=at[0];
    for(let i=1;i<n;i++)t=Math.min(t,at[i]);
    ensure(t<=end,"anchor: control deadline mismatch");
    emit.fill(0);
    for(let i=0;i<n;i++)if(at[i]===t){
      const rows=nodes[i].rows,r=rows[q[i]];
      emit[i]=+r.emit;
      q[i]=r.next;
      at[i]=t+rows[q[i]].delay;
    }
    for(let j=0;j<wires.length;j++){
      const w=wires[j];
      if(!emit[w.from]||++phase[j]!==w.every)continue;
      phase[j]=0;
      if(w.action.op==="goto"){
        const i=w.to;
        q[i]=w.action.value;
        at[i]=t+nodes[i].rows[q[i]].delay;
      }
    }
    if(match(t-checkpoint))return {controlLead:BigInt(checkpoint),controlPeriod:BigInt(t-checkpoint),controlCuts:cuts};
    if((cuts&(cuts+1))===0){
      lastQ.set(q);lastAt.set(at);lastPhase.set(phase);
      checkpoint=t;
    }
  }
  throw RangeError("anchor: missing control recurrence");
}
function checkControl(plan,s,lead,period){
  const a=plan.native(s,lead),b=plan.native(a.state,period);
  const x=a.state.parts,y=b.state.parts;
  for(let i=0;i<x.length;i++){
    ensure(x[i].q===y[i].q&&x[i].age===y[i].age,"anchor: bad control");
  }
  for(const w of plan.program.wires){
    ensure((y[w.from].pulses-x[w.from].pulses)%BigInt(w.every)===0n,"anchor: bad residue");
  }
  return a.work.cuts+b.work.cuts;
}
function probeAnchor(plan,start,dt){
  const started=now();
  ensure(time(dt)<=1000000000n,"anchor: budget");
  const answer=plan.orbit(start,dt);
  const probeNs=Number(now()-started);
  if(!answer.work.period)return {answer,build(){
    dimension(plan.program);
    throw RangeError("anchor: no return");
  }};
  const work={...answer.work};
  const parts=start.parts.map(p=>p.x?{...p,x:p.x.slice()}:null);
  const s={...start,parts,counts:start.counts.slice()};
  const captureNs=Number(now()-started);
  return {answer,keys:parts.map(p=>p?.x),build:()=>compile(plan,s,dt,work,probeNs,captureNs)};
}
function anchor(plan,start,dt){
  try{return probeAnchor(plan,start,dt).build()}
  catch(e){
    if(e instanceof RangeError&&e.message==="native event budget exhausted")throw RangeError("anchor: budget");
    throw e;
  }
}
function compile(plan,s,dt,work,probeNs,captureNs){
  const started=now(),{program}=plan;
  const width=dimension(program);
  const {period,lead:originalLead}=work;
  const entry=snapshot(program,s);
  const ctrl=scan(program,entry,work);
  const {controlLead,controlPeriod,controlCuts}=ctrl;
  ensure(checkControl(plan,s,controlLead,controlPeriod)===controlCuts,"anchor: bad event count");
  const bound=controlLead+4n*BigInt(width)*controlPeriod;
  const lead=originalLead<bound?originalLead:bound;
  const law=returnLaw(plan,program,s,lead,period);
  ensure(law,"anchor: failed return");
  const metadata={type:"LatticeAnchor",dt,width,...ctrl,originalLead,bound,lead,period,probeCuts:work.cuts};
  const buildNs=captureNs+Number(now()-started);
  const proof=()=>structuredClone({...metadata,program,entry});
  const info=()=>({...metadata,probeNs,buildNs});
  function advance(input,t,watch){
    if(watch!=null||!law.eligible(input,t))return plan.advance(input,t,watch);
    const result=law.advance(input,t);
    result.work.route="anchor";
    return result;
  }
  return Object.freeze({proof,info,advance,eligible:law.eligible});
}
function verifyAnchor(plan,start,claim){
  const c=structuredClone(claim);
  ensure(c?.type==="LatticeAnchor","anchor: invalid proof");
  const g=anchor(plan,start,c.dt);
  ensure(equal(c,g.proof()),"anchor: invalid proof");
  return g;
}
module.exports=Object.freeze({anchor,probeAnchor,verifyAnchor});
