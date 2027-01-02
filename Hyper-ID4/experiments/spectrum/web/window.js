"use strict";
const {num,shape,event}=require("../../mosaic/web/schema.js");
const {time}=require("../../mosaic/web/state.js");
const {Refusal,charge}=require("../../helix/web/clock.js");
const {execute}=require("../../helix/web/fiber.js");
const {controls}=require("../../lattice/web/clocks.js");
const {gaps}=require("../../lattice/web/gaps.js");
const {allocation}=require("./feedback.js");
function window(plan,input,t,watch,options={}){
  const budget=allocation(options),initial={...budget};
  const state=plan.native(input,0n).state,{nodes,wires}=plan.program;
  time(state.t+time(t));
  const work={route:"window",rows:0n,intervals:0,distinct:0,deliveries:0};
  const report=()=>Object.keys(initial).forEach(k=>work[k]=initial[k]-Math.max(0,budget[k]));
  try{
    if(nodes.some(n=>n.kind!=="machine"))throw new Refusal("cell");
    const {sources,incoming}=controls(plan.program,state,budget,{groups:[]});
    let hit=null;
    if(watch!=null){
      shape(watch,["node","event"]);
      const id=num(watch.node,0,nodes.length-1);
      event(nodes[id],watch.event);
      const a=sources[id].first;
      if(a!==undefined&&a<=t){t=a;hit={node:id,event:"pulse",lanes:[],t:state.t+a}}
    }
    const ends=sources.map(h=>h.at(t));
    const loads=wires.map((w,j)=>{
      const d=BigInt(w.every),before=state.parts[w.from].pulses+BigInt(w.phase);
      const delta=(before+ends[w.from].pulses)/d-before/d;
      state.counts[j]+=delta;
      if(w.action.op!=="goto"){
        if(delta>BigInt(budget.tape))throw new Refusal("tape limit");
        charge(budget,"tape",Number(delta));
      }
      return {first:d-before%d,d};
    });
    for(const [i,home] of sources.entries()){
      const p=state.parts[i],total=ends[i],w=p.x.length,events=[];
      for(const j of incoming[i]){
        const {first,d}=loads[j],from=wires[j].from;
        for(let k=first;k<=ends[from].pulses;k+=d)events.push({j,tick:sources[from].arrival(k)});
      }
      charge(budget,"work",events.length*(1+Math.ceil(Math.log2(events.length+1))));
      events.sort((a,b)=>a.tick<b.tick?-1:a.tick>b.tick?1:a.j-b.j);
      work.deliveries+=events.length;
      work.rows+=total.rounds;
      const range=gaps(home,w,total.rounds,budget),cache=new Map();
      const pre=BigInt(home.ops.length)-home.rounds;
      let pos=0n;
      function flush(next){
        if(pos===next)return;
        const phase=pos<pre?pos:pre+(pos-pre)%home.rounds;
        const key=phase+"."+String(next-pos);
        if(!cache.has(key)){
          charge(budget,"space",w*(w+1)+2);
          cache.set(key,{matrix:range(pos,next,true)});
          work.distinct++;
        }
        charge(budget,"work",w*(w+1));
        p.x=execute([cache.get(key)],p.x);
        pos=next;
        work.intervals++;
      }
      for(const e of events){
        flush(home.at(e.tick).rounds);
        p.x=execute([wires[e.j].action],p.x);
      }
      flush(total.rounds);
      p.q=total.q;p.age=total.age;p.pulses+=total.pulses;p.rounds+=total.rounds;
    }
    state.t+=t;
    report();
    return {accepted:true,state,hit,work};
  }catch(e){
    if(!(e instanceof Refusal))throw e;
    report();
    return {accepted:false,reason:e.message,work};
  }
}
module.exports={window};
