"use strict";
const {sparse}=require("./sparse.js");
const {hint}=require("../../residue/web/memory.js");
const clock=()=>process.hrtime.bigint();
const ceiling=1000000000n;
function session(p,trajectory,feedback,options={}){
  const fallback=p.session(options),{nodes,wires}=p.program;
  if(!nodes.every(n=>n.kind==="machine")||!wires.length)return fallback;
  const uses=options.uses??1,capacity=options.profiles??4;
  const independent=!wires.some(w=>w.action.op==="goto");
  const constant=independent&&nodes.every(n=>n.rows.length===1);
  const rate=constant?wires.reduce((sum,w)=>{
    const r=nodes[w.from].rows[0];
    return sum+(r.emit?1/(w.every*r.delay):0);
  },0):Infinity;
  const objective=nodes.reduce((a,n)=>a+(n.width+1)**2*n.rows.length,wires.length);
  const density=nodes.reduce((a,n)=>a+1/Math.min(...n.rows.map(r=>r.delay)),0);
  const data={requests:0,buildNs:0,elapsedNs:0,proposals:0,declined:0,reused:0,routes:{}};
  let route,quiet,gaps;
  const residents=[];
  function attempt(f){
    const start=clock();
    data.proposals++;
    const law=f();
    data.buildNs+=Number(clock()-start);
    if(!(law.accepted??law.cost().accepted))data.declined++;
    return law;
  }
  function choose(s,t,w){
    const wide=t>ceiling;
    const cost=density*Number(t);
    const forecast=Math.min(4,Math.max(1,uses-data.requests));
    const tryWide=wide||cost>2000000;
    if(route?.accepted&&(wide||cost>=128)){
      data.reused++;
      return route.advance(s,t,w);
    }
    for(let i=0;i<residents.length;i++)if(residents[i].matches(s)){
      const law=residents.splice(i,1)[0];
      residents.unshift(law);
      data.reused++;
      return law.advance(s,t,w);
    }
    const estimate=Number(t)*rate;
    const light=constant&&!wide&&cost>=64&&rate<density/4&&!(quiet??=hint(p.program));
    if(light&&estimate*forecast<=1024)return (gaps??=sparse(p))(s,t,w);
    if(independent&&!route&&(wide||w==null&&cost*forecast>=32*objective)){
      quiet??=hint(p.program);
      if(!quiet||wide)route=attempt(trajectory);
      if(route?.accepted)return route.advance(s,t,w);
    }
    if(light&&estimate<=16384&&route&&!route.accepted)return (gaps??=sparse(p))(s,t,w);
    if(tryWide){
      const law=attempt(()=>feedback(s));
      if(law.cost().accepted){
        if(residents.length===capacity)residents.pop();
        residents.unshift(law);
        return law.advance(s,t,w);
      }
    }
    return fallback.advance(s,t,w);
  }
  function advance(s,t,w){
    const start=clock(),result=choose(s,t,w),key=result.work.route;
    data.requests++;
    data.routes[key]=(data.routes[key]??0)+1;
    data.elapsedNs+=Number(clock()-start);
    return result;
  }
  const info=()=>structuredClone({...data,residents:residents.length,trajectory:route?.accepted,fallback:fallback.info()});
  return Object.freeze({advance,info});
}
module.exports={session};
