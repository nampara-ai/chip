"use strict";
const {time}=require("./state.js");
const {ensure,num}=require("./schema.js");
const clone=structuredClone;
function entry(parent,t,state,kind,change,work){
  const up=[];
  if(parent)up.push(parent);
  for(let i=0;i<up.length;i++){
    const higher=up[i].up[i];
    if(higher)up.push(higher);
  }
  return {t,state,up,kind,change,work,size:1+(parent?.size??0),edits:(parent?.edits??0)+Number(!!change)};
}
function floor(head,t){
  time(t);
  if(head.t<=t)return head;
  for(let j=head.up.length-1;j>=0;j--)if(head.up[j]?.t>t)head=head.up[j];
  return head.up[0];
}
function create(engine,compile){
  const {program,relations}=engine,{nodes,wires}=program;
  const views=new Map(),cache=new Map();
  function view(id){
    if(views.has(id))return views.get(id);
    const ids=relations.cone([id]),indices=new Map(ids.map((i,j)=>[i,j]));
    const targets=wires.filter(w=>indices.has(w.to));
    const plan=compile({nodes:ids.map(i=>nodes[i]),
      wires:targets.map(w=>({...w,from:indices.get(w.from),to:indices.get(w.to)}))});
    const v={plan,ids,indices,targets};
    if(views.size===32)views.delete(views.keys().next().value);
    views.set(id,v);
    return v;
  }
  function branch(head){
    const stats={reused:0,localRuns:0,ignoredEdits:0};
    function at(t){
      const e=floor(head,t);
      return t===e.t?clone(e.state):engine.advance(e.state,t-e.t).state;
    }
    function append(t,change){
      time(t);
      ensure(t>=head.t,"fork before editing retained history");
      const r=engine.advance(head.state,t-head.t);
      const next=change?engine.edit(r.state,change.target,change.action):r.state;
      head=entry(head,t,next,change?"edit":"checkpoint",clone(change),r.work);
      return clone(next);
    }
    function local(id,t){
      num(id,0,nodes.length-1);
      let e=floor(head,t);
      const {plan,ids,indices,targets}=view(id);
      while(e.change&&!indices.has(e.change.target)){e=e.up[0];stats.ignoredEdits++}
      const key=cache.get(id);
      if(key&&key.t===t&&key.e===e){stats.reused++;return clone(key.value)}
      const start={t:e.t,parts:ids.map(i=>e.state.parts[i]),calls:0n,clocks:0n,counts:targets.map(()=>0n)};
      const value=plan.advance(start,t-e.t).state.parts[indices.get(id)];
      stats.localRuns++;
      if(cache.size===64)cache.delete(cache.keys().next().value);
      cache.set(id,{e,t,value});
      return clone(value);
    }
    function occurrences(){
      const a=[];
      for(let e=head;e.up.length;e=e.up[0])a.push({type:"Occurrence",from:e.up[0].t,to:e.t,
        change:clone(e.change),spans:e.work.spans.slice(),calls:e.state.calls-e.up[0].state.calls,
        clocks:e.state.clocks-e.up[0].state.clocks});
      return a.reverse();
    }
    function observe(start,stop,watch){
      time(start);time(stop);
      ensure(start<=stop,"backwards observation");
      const edits=[];
      for(let e=floor(head,stop);e.t>start;e=e.up[0])if(e.change)edits.push(e);
      let x=at(start);
      for(const e of edits.reverse()){
        const r=engine.advance(x,e.t-x.t,watch);
        if(r.hit)return {state:r.state,hit:r.hit};
        x=engine.edit(r.state,e.change.target,e.change.action);
      }
      const r=engine.advance(x,stop-x.t,watch);
      return {state:r.state,hit:r.hit};
    }
    return Object.freeze({at,local,observe,occurrences,edit:(t,target,action)=>append(t,{target,action}),
      checkpoint:t=>append(t,null),fork:t=>branch(floor(head,t)),
      info:()=>({...stats,last:head.t,entries:head.size,edits:head.edits,levels:head.up.length})});
  }
  return branch(entry(null,0n,engine.initial(),"origin",null,null));
}
module.exports={create};
