"use strict";
const Source=require("./source.js");
const Checker=require("./check.js");
const Engine=require("./engine.js");
const Clock=require("./clock.js");
const Fabric=require("./fabric.js");
const History=require("./history.js");
function connect(programs,spec,options={}){
  if(!Array.isArray(programs)||!programs.length||programs.length>256)throw RangeError("process count");
  const processes=Array.from(programs,p=>{
    const start=structuredClone(p.start),machine=Engine.compile(p.devices,p.wires,p.proof,options);
    if(!machine.stream)throw new Checker.InvalidLaw("missing source law");
    return {start,machine,clock:machine.stream(start)};
  });
  function link(port){
    const {process:id,every=1n,phase=0n,pattern,...wire}=port;
    if(!Number.isInteger(id)||id<0||id>=processes.length||"clock" in port)throw RangeError("process port");
    let clock=Fabric.compose(processes[id].clock,Fabric.divider(every,phase));
    if(pattern!==undefined)clock=Fabric.gate(clock,pattern);
    return {...wire,clock};
  }
  const bus=Fabric.compile({...spec,wires:Array.from(spec.wires,link),reads:Array.from(spec.reads??[],link)});
  function run(ram,from,to,edits=[]){
    const receipt=bus.run(ram,from,to,edits);
    const outputs=processes.map(({start,machine,clock})=>{
      const r=machine.runBig(start,receipt.at);
      if(r.elapsed!==receipt.at||r.status!=="deadline"||r.work.rounds!==clock.count(receipt.at))throw Error("producer clock disagreement");
      return r;
    });
    return {...receipt,outputs};
  }
  return Object.freeze({run,info:()=>({bus:bus.info(),processes:processes.map(x=>x.machine.describe(x.start))})});
}
module.exports=Object.freeze({...Engine,...Source,...Checker,Clock,Fabric,History,connect});
