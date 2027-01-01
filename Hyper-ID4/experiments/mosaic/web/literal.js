"use strict";
const {ensure}=require("./schema.js");
function command(x,node,a){
  if(node.kind==="cell"){
    if(a.op==="pack")x.packing=a.value;
    else if(a.op==="feed")x.enabled[a.lane]=a.value;
    else if(node.config.lanes[a.lane].capacity===x.q[a.lane])x.blocked[a.lane]++;
    else x.q[a.lane]++;
  }else if(a.op==="goto"){
    x.age=0;x.q=a.value;
  }else{
    const v=x.x[a.digit];
    x.x[a.digit]=a.op==="set"?a.value:a.op==="xor"?v^a.value:(v+a.value)%16;
  }
}
function literal(program,plans,contract,input,dt,watch){
  const {nodes,wires}=program;
  const {state:s,end}=contract.begin(input,dt,watch);
  ensure(dt*BigInt(nodes.length)<=100000n,"literal tick budget");
  const work={steps:0,cuts:0,spans:nodes.map(()=>0)};
  let hit=null;
  for(;s.t<end&&!hit;){
    const logs=[];
    for(const [i,x] of s.parts.entries()){
      work.spans[i]++;
      const marks=logs[i]={};
      if(nodes[i].kind==="machine"){
        const y=plans[i].direct(x,1n);
        if(y.pulses!==x.pulses)marks.pulse=[];
        s.parts[i]=y;
      }else{
        const r=plans[i].direct({t:s.t,cells:[x]},1n),y=r.state.cells[0];
        for(const j of x.q.keys()){
          if(x.shipped[j]!==y.shipped[j])(marks.shipped??=[]).push(j);
          if(x.blocked[j]!==y.blocked[j])(marks.blocked??=[]).push(j);
          if(x.q[j]!==y.q[j]&&y.q[j]===nodes[i].config.lanes[j].capacity)(marks.full??=[]).push(j);
        }
        s.calls+=r.work.calls;s.clocks+=r.work.clocks;
        work.steps+=r.work.steps;
        ensure(work.steps<=50000000,"literal guest budget");
        s.parts[i]=y;
      }
    }
    s.t++;
    let sent=false;
    for(const [j,w] of wires.entries()){
      if(!logs[w.from][w.event])continue;
      if(w.every!==1&&(s.parts[w.from].pulses+BigInt(w.phase))%BigInt(w.every))continue;
      s.counts[j]++;
      command(s.parts[w.to],nodes[w.to],w.action);
      sent=true;
    }
    if(sent)work.cuts++;
    if(watch&&logs[watch.node][watch.event])hit={...watch,t:s.t,lanes:logs[watch.node][watch.event]};
  }
  return {state:contract.copy(s),hit,work};
}
module.exports={literal};
