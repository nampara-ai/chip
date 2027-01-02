"use strict";
const S=require("../../strata/web/strata.js");
const {ensure,normalize}=require("../../mosaic/web/schema.js");
const {native}=require("../../strata/web/native.js");
const {routes}=require("../../strata/web/economics.js");
const {compose}=require("../../mosaic/web/product.js");
const {anchor,verifyAnchor}=require("../../lattice/web/anchor.js");
const {build,inspect}=require("./feedback.js");
const {hint}=require("./memory.js");
const {project}=require("./observe.js");
const {window}=require("../../spectrum/web/window.js");
const {session}=require("./policy.js");

function base(source,opts,cyclic){
  if(!cyclic||opts!==undefined)return S.compile(source,opts);
  const program=normalize(source);
  ensure(program.nodes.every(n=>n.kind==="machine"));
  let strata;
  const get=()=>strata??=S.compile(program);
  const call=k=>(...args)=>get()[k](...args);
  const initial=()=>({t:0n,counts:program.wires.map(()=>0n),calls:0n,clocks:0n,
    parts:program.nodes.map(n=>({q:0,age:0,x:Array(n.width).fill(0),rounds:0n,pulses:0n}))});
  const plan={program,initial};
  for(const k of ["direct","edit","proof","adaptive","product","discover","certify","verify","hierarchy","session","history","advance"])plan[k]=call(k);
  plan.relationsOf=()=>get().relations;
  const n=native(plan);
  const {run}=routes(plan,n);
  return Object.assign(plan,{native:run.native,orbit:run.orbit,mosaic:call("mosaic")});
}
function compile(source,opts){
  const start=process.hrtime.bigint(),cyclic=cycle(source),p=base(source,opts,cyclic);
  const probe=(s,limits)=>inspect(p,s,limits);
  const feedback=(s,options)=>build(p,s,options);
  function verifyFeedback(s,claim,options){
    ensure(claim?.type==="Residue");
    const copy=structuredClone(claim);
    if(copy.probed)return inspect(p,s,copy.probed).verify(s,options,copy);
    return build(p,s,options,copy);
  }
  let suggestion;
  const priced={...p,memoryHint:()=>suggestion??=hint(p.program)};
  function verifyProjection(s,claim,limits){
    ensure(claim?.type==="Projection","projection type");
    const law=project(p,s,limits);
    ensure(law.accepted&&require("node:util").isDeepStrictEqual(law.proof(),structuredClone(claim)),"projection mismatch");
    return law;
  }
  const policy=options=>session(priced,feedback,cyclic,options,probe);
  let current;
  const auto=()=>current??=policy();
  const compileNs=Number(process.hrtime.bigint()-start);
  const {relationsOf,...plan}=p;
  return Object.freeze({...plan,get relations(){return relationsOf?relationsOf():p.relations},
    verifyProjection,project:(s,cap)=>project(p,s,cap),window:(...args)=>window(p,...args),probe,feedback,verifyFeedback,anchor:(s,t)=>anchor(p,s,t),verifyAnchor:(s,c)=>verifyAnchor(p,s,c),
    session:policy,advance:(s,t,w)=>auto().advance(s,t,w),info:()=>({...auto().info(),compileNs})});
}
module.exports=Object.freeze({...S,compile,compose:(plans,wires)=>compose(compile,plans,wires)});
function cycle(spec){
  if(!Array.isArray(spec?.nodes)||!Array.isArray(spec.wires)||spec.nodes.length>512||spec.wires.length>4096)return false;
  const n=spec.nodes.length;
  if(!spec.nodes.every(u=>u?.kind==="machine"))return false;
  const out=Array.from({length:n},()=>[]),degree=new Uint16Array(n),ready=[];
  for(const w of spec.wires){
    if(!Number.isInteger(w?.from)||!Number.isInteger(w?.to)||w.from<0||w.to<0||w.from>=n||w.to>=n)return false;
    out[w.from].push(w.to);degree[w.to]++;
  }
  for(let i=0;i<n;i++)if(!degree[i])ready.push(i);
  for(const i of ready)for(const j of out[i])if(!--degree[j])ready.push(j);
  return ready.length<n;
}
