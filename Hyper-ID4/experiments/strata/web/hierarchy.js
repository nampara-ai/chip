"use strict";
const M=require("../../mosaic/web/mosaic.js");
const {stamp}=require("../../mosaic/web/cycle.js");
const {time,apply}=require("../../mosaic/web/state.js");
const {ensure,freeze,shape,num}=require("../../mosaic/web/schema.js");
const {isDeepStrictEqual:equal}=require("node:util");
const {standalone,trace,channel,driven,Capacity}=require("./stream.js");
const now=()=>process.hrtime.bigint();
function possible(a){
  if(a.op!=="xor")return true;
  const b=a.value;
  for(let i=1;i<16;i++)if(((i^b)-((i-1)^b)-(1^b)+b)%16)return false;
  return true;
}
function split(program,links){
  const {nodes,wires}=program;
  const bins=()=>nodes.map(()=>[]);
  const ins=bins(),outs=bins(),removed=[];
  for(const [i,w] of wires.entries()){
    if(links[i].type==="Accumulate")removed.push(i);
    else{outs[w.from].push(i);ins[w.to].push(i)}
  }
  const live=outs.map(a=>a.length),todo=[];
  const push=i=>{
    if(!live[i]&&nodes[i].kind==="machine"&&ins[i].every(id=>{
      const w=wires[id];
      return nodes[w.from].kind==="machine"&&possible(w.action);
    }))todo.push(i);
  };
  for(const i of nodes.keys())push(i);
  for(const i of todo)for(const id of ins[i]){
    const j=wires[id].from;
    live[j]--;push(j);
  }
  const roots=[],seen=new Set(todo);
  for(const i of nodes.keys())if(!seen.has(i)){
    const set=new Set([i]);
    for(const j of set){
      seen.add(j);
      for(const z of ins[j])set.add(wires[z].from);
      for(const z of outs[j])if(!seen.has(wires[z].to))set.add(wires[z].to);
    }
    const ids=[...set].sort((a,b)=>a-b),ports=ids.flatMap(j=>ins[j]).sort((a,b)=>a-b);
    const map=new Map(ids.map((j,k)=>[j,k]));
    const source={nodes:ids.map(j=>nodes[j]),wires:ports.map(z=>{
      const w=wires[z];
      return {...w,from:map.get(w.from),to:map.get(w.to)};
    })};
    roots.push({ids,ports,map,source});
  }
  const levels=nodes.map(()=>1),feeds=new Set();
  const layers=todo.reverse().map(i=>{
    for(const z of ins[i]){
      const from=wires[z].from;
      levels[i]=Math.max(levels[i],levels[from]+1);
      feeds.add(from);
    }
    return {i,ids:ins[i]};
  });
  return {removed,roots,layers,depth:Math.max(...levels),feeds};
}
function sub(s,g){
  return {t:s.t,parts:g.ids.map(i=>s.parts[i]),counts:g.ports.map(i=>s.counts[i]),calls:0n,clocks:0n};
}
function exportsOf(g,seed,c,feeds,streams){
  const out=g.ids.filter(i=>feeds.has(i));
  if(!out.length)return [];
  const rows=out.map(i=>({node:i,times:[]}));
  let s=structuredClone(seed);
  for(const x of s.parts)if(!x.x){x.idle=0n;x.shipped.fill(0n);x.blocked.fill(0n)}
  for(let j=1n;j<=c.lead+c.span;j++){
    const y=g.p.direct(s,1n).state;
    for(const r of rows){
      const k=g.map.get(r.node);
      if(y.parts[k].pulses!==s.parts[k].pulses)r.times.push(j);
    }
    s=y;
  }
  for(const r of rows){
    const a=streams[r.node]=trace(c.lead,c.span,r.times);
    ensure(a.rank(c.lead+c.span)-a.rank(c.lead)===c.effects[g.map.get(r.node)].pulses);
  }
  return rows;
}
function build(ctx,seed,opts={},external){
  shape(opts,["attempts","signals","cells"]);
  const attempts=num(opts.attempts??256,1,4096);
  const signals=num(opts.signals??4096,1,65536),cells=num(opts.cells??262144,1,4194304);
  const budget={signals,cells};
  const started=now(),{plan,fallback}=ctx,{program}=plan,{nodes,wires}=program;
  const s=plan.advance(seed,0n).state;
  const entry=stamp(program,s),links=plan.proof().links;
  const {roots,layers,removed,depth,feeds}=split(program,links);
  const proof={type:"Hierarchy",program,entry,cores:[],layers:[],accumulated:removed.map(id=>links[id])};
  const streams=[],channels=[];
  const unchanged=z=>equal(stamp(program,z),entry);
  const sole=roots.length===1&&!layers.length&&!removed.length;
  let accepted=false,reason="";
  function lower(){
    for(const [index,g] of roots.entries()){
      g.p=sole?plan:M.compile(g.source);
      const x=sole?s:sub(s,g);
      const c=external?external.cores[index].claim:g.p.discover(x,{attempts});
      if(!c)throw new Capacity("unresolved core");
      g.law=g.p.certify(x,c);
      const output=exportsOf(g,x,c,feeds,streams);
      proof.cores.push({nodes:g.ids,ports:g.ports,claim:g.law.claim,output});
    }
    for(const {i,ids} of layers){
      const inputs=ids.map(id=>{
        const w=wires[id];
        const c=channel(streams[w.from],s.parts[w.from].pulses,w,id);
        channels.push(c);
        return c;
      });
      const law=streams[i]=inputs.length?driven(nodes[i],s.parts[i],inputs,wires,budget):standalone(nodes[i],s.parts[i]);
      proof.layers.push({node:i,inputs:ids,law:law.proof});
    }
    if(external)ensure(equal(external,proof),"invalid hierarchy proof");
    freeze(proof);
    accepted=true;
  }
  try{lower()}catch(e){
    if(external||!(e instanceof Capacity||e instanceof RangeError&&["literal guest budget","event budget exhausted","interaction budget exhausted"].includes(e.message)))throw e;
    reason=e.message;
  }
  const kind=accepted?(depth>1?"nested":sole?"core":"parallel"):"fallback";
  const info={accepted,reason,depth,kind,buildNs:Number(now()-started),cores:roots.length,
    nodes:nodes.length,accumulated:removed.length,signals:signals-budget.signals,cells:cells-budget.cells,
    periods:accepted?[...proof.cores.map(c=>c.claim.span),...proof.layers.map(a=>a.law.period)]:[]};
  function advance(input,dt,watch){
    if(!accepted)return fallback(input,dt,watch);
    if(sole){
      if(!unchanged(input))return fallback(input,dt,watch);
      const r=roots[0].law.advance(input,dt,watch);
      r.work.skipped=r.work.represented??0n;
      r.work.cuts+=(r.work.prelude?.cuts??0)+(r.work.watchProbe?.cuts??0);
      r.work.calls=r.state.calls-input.calls;
      r.work.clocks=r.state.clocks-input.clocks;
      r.work.route="hierarchy";
      return r;
    }
    const z=plan.advance(input,0n,watch).state;
    time(z.t+time(dt));
    if(!unchanged(z))return fallback(input,dt,watch);
    let stop=dt,hit=null,cuts=0,start=0n,until=dt;
    function include(lead,length){
      if(lead>start)start=lead;
      if(lead+length<until)until=lead+length;
    }
    if(watch&&streams[watch.node]){
      const t=streams[watch.node].select(1n);
      if(t!==null&&t<=stop){stop=t;hit={...watch,t:z.t+t,lanes:[]}}
    }
    const first=watch&&roots.find(g=>g.map.has(watch.node));
    for(const g of first?[first,...roots.filter(x=>x!==first)]:roots){
      const w=first===g?{node:g.map.get(watch.node),event:watch.event}:null;
      const r=g.law.advance(sub(z,g),stop,w);
      if(r.hit){
        hit={...r.hit,node:watch.node};
        stop=r.hit.t-z.t;
      }
      ensure(r.state.t===z.t+stop,"unequal component stops");
      const represented=r.work.represented??0n;
      include(g.law.claim.lead,represented);
      cuts+=r.work.cuts+(r.work.prelude?.cuts??0)+(r.work.watchProbe?.cuts??0);
      z.calls+=r.state.calls;z.clocks+=r.state.clocks;
      for(const [i,id] of g.ids.entries())z.parts[id]=r.state.parts[i];
      for(const [j,id] of g.ports.entries())z.counts[id]=r.state.counts[j];
    }
    for(const {i} of layers){
      const a=streams[i];
      z.parts[i]=a.value(z.parts[i],stop);
      const span=stop>a.lead?(stop-a.lead)/a.period*a.period:0n;
      include(a.lead,span);
    }
    for(const c of channels)z.counts[c.id]+=c.count(stop);
    for(const id of removed){
      const w=wires[id],d=BigInt(w.every),h=BigInt(w.phase);
      const n=(z.parts[w.from].pulses+h)/d-(input.parts[w.from].pulses+h)/d;
      apply(z.parts[w.to],w.action,n);
      z.counts[id]+=n;
    }
    const skipped=until>start?until-start:0n;
    z.t+=stop;
    return {state:z,hit,work:{route:"hierarchy",skipped,cuts,calls:z.calls-input.calls,clocks:z.clocks-input.clocks}};
  }
  return Object.freeze({advance,info:()=>structuredClone(info),proof:()=>accepted?structuredClone(proof):null,
    matches:x=>accepted&&unchanged(x)});
}
module.exports={build};
