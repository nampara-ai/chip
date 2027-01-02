"use strict";
const {receiver:parent}=require("../../residue/web/receiver.js");
const {volume}=require("../../residue/web/discover.js");
const {Refusal}=require("../../helix/web/clock.js");
const {observe}=require("./observer.js");
function receiver(i,system,program,s,budget,compile,view){
  const g=view.group;
  if(!view.cert&&g.ports&&(g.coupled||g.terms.some(v=>v.entries>BigInt(budget.tape)||v.deliveries>BigInt(budget.tape)))){
    const total=g.split?volume(system.sources[i],system.sources,program.wires,system.incoming[i],s):g.terms[0];
    const grant={...budget};
    try{
      const law=observe(i,system,program,s,grant,total);
      if(law){Object.assign(budget,grant);return law}
    }catch(e){if(!(e instanceof Refusal))throw e}
    for(const k in grant)budget[k]=Math.max(0,grant[k]);
  }
  return parent(i,system,program,s,budget,compile,view);
}
module.exports={receiver};
