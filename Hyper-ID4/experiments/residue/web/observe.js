"use strict";
const {time}=require("../../mosaic/web/state.js");
const {controls}=require("../../lattice/web/clocks.js");
const {Refusal}=require("../../helix/web/clock.js");
const {allocation}=require("./feedback.js");
const {series}=require("./series.js");
function project(plan,input,limits={}){
  const {program}=plan,state=plan.native(input,0n).state,budget=allocation(limits);
  const proof={type:"Projection",bits:2,program,state,groups:[],terms:[]};
  try{
    if(program.nodes.some(n=>n.kind!=="machine"))throw new Refusal("cell");
    if(program.wires.some(w=>w.action.op==="set"))throw new Refusal("reset");
    const system=controls(program,state,budget,proof);
    const parts=program.nodes.map((node,i)=>{
      const g=series(i,system,program,state,budget,2);
      proof.terms.push(g.terms);
      return g;
    });
    function advance(dt){
      const t=time(state.t+time(dt));
      const p=structuredClone(state);
      p.t=t;
      for(const [j,u] of p.parts.entries()){
        const v=system.sources[j].at(dt);
        u.q=v.q;u.age=v.age;u.rounds+=v.rounds;u.pulses+=v.pulses;
        u.x=parts[j].advance(u.x,dt);
      }
      for(const [j,w] of program.wires.entries()){
        const h=BigInt(w.phase),d=BigInt(w.every);
        p.counts[j]+=(p.parts[w.from].pulses+h)/d-(state.parts[w.from].pulses+h)/d;
      }
      return {bits:2,observation:p};
    }
    return Object.freeze({accepted:true,advance,proof:()=>structuredClone(proof)});
  }catch(e){
    if(!(e instanceof Refusal))throw e;
    return Object.freeze({accepted:false,reason:e.message,proof:()=>null});
  }
}
module.exports={project};
