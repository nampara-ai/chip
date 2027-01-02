"use strict";
const {ensure}=require("../../mosaic/web/schema.js");
const {charge}=require("../../helix/web/clock.js");
const {closure,ideals}=require("./module.js");
const {schedule,transitions}=require("./phases.js");
function descriptor({op,value,digit}){
  const delta=Array.from({length:16},(_,x)=>((op==="xor"?x^value:op==="set"?value:x+value)-x)&15);
  const factors=[1,2,4,8,16];
  const multiple=factors.filter(d=>delta.every(x=>x%d===0)).at(-1);
  const period=factors.find(d=>delta.every((x,i)=>x===delta[(i+d)&15]));
  return {digit,multiple,period};
}
function decompose(edges,ids,budget){
  const n=ids.length;
  charge(budget,"work",n*n+edges.reduce((a,x)=>a+n*x.length,0));
  charge(budget,"space",2*n*n);
  const unique=new Map();
  for(let j=0;j<n;j++){
    const seen=new Set([j]);
    for(const v of seen)for(const k of edges[v])seen.add(k);
    const indices=ids.filter((_,k)=>seen.has(k));
    unique.set(indices.join(","),{indices,pivot:j});
  }
  const ideals=[...unique.values()].sort((a,b)=>b.indices.length-a.indices.length);
  const weight=new Map(ids.map(i=>[i,0])),terms=[];
  let total=0;
  for(const {indices,pivot} of ideals){
    const factor=(1-weight.get(ids[pivot]))&15;
    if(!factor)continue;
    for(const id of indices)weight.set(id,(weight.get(id)+factor)&15);
    total+=factor;
    terms.push({ids:indices,factor});
  }
  if((total&15)!==1)terms.push({ids:[],factor:(1-total)&15});
  for(const v of weight.values())ensure(v===1,"unbalanced superposition");
  return terms;
}
function coordinates(i,{sources,incoming},{wires},s,budget){
  const home=sources[i],ids=incoming[i],w=s.parts[i].x.length;
  const arcs=transitions(home),spaces=[],lookup=new Map(),table=[];
  const n=ids.length;
  charge(budget,"work",n*256+n*n*(1+arcs.length));
  charge(budget,"space",n*n+n*arcs.length);
  const ports=ids.map(j=>{
    const wire=wires[j],src=sources[wire.from];
    const at=arcs.length===1?[0]:schedule(home,src,wire,s,budget);
    const d=descriptor(wire.action);
    const key=[d.digit,...at].join(",");
    if(!lookup.has(key)){
      const space=closure(w,d.digit,at,arcs,budget);
      lookup.set(key,spaces.length);
      spaces.push(space);
      table.push([space,...space.rest].map(ideals));
    }
    return {...d,j,at,index:lookup.get(key)};
  });
  const edges=ports.map((b,k)=>{
    const pred=[];
    for(let j=0;j<n;j++){
      const a=ports[j];
      if(j!==k&&b.at.some(t=>table[a.index][t][b.digit]*a.multiple%b.period))pred.push(j);
    }
    return pred;
  });
  const terms=decompose(edges,ids,budget);
  return {ports,spaces,edges,terms,stages:arcs.length};
}
module.exports={coordinates,decompose,descriptor};
