"use strict";
const Policy=(()=>{
  const data=typeof module!=="undefined"?require("./prices.js"):Prices;
  function features(board,s){
    const {bytes,wires,mask}=board;
    const pending=[s.pc&mask],seen=new Set(),digits=new Set();
    let gates=0,pressure=0;
    for(let j=0;j<pending.length;j++){
      const pc=pending[j];
      if(seen.has(pc))continue;
      seen.add(pc);
      const op=bytes[pc],k=op>>4;
      if(k===11)digits.add(op&15);
      if(k!==15)pending.push((pc+1)&mask);
      if(k>=13)pending.push((pc+((op&15)^8)-8)&mask);
      if(k!==14)continue;
      gates++;
      let fan=8;
      for(let i=1;i<=mask;i++){
        const code=bytes[(pc-i)&mask],kind=code>>4,b=code&3;
        if(kind>=13||kind===7||kind===8)break;
        if(kind===1||kind===2){
          const v=(s.regs>>>(4*b))&15;
          if(b)fan=kind===1?v:16-v;
          break;
        }
      }
      pressure+=Math.log2(Math.max(1,fan));
    }
    const links=wires.filter(w=>w.mode==="set"||((w.scale|w.bias)&15)).length;
    return [Math.log2(1+digits.size),Math.log2(1+wires.length),Math.log2(1+gates),
      Math.min(5,pressure),Math.log2(1+digits.size/Math.max(1,links))];
  }
  function estimate(vector){
    const samples=data.map(([x,...cost])=>({cost,d:x.reduce((t,v,i)=>t+(v-vector[i])**2,0)}));
    samples.sort((a,b)=>a.d-b.d);
    const local=samples.slice(0,3);
    const value=i=>local.map(p=>p.cost[i]).sort((a,b)=>a-b)[1];
    return {price:value(0),marginal:value(1),roundPrice:value(2)};
  }
  function create(board,uses){
    const states=new Map();
    let calls=0;
    function decide(s,key,n,round,ready){
      if(!n)return {decision:"dense",reason:"zero"};
      let row=states.get(key);
      if(!row){
        if(states.size===8)states.delete(states.keys().next().value);
        row={...estimate(features(board,s)),credit:0};
        states.set(key,row);
      }
      const {credit,price,marginal,roundPrice}=row;
      const horizon=Math.max(1,uses-calls);
      const rent=Math.max(0,n*(round?roundPrice:1)-marginal);
      const build=rent>0&&(ready||credit+rent*horizon>=price);
      return {decision:build?"compiled":"dense",reason:build?ready?"resident":"amortized":"short",
        horizon,rent,price,marginal,roundPrice,credit};
    }
    function record(key,n,round,q,d){
      calls++;
      if(!n)return;
      const row=states.get(key);
      row.credit=d.decision==="dense"?row.credit+Math.max(0,
        (round?q.work.rounds*row.roundPrice:q.elapsed)-row.marginal):0;
    }
    return {decide,record};
  }
  return {create,features,estimate};
})();
if(typeof module!=="undefined")module.exports=Policy;
