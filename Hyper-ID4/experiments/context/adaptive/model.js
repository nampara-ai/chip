"use strict";
const Predictor=(()=>{
  const {features}=typeof module!=="undefined"?require("../web/policy.js"):Policy;
  const data=typeof module!=="undefined"?require("../web/prices.js"):Prices;
  const minimum=Math.min(...data.map(r=>r[2]));
  function estimate(vector){
    const local=data.map(([x,...cost])=>({cost,d:x.reduce((t,v,i)=>t+(v-vector[i])**2,0)}))
      .sort((a,b)=>a.d-b.d).slice(0,3);
    const distance=local[0].d;
    const weights=local.map(p=>!p.d?1:distance/p.d);
    const norm=weights.reduce((a,b)=>a+b);
    function value(j){
      const sum=local.reduce((s,p,i)=>s+weights[i]*Math.log(p.cost[j]),0);
      return Math.round(Math.exp(sum/norm));
    }
    return {price:value(0),marginal:value(1),roundPrice:value(2)};
  }
  function create(board,uses){
    const states=new Map();
    let calls=0;
    function decide(s,key,n,round,ready){
      if(!n)return {decision:"dense",reason:"zero"};
      if(!round&&n<=minimum)return {decision:"dense",reason:"marginal"};
      let row=states.get(key);
      if(!row){
        if(states.size===8)states.delete(states.keys().next().value);
        row={...estimate(features(board,s)),credit:0,count:0};
        states.set(key,row);
      }
      const {credit,count,price,marginal,roundPrice}=row;
      const horizon=Math.max(1,uses-calls);
      const rent=Math.max(0,n*(round?roundPrice:1)-marginal);
      const repeat=count?Math.min(rent,credit/count):rent;
      const build=rent>0&&(ready||credit+rent+(horizon-1)*repeat>=price);
      return {decision:build?"compiled":"dense",reason:build?ready?"resident":"amortized":"short",
        horizon,rent,repeat,price,marginal,roundPrice,credit};
    }
    function record(key,n,round,q,d){
      calls++;
      const row=states.get(key);
      if(!n||!row)return;
      if(d.decision==="dense"){
        row.credit+=Math.max(0,(round?q.work.rounds*row.roundPrice:q.elapsed)-row.marginal);
        row.count++;
      }else row.credit=row.count=0;
    }
    return {decide,record};
  }
  return {create,features,estimate};
})();
if(typeof module!=="undefined")module.exports=Predictor;
