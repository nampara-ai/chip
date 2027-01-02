"use strict";
const {receiver:inherited}=require("../../spectrum/web/receiver.js");
const {memory}=require("./memory.js");
const {tail}=require("./tail.js");
function receiver(i,system,program,s,budget,compile,view){
  if(view.cert)return memory(i,system,program,s,view.cert,budget);
  if(view.group.coupled&&view.group.ports>=3){
    const law=tail(i,system,program,s,budget,view.group);
    if(law)return law;
  }
  return inherited(i,system,program,s,budget,compile,view);
}
module.exports={receiver};
