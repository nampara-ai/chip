"use strict";
const M=require("../../mosaic/web/mosaic.js");
const {native}=require("./native.js");
const {build}=require("./hierarchy.js");
const {routes,session}=require("./economics.js");
const {ensure}=require("../../mosaic/web/schema.js");
function compile(source,options={}){
  const started=process.hrtime.bigint();
  const plan=M.compile(source,options);
  const ctx={plan,...routes(plan,native(plan))};
  ctx.hierarchy=(s,opts)=>build(ctx,s,opts);
  const verify=(s,proof,opts)=>{
    ensure(proof?.type==="Hierarchy");
    return build(ctx,s,opts,structuredClone(proof));
  };
  const auto=session(ctx),compileNs=Number(process.hrtime.bigint()-started);
  return Object.freeze({...plan,...ctx.run,hierarchy:ctx.hierarchy,verify,session:opts=>session(ctx,opts),
    advance:auto.advance,info:()=>({...auto.info(),compileNs})});
}
module.exports=Object.freeze({...M,compile,compose:(plans,wires)=>compile(M.compose(plans,wires).program)});
