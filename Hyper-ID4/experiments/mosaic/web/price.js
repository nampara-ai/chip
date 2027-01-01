"use strict";
const {coordinate}=require("./horizon.js");
const now=()=>process.hrtime.bigint();
function price(nodes,plans,policy){
  const prices=nodes.map(()=>new Map());
  function settle(i,x,t,dt,work){
    const c=nodes[i].config,slots=dt/BigInt(c.period);
    function base(){
      const r=plans[i].advance({t,cells:[x]},dt);
      return {cell:r.state.cells[0],calls:r.work.calls,clocks:r.work.clocks,work:r.work};
    }
    if(policy==="base"||policy==="auto"&&slots<512n)return base();
    const key=[slots.toString(2).length,Number(x.packing),x.enabled.reduce((m,v)=>2*m+Number(v),0),
      Math.min(2,x.q.reduce((s,v)=>s+v,0))].join("/");
    const db=prices[i];
    if(!db.has(key)){
      if(db.size===64)db.delete(db.keys().next().value);
      db.set(key,{n:0,base:0,proof:0,misses:0});
    }
    const row=db.get(key);
    const first=slots>4096n&&x.packing&&x.q.every(v=>v===0);
    const trial=policy==="proof"||(!row.n?first:row.n===1?!row.proof:
      row.n%16===0?row.base<row.proof:row.proof<row.base);
    const k=trial?"proof":"base",start=now();
    let result;
    try{result=trial?coordinate(c,x,t,dt):base()}
    catch(e){
      if(policy!=="auto"||!(e instanceof RangeError)||e.message!=="event budget exhausted")throw e;
      row.misses++;work.misses++;
      result=trial?base():coordinate(c,x,t,dt);
    }
    const elapsed=Number(now()-start);
    row.n++;
    row[k]=row[k]?(row[k]*3+elapsed)/4:elapsed;
    work.trials[k]++;work.trials.ns+=elapsed;
    return result;
  }
  return {settle,info:()=>prices.map(db=>Array.from(db,([key,x])=>({key,...x})))};
}
module.exports={price};
