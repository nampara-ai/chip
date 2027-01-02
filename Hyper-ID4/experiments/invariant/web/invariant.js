"use strict";
const {session:select}=require("./policy.js");
const {build:chart}=require("./trajectory.js");
const baseline=require("../../residue/web/residue.js");
const {isDeepStrictEqual}=require("node:util");
const {ensure}=require("../../mosaic/web/schema.js");
const {compose}=require("../../mosaic/web/product.js");
const {build,inspect}=require("./feedback.js");
function compile(spec,opts){
  const base=baseline.compile(spec,opts);
  const trajectory=()=>chart(base);
  function verifyTrajectory(claim){
    const law=trajectory();
    ensure(law.accepted&&isDeepStrictEqual(law.proof(),structuredClone(claim)),"trajectory mismatch");
    return law;
  }
  const feedback=(s,cap)=>build(base,s,cap);
  const probe=(s,cap)=>inspect(base,s,cap);
  function verifyFeedback(s,claim,options){
    ensure(claim?.type==="Invariant");
    const copy=structuredClone(claim);
    if(copy.probed)return inspect(base,s,copy.probed).verify(s,options,copy);
    return build(base,s,options,copy);
  }
  const session=options=>select(base,trajectory,feedback,options);
  let current;
  const auto=()=>current??=session();
  const extensions={trajectory,verifyTrajectory,feedback,probe,verifyFeedback,session,
    advance:(s,t,w)=>auto().advance(s,t,w),info:()=>auto().info()};
  for(const k of Object.keys(base))if(k!=="relations"&&!Object.hasOwn(extensions,k))extensions[k]=base[k];
  Object.defineProperty(extensions,"relations",{enumerable:true,get:()=>base.relations});
  return Object.freeze(extensions);
}
module.exports=Object.freeze({...baseline,compile,compose:(plans,wires)=>compose(compile,plans,wires)});
