"use strict";
const {isDeepStrictEqual:equal}=require("node:util");
const {ensure,num,shape,freeze}=require("../../mosaic/web/schema.js");
const engine=require("../web/invariant.js");
function table(actions){
  const t=Array.from({length:16},(_,i)=>i);
  for(const {op,value} of actions){
    ensure(op==="xor"||op==="set"||op==="add","operation");
    num(value,0,15);
    for(let i=0;i<t.length;i++)t[i]=op==="xor"?t[i]^value:op==="set"?value|0:(t[i]+value)&15;
  }
  return t;
}
function primitive(t){
  const value=t[0];
  if(t.every((x,i)=>x===((i+value)&15)))return {op:"add",value};
  if(t.every(x=>x===value))return {op:"set",value};
  if(t.every((x,i)=>x===(i^value)))return {op:"xor",value};
  return null;
}
const collapse=actions=>primitive(table(actions));
const copyWires=program=>({...program,wires:program.wires.map(w=>({...w}))});
function rewrite(program){
  const reduced=copyWires(program),active=new Map(),runs=[],groups=[];
  for(const [j,w] of program.wires.entries()){
    if(w.action.op==="goto")continue;
    const target=w.to*16+w.action.digit;
    let run=active.get(target);
    if(!run||run.from!==w.from||run.every!==w.every||run.phase!==w.phase){
      run={from:w.from,every:w.every,phase:w.phase,ids:[]};
      runs.push(run);
      active.set(target,run);
    }
    run.ids.push(j);
  }
  for(const {ids} of runs){
    if(ids.length<2)continue;
    const t=table(ids.map(j=>program.wires[j].action)),op=primitive(t);
    if(!op)continue;
    const last=ids.at(-1);
    for(const j of ids){
      const digit=program.wires[j].action.digit;
      reduced.wires[j].action={digit,...(j===last?op:{op:"add",value:0})};
    }
    groups.push({ids,table:t});
  }
  return freeze({type:"Batch",program,reduced,groups});
}
function evaluate(x,ids,wires){
  for(const index of ids){
    const {op,value}=wires[index].action;
    switch(op){
      case "add":x=(x+value)%16;break;
      case "set":x=value;break;
      case "xor":x^=value;break;
      default:throw RangeError("operation");
    }
  }
  return x;
}
function check(program,claim){
  shape(claim,["type","program","reduced","groups"]);
  ensure(claim.type==="Batch"&&equal(program,claim.program),"program mismatch");
  const {groups,reduced}=claim,{wires}=program;
  ensure(Array.isArray(groups)&&groups.length<=wires.length/2,"groups");
  const reconstructed=copyWires(program),seen=new Set();
  for(const g of groups){
    shape(g,["ids","table"]);
    const {ids,table}=g;
    ensure(Array.isArray(ids)&&ids.length>=2&&ids.length<=wires.length,"word");
    ensure(Array.isArray(table)&&table.length===16,"image");
    const first=wires[num(ids[0],0,wires.length-1)],digit=first.action.digit;
    ensure(first.action.op!=="goto","command");
    let k=0;
    for(let j=ids[0];j<=num(ids.at(-1),0,wires.length-1);j++){
      const w=wires[j];
      if(w.to!==first.to||w.action.digit!==digit)continue;
      ensure(j===ids[k++]&&!seen.has(j),"interference");
      seen.add(j);
      ensure(w.from===first.from&&w.phase===first.phase&&w.every===first.every,"selector");
      const a=reduced.wires[j].action;
      ensure(a.digit===digit,"target");
      reconstructed.wires[j].action=a;
    }
    ensure(k===ids.length,"length");
    for(let x=0;x<16;x++){
      const expected=evaluate(x,ids,wires);
      ensure(table[x]===expected&&expected===evaluate(x,ids,reduced.wires),"word mismatch");
    }
  }
  ensure(equal(reconstructed,reduced),"unaccounted edit");
}
function compile(spec){
  const original=engine.compile(spec),{program,initial,native}=original;
  ensure(program.nodes.every(n=>n.kind==="machine"),"machines required");
  const relation=rewrite(program);
  check(program,relation);
  const plan=relation.groups.length?engine.compile(relation.reduced):original;
  const certificate=()=>structuredClone(relation);
  function verify(claim){
    const copy=structuredClone(claim);
    check(program,copy);
    ensure(equal(copy,relation),"noncanonical proof");
    return true;
  }
  function wrap(law){
    const proof=()=>law.cost().accepted?{type:"BatchFeedback",program:structuredClone(program),
      relation:certificate(),inner:law.proof()}:null;
    return Object.freeze({...law,proof});
  }
  const feedback=(s,limits)=>wrap(plan.feedback(s,limits));
  function verifyFeedback(s,claim,limits){
    const copy=structuredClone(claim);
    shape(copy,["type","program","relation","inner"]);
    ensure(copy.type==="BatchFeedback"&&equal(copy.program,program),"feedback program");
    verify(copy.relation);
    return wrap(plan.verifyFeedback(s,copy.inner,limits));
  }
  return Object.freeze({program,initial,native,feedback,verifyFeedback,certificate,verify,
    session:plan.session,advance:plan.advance,info:plan.info});
}
module.exports=Object.freeze({compile,collapse});
