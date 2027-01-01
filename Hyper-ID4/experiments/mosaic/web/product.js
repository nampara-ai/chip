"use strict";
const {ensure,num,shape,list,freeze}=require("./schema.js");
function compose(compile,modules,bridges=[]){
  list(modules,1,512);
  const nodes=[],wires=[],offsets=modules.map(m=>{
    const start=nodes.length;
    nodes.push(...m.program.nodes);
    for(const w of m.program.wires)wires.push({...w,from:w.from+start,to:w.to+start});
    return start;
  });
  function port(pair){
    const [i,j]=list(pair,2,2);
    return offsets[num(i,0,modules.length-1)]+num(j,0,modules[i].program.nodes.length-1);
  }
  for(const w of list(bridges,0,4096))wires.push({...w,from:port(w.from),to:port(w.to)});
  return compile({nodes,wires});
}
function components({nodes,wires}){
  const links=nodes.map(()=>[]);
  for(const w of wires){
    links[w.to].push(w.from);links[w.from].push(w.to);
  }
  const seen=new Set(),groups=[];
  for(const id of nodes.keys())if(!seen.has(id)){
    const members=new Set([id]);
    for(const i of members){
      seen.add(i);
      for(const j of links[i])members.add(j);
    }
    const ids=[...members].sort((a,b)=>a-b),ports=[];
    const map=new Map(ids.map((x,i)=>[x,i]));
    const declared=[];
    for(const [j,w] of wires.entries())if(members.has(w.from)){
      ports.push(j);declared.push({...w,from:map.get(w.from),to:map.get(w.to)});
    }
    groups.push({ids,ports,map,source:{nodes:ids.map(i=>nodes[i]),wires:declared}});
  }
  return groups;
}
function product(compile,engine,contract,input,options={}){
  shape(options,["attempts","stride"]);
  const start=process.hrtime.bigint();
  const base=contract.copy(input);
  const groups=components(engine.program);
  const metrics=[];
  const sub=(s,g)=>({t:s.t,calls:0n,clocks:0n,parts:g.ids.map(i=>s.parts[i]),counts:g.ports.map(i=>s.counts[i])});
  for(const g of groups){
    const p=g.plan=compile(g.source);
    const seed=sub(base,g);
    const a=process.hrtime.bigint();
    const claim=p.discover(seed,options);
    const b=process.hrtime.bigint();
    if(claim)g.law=p.certify(seed,claim);
    metrics.push({nodes:g.ids.slice(),discoverNs:Number(b-a),checkNs:Number(process.hrtime.bigint()-b),
      period:claim?.span??null,lead:claim?.lead??null});
  }
  const buildNs=Number(process.hrtime.bigint()-start);
  function advance(s,dt,watch){
    const {state:z,end}=contract.begin(s,dt,watch);
    const work={groups:[],spans:z.parts.map(()=>0),cuts:0};
    let stop=end,hit=null;
    const first=watch&&groups.find(g=>g.map.has(watch.node));
    const order=first?[first,...groups.filter(g=>g!==first)]:groups;
    for(const g of order){
      const w=first===g?{node:g.map.get(watch.node),event:watch.event}:null;
      const result=(g.law??g.plan).advance(sub(z,g),stop-z.t,w);
      if(result.hit){
        hit={...result.hit,node:watch.node};
        stop=result.state.t;
      }
      const {state:r,work:m}=result;
      ensure(r.t===stop,"unsettled component");
      for(const [i,index] of g.ids.entries()){
        z.parts[index]=r.parts[i];
        work.spans[index]=m.spans[i]+(m.prelude?.spans[i]??0)+(m.watchProbe?.spans[i]??0);
      }
      for(const [j,id] of g.ports.entries())z.counts[id]=r.counts[j];
      z.calls+=r.calls;z.clocks+=r.clocks;
      work.groups.push({nodes:g.ids.slice(),copies:m.copies??0n,represented:m.represented??0n});
      work.cuts+=m.cuts+(m.prelude?.cuts??0)+(m.watchProbe?.cuts??0);
    }
    z.t=stop;
    return {state:z,hit,work};
  }
  return Object.freeze({type:"Product",advance,info:()=>structuredClone({buildNs,groups:metrics}),
    factors:freeze(groups.map(g=>({nodes:g.ids.slice(),type:g.law?"ControlCycle":"Local",claim:g.law?.claim??null})))});
}
module.exports={compose,product};
