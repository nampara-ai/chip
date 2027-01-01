"use strict";
const S=require("../../strata/web/strata.js");
const {ensure,normalize}=require("../../mosaic/web/schema.js");
const {native}=require("../../strata/web/native.js");
const {routes}=require("../../strata/web/economics.js");
const {compose}=require("../../mosaic/web/product.js");
const {anchor,verifyAnchor}=require("./anchor.js");
const {build}=require("./feedback.js");
const {session}=require("./policy.js");

function base(source,opts){
  if(opts!==undefined||!Array.isArray(source?.nodes)||!source.nodes.every(n=>n?.kind==="machine"))return S.compile(source,opts);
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
  const start=process.hrtime.bigint(),p=base(source,opts);
  const feedback=(s,options)=>build(p,s,options);
  function verifyFeedback(s,claim,options){
    ensure(claim?.type==="Feedback");
    return build(p,s,options,structuredClone(claim));
  }
  const policy=options=>session(p,feedback,options);
  let current;
  const auto=()=>current??=policy();
  const compileNs=Number(process.hrtime.bigint()-start);
  const {relationsOf,...plan}=p;
  return Object.freeze({...plan,get relations(){return relationsOf?relationsOf():p.relations},
    feedback,verifyFeedback,anchor:(s,t)=>anchor(p,s,t),verifyAnchor:(s,c)=>verifyAnchor(p,s,c),
    session:policy,advance:(s,t,w)=>auto().advance(s,t,w),info:()=>({...auto().info(),compileNs})});
}
module.exports=Object.freeze({...S,compile,compose:(plans,wires)=>compose(compile,plans,wires)});
