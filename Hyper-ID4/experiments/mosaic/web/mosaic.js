"use strict";
const Product=require("./product.js");
const Cadence=require("../../cadence/web/cadence.js");
const {machine,fromFoundry,guest}=require("./machine.js");
const {propose}=require("./propose.js");
const {prove,algebra}=require("./check.js");
const {ensure,num,shape}=require("./schema.js");
const {contract}=require("./state.js");
const {literal}=require("./literal.js");
const {build}=require("./schedule.js");
const {price}=require("./price.js");
function compile(source,options={}){
  shape(options,["proof","mode","policy","budget"]);
  const {mode="local",policy="auto",budget=100000}=options;
  ensure(["local","eager","ordered"].includes(mode)&&["auto","base","proof"].includes(policy));
  num(budget,1,1e7);
  const start=process.hrtime.bigint();
  const proof=prove(source,options.proof===undefined?propose(source):options.proof);
  const {program}=proof,{nodes}=program;
  const plans=nodes.map(n=>n.kind==="cell"?Cadence.create([n.config]):machine(n));
  const api=contract(program,plans),relations=algebra(program),pricing=price(nodes,plans,policy);
  const advance=build(proof,plans,api,pricing,mode,budget);
  const direct=(s,dt,w)=>literal(program,plans,api,s,dt,w);
  const ns=Number(process.hrtime.bigint()-start);
  const info=()=>({mode,policy,buildNs:ns,price:pricing.info(),nodes:nodes.length,
    deferred:proof.links.filter(r=>r.type==="Accumulate").length});
  const engine={adaptive:opts=>require("./adaptive.js").adaptive(engine,api,opts),product:(s,opts)=>Product.product(compile,engine,api,s,opts),...require("./cycle.js").cycle(program,api,advance,direct),program,relations,initial:api.initial,edit:api.edit,advance,direct,info,
    proof:()=>structuredClone(proof),history:()=>require("./history.js").create(engine,compile)};
  return Object.freeze(engine);
}
module.exports=Object.freeze({compose:(ms,links)=>Product.compose(compile,ms,links),compile,propose,verify:prove,machine,fromFoundry,guest,
  horizon:require("./horizon.js")});
