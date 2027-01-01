"use strict";
const {factory,grid}=require("../../mosaic/app/scenarios.js");

function cascade(){
  const nodes=[],wires=[],details=[];
  const labels=["Oscillator","Pickup","Transfer","Totalizer"];
  const row=(delay,emit,matrix)=>({delay,emit,next:0,matrix});
  nodes.push({kind:"machine",width:2,rows:[row(7,true,[[3,0,2],[1,1,3]])]});
  details.push({phases:["Clocking"],digits:["Phase","History"],note:"One pulse every seven ticks. Every 101st pulse arms the pickup."});
  for(const [i,every] of [101,103,107].entries()){
    const delay=i+2;
    nodes.push({kind:"machine",width:2,rows:[
      row(13+i,false,[[1,0,1],[1,3,4]]),row(delay,true,[[3,1,7],[0,1,1]])]});
    const source={from:i,to:i+1,event:"pulse",every};
    wires.push({...source,action:{op:"goto",value:1}});
    wires.push({...source,action:{op:"add",digit:1,value:i+1}});
    details.push({phases:["Ready","Armed"],digits:["Phase","History"],
      note:"Each group of "+every+" pulses from "+labels[i]+" arms this station. It emits one pulse "+delay+" ticks later and returns to Ready."});
  }
  return {title:"Pulse cascade",description:"Four stations divide a clock in sequence. Try a quintillion ticks to see how the compiler composes the stages.",
    spec:{nodes,wires},labels,details};
}

module.exports={factory,grid,cascade};
