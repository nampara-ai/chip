"use strict";
const {kernel}=require("./interactions.js");
const {words}=require("./words.js");
function interact(i,system,program,s,budget,plan,group){
  if(plan.ports.length<3)return;
  if(plan.stages>1&&plan.ports.some(p=>p.at.length>1)||group.width<=2){
    const g=words(i,system,program,s,budget);
    if(g)return g;
  }
  return kernel(plan,program.wires,budget);
}
module.exports={interact};
