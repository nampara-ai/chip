"use strict";
const {isDeepStrictEqual:equal}=require("node:util");
const {ensure,num,shape,event}=require("../../mosaic/web/schema.js");
const {time}=require("../../mosaic/web/state.js");
const {islands,discover,check,frame,Refusal}=require("./clock.js");
const {execute,compile}=require("./fiber.js");
const now=()=>process.hrtime.bigint();
const limits={steps:32768,lifts:131072,space:4000000,work:48000000};
function build(plan,input,options={},claim){
  const begin=now(),{program}=plan,{nodes,wires}=program;
  shape(options, Object.keys(limits));
  const budget={...limits};
  for(const k in limits)if(Object.hasOwn(options,k))budget[k]=num(options[k],1,limits[k]);
  const initial={...budget};
  const s=plan.native(input,0n).state;
  const tracks=Array(nodes.length),groups=[],low=[],proof={type:"Feedback",program,groups:[]};
  const residue=w=>w.every===1?0n:s.parts[w.from].pulses%BigInt(w.every);
  const phases=wires.map(residue);
  const stats={accepted:false,reason:"",islands:0,fibers:0,steps:0,lifts:0,periods:[],transient:0n};
  function lower(){
    if(nodes.some(n=>n.kind!=="machine"))throw new Refusal("cell");
    for(const set of islands(program)){
      const clock=discover(program,s,set,budget),table=check(program,s,set,clock);
      const {lead,end}=clock,span=end-lead;
      const group={head:BigInt(lead),period:BigInt(span),members:[]};
      const certificate={...set,clock,effects:[]};
      for(const [i,u] of table){
        const cut=frame(u.changes,lead),ops=u.ops;
        const law=compile(ops.slice(cut.pos),execute(ops,s.parts[i].x,0,cut.pos),budget);
        if(law.proof.type==="Fiber"){
          low.push(i);stats.fibers++;
        }
        certificate.effects.push(law.proof);
        const settles=group.head+group.period*BigInt(law.proof.settle);
        if(settles>stats.transient)stats.transient=settles;
        const data={i,ops,cut,changes:u.changes,law,rounds:BigInt(u.rounds-cut.rounds),
          pulses:BigInt(u.pulses-cut.pulses),first:u.first===null?null:BigInt(u.first)};
        tracks[i]=data;
        group.members.push(data);
      }
      groups.push(group);
      proof.groups.push(certificate);
      stats.periods.push(group.period);
    }
    proof.entry={control:s.parts.map(p=>[p.q,p.age]),phases,low:low.map(i=>[i,s.parts[i].x.map(z=>z&3)])};
    if(claim!==undefined)ensure(equal(proof,claim),"feedback claim mismatch");
    stats.islands=groups.length;
    stats.accepted=true;
  }
  try{lower()}catch(e){
    if(claim!==undefined||!(e instanceof Refusal))throw e;
    stats.reason=e.message;
  }
  for(const k in budget)stats[k]=initial[k]-budget[k];
  stats.buildNs=Number(now()-begin);
  function matches(x){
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
  function advance(x,dt,watch){
    if(!stats.accepted)return plan.advance(x,dt,watch);
    const z=plan.native(x,0n).state;
    time(z.t+time(dt));
    if(!matches(z))return plan.advance(x,dt,watch);
    let stop=dt,hit=null,from=0n,to=dt;
    if(watch!=null){
      shape(watch,["node","event"]);
      const i=num(watch.node,0,nodes.length-1);
      event(nodes[i],watch.event);
      const at=tracks[i].first;
      if(at!==null&&at<=stop){stop=at;hit={node:i,event:"pulse",lanes:[],t:z.t+at}}
    }
    for(const {head,period,members} of groups){
      const laps=stop>head?(stop-head)/period:0n;
      const rem=Number(stop-laps*period);
      if(head>from)from=head;
      if(head+laps*period<to)to=head+laps*period;
      for(const {i,ops,cut,changes,law,rounds,pulses} of members){
        const f=frame(changes,rem),p=z.parts[i];
        p.q=f.q;p.age=rem-f.base;
        p.rounds+=BigInt(f.rounds)+laps*rounds;
        p.pulses+=BigInt(f.pulses)+laps*pulses;
        if(!laps)p.x=execute(ops,p.x,0,f.pos);
        else{
          const before=cut.pos?execute(ops,p.x,0,cut.pos):p.x;
          const result=law.advance(before,laps);
          p.x=cut.pos===f.pos?result:execute(ops,result,cut.pos,f.pos);
        }
      }
    }
    for(let i=0;i<wires.length;i++){
      const w=wires[i],d=BigInt(w.every),h=BigInt(w.phase);
      z.counts[i]+=(z.parts[w.from].pulses+h)/d-(x.parts[w.from].pulses+h)/d;
    }
    z.t+=stop;
    return {state:z,hit,work:{route:"feedback",cuts:0,skipped:to>from?to-from:0n,calls:0n,clocks:0n}};
  }
  return Object.freeze({advance,matches,info:()=>structuredClone(stats),proof:()=>stats.accepted?structuredClone(proof):null});
}
module.exports={build};
