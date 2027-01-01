"use strict";
const {normalize}=require("./schema.js");
const digit=(a,x)=>a.op==="xor"?x^a.value:a.op==="add"?(x+a.value)%16:a.value;
function central(n,a){
  const j=a.digit;
  for(const r of n.rows){
    for(let i=0;i<n.width;i++){
      const m=r.matrix[i];
      for(let x=0;x<16;x++){
        const delta=m[j]*(digit(a,x)-x);
        if(i!==j){
          if(delta%16)return false;
        }else{
          let offsets=new Set([m[n.width]]);
          for(let k=0;k<n.width;k++)if(k!==j&&m[k]){
            const old=[...offsets];
            for(const b of old)for(let h=1;h<16;h++)offsets.add((b+m[k]*h)%16);
          }
          for(const b of offsets)if((m[j]*digit(a,x)+b)%16!==digit(a,(m[j]*x+b)%16))return false;
        }
      }
    }
  }
  return true;
}
function propose(source){
  const program=normalize(source),{nodes,wires}=program;
  const laws=nodes.map((n,i)=>n.kind==="cell"?
    {type:"Sorter",node:i,clocks:[n.config,...n.config.lanes].map(c=>[c.period,c.phase]),capacities:n.config.lanes.map(l=>l.capacity)}:
    {type:"Affine",node:i,rows:n.rows.map(r=>[r.next,r.delay,r.emit,r.matrix])});
  const cache=new Map();
  const links=wires.map((w,id)=>{
    const {to,from,action:a}=w;
    const clock={type:"Every",source:from,event:w.event,divisor:w.every,phase:w.phase};
    const ordered={type:"Deliver",id,clock,target:to,action:a};
    if(nodes[from].kind!=="machine"||a.digit===undefined)return ordered;
    const key=[to,a.digit,a.op,a.value].join("/");
    if(!cache.has(key))cache.set(key,central(nodes[to],a));
    if(!cache.get(key))return ordered;
    const peers=[];
    for(let j=0;j<wires.length;j++){
      const v=wires[j],b=v.action;
      if(j===id||v.to!==to||b.digit!==a.digit)continue;
      for(let x=0;x<16;x++)if(digit(a,digit(b,x))!==digit(b,digit(a,x)))return ordered;
      peers.push(j);
      if(peers.length>256)return ordered;
    }
    return {type:"Accumulate",observation:"boundary",delivery:ordered,
      under:[{type:"CommutesWithSteps",node:to,wire:id},{type:"CommutesWithInputs",ids:peers,wire:id}]};
  });
  return structuredClone({version:1,program,laws,links});
}
module.exports={propose};
