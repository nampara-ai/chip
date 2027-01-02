"use strict";
const {receiver:flat}=require("../../lattice/web/clocks.js");
const {calendar}=require("./calendar.js");
const {reduce,map}=require("./basis.js");
const {coordinates}=require("./coordinates.js");
const {gcd}=require("./phases.js");
const lcm=(a,b)=>a/gcd(a,b)*b;
function costly(i,{sources,incoming},{wires},budget,w){
  const home=sources[i];
  let span=home.period,head=home.head;
  for(const id of incoming[i]){
    const wire=wires[id],src=sources[wire.from],d=BigInt(wire.every);
    if(src.pulses)span=lcm(span,src.period*(d/gcd(d,src.pulses)));
    if(src.head>head)head=src.head;
    if(span>BigInt(budget.tape)*home.period&&home.rounds)return true;
  }
  const total=head+span;
  let moves=0n;
  for(const id of incoming[i]){
    const wire=wires[id];
    moves+=sources[wire.from].at(total).pulses/BigInt(wire.every);
  }
  const count=home.at(total).rounds;
  const columns=BigInt((w+1)**3);
  return moves>BigInt(budget.tape)||count>2048n&&
    (count<=16n*(moves+1n)?count:moves+1n)*columns*4n>BigInt(budget.work);
}
function isolated(i,system,program,s,budget,compile){
  const sub=system.incoming[i],w=s.parts[i].x.length;
  if(sub.length===2&&16**w*1024<=budget.work&&costly(i,system,program,budget,w)){
    const law=calendar(i,system,program,s,budget,sub);
    if(law)return law;
  }
  const home=system.sources[i];
  let span=home.period,head=home.head;
  for(const j of system.incoming[i]){
    const wire=program.wires[j],src=system.sources[wire.from],d=BigInt(wire.every);
    if(src.pulses)span=lcm(span,src.period*(d/gcd(d,src.pulses)));
    if(src.head>head)head=src.head;
  }
  let bound=0n;
  for(const j of system.incoming[i]){
    const wire=program.wires[j],src=system.sources[wire.from];
    bound+=src.at(head+span).pulses/BigInt(wire.every)+1n;
  }
  const rows=home.at(head+span).rounds;
  const cap=rows>8n*(bound+1n)?Math.min(budget.tape,Number(2n*bound+2n)):budget.tape;
  const reserve=budget.tape-cap;
  budget.tape=cap;
  try{
    return flat(i,system,program,s,budget,compile);
  }finally{
    budget.tape+=reserve;
  }
}
function receiver(i,system,program,s,budget,compile){
  const ids=system.incoming[i],w=s.parts[i].x.length;
  function run(sub){
    const incoming={[i]:sub};
    return isolated(i,{sources:system.sources,incoming},program,s,budget,compile);
  }
  if(ids.length<2||!costly(i,system,program,budget,w))return flat(i,system,program,s,budget,compile);
  const plan=coordinates(i,system,program,s,budget);
  if(plan.terms.length===1)return run(ids);
  const home=system.sources[i];
  const reduction=reduce(home,plan.terms,program.wires,w,budget);
  const runs=[];
  let head=0n,period=1n,depth=0,ops=0,settle=0n,guard=false;
  if(reduction){
    plan.basis=reduction.blocks;
    plan.terms=reduction.active.slice();
    if(reduction.rank<w)plan.terms.push({ids:[],factor:1});
  }
  function projected(k,term){
    if(!reduction||!term.ids.length)return run(term.ids);
    const {digits,O}=reduction.blocks[k];
    const sources=system.sources.slice(),parts=s.parts.slice(),wires=program.wires.slice();
    sources[i]=reduction.rows[k];
    parts[i]={...parts[i],x:map(O,parts[i].x)};
    for(const j of term.ids){
      const a=wires[j].action;
      wires[j]={...wires[j],action:{...a,digit:digits.indexOf(a.digit)}};
    }
    return isolated(i,{sources,incoming:{[i]:term.ids}},{wires},{...s,parts},budget,compile);
  }
  for(const [k,term] of plan.terms.entries()){
    const g=projected(k,term);
    term.proof=g.proof;
    runs.push({g,factor:term.factor});
    const a=g.info;
    period=lcm(period,a.period);
    if(a.head>head)head=a.head;
    if(g.settle>settle)settle=g.settle;
    depth=Math.max(depth,a.depth);
    ops+=a.ops;
    guard||=g.guard;
  }
  function advance(x,t){
    if(reduction){
      const ys=reduction.blocks.map(({O},j)=>runs[j].g.advance(map(O,x),t));
      const base=reduction.rank<w?runs.at(-1).g.advance(x,t):null;
      return reduction.combine(base,ys);
    }
    const out=Array(w).fill(0);
    for(const {g,factor} of runs){
      const y=g.advance(x,t);
      for(let j=0;j<w;j++)out[j]=(out[j]+y[j]*factor)&15;
    }
    return out;
  }
  const type="Coordinates",proof={type,...plan};
  const info={type,head,period,depth,ops,compressed:true,stages:plan.stages,widths:plan.basis?.map(b=>b.O.length),
    components:runs.map(({g})=>g.info),ranks:plan.spaces.map(u=>u.diag.filter(p=>p<16).length)};
  return {advance,info,proof,guard,settle};
}
module.exports={receiver};
