"use strict";
const {ensure,list,num,shape,event,validateAction}=require("./schema.js");
const bound=1n<<4096n;
function nat(n){
  ensure(typeof n==="bigint"&&n>=0n,"invalid natural");
  return n;
}
function time(t){ensure(nat(t)<bound,"time overflow");return t}
function apply(x,a,n=1n){
  if(!n)return;
  const d=a.digit;
  switch(a.op){
    case "feed":x.enabled[a.lane]=a.value;break;
    case "pack":x.packing=a.value;break;
    case "deliver":
      if(x.q[a.lane]<a.capacity)x.q[a.lane]++;
      else x.blocked[a.lane]=time(x.blocked[a.lane]+1n);
      break;
    case "goto":x.q=a.value;x.age=0;break;
    case "add":x.x[d]=(x.x[d]+Number(n%16n)*a.value)&15;break;
    case "xor":if(n%2n)x.x[d]^=a.value;break;
    case "set":x.x[d]=a.value;break;
    default:throw RangeError("invalid action");
  }
}
function action(node,a){
  validateAction(node,a);
  return a.op==="deliver"?{...a,capacity:node.config.lanes[a.lane].capacity}:a;
}
function contract(program,plans){
  const {nodes,wires}=program,n=nodes.length;
  function initial(){
    return {t:0n,counts:wires.map(()=>0n),calls:0n,clocks:0n,
      parts:plans.map((p,i)=>nodes[i].kind==="cell"?p.initial().cells[0]:p.initial())};
  }
  function copy(input){
    shape(input,["t","counts","calls","clocks","parts"]);
    const t=time(input.t);
    const counts=list(input.counts,wires.length,wires.length).map(nat);
    const parts=list(input.parts,n,n).map((s,i)=>{
      if(nodes[i].kind==="cell"){
        shape(s,["q","enabled","packing","shipped","blocked","turn","bus","idle"]);
        return plans[i].advance({t,cells:[s]},0n).state.cells[0];
      }
      plans[i].validate(s);
      return {...s,x:s.x.slice()};
    });
    return {t,parts,counts,calls:nat(input.calls),clocks:nat(input.clocks)};
  }
  function edit(input,id,cmd){
    const x=copy(input);
    apply(x.parts[num(id,0,n-1)],action(nodes[id],cmd));
    return x;
  }
  function begin(input,dt,watch){
    const state=copy(input),end=time(state.t+time(dt));
    if(watch!=null){
      shape(watch,["node","event"]);
      event(nodes[num(watch.node,0,n-1)],watch.event);
    }
    return {state,end};
  }
  return {initial,begin,edit,copy};
}
module.exports={contract,nat,time,apply,action};
