"use strict";
const {stamp}=require("../../mosaic/web/cycle.js");
const {ensure,num,shape}=require("../../mosaic/web/schema.js");
const {time}=require("../../mosaic/web/state.js");
const {isDeepStrictEqual:equal}=require("node:util");
const {returnLaw}=require("./return.js");
const now=()=>process.hrtime.bigint();
const ceiling=1000000000n;
function limit(e){
  return e instanceof RangeError&&["native event budget exhausted","native time limit","interaction budget exhausted",
    "event budget exhausted","orbit probe exhausted"].includes(e.message);
}
function wide(native,program,s,t,w){
  time(time(s.t)+time(t));
  const horizon=262144n;
  const trial=native.orbit(s,horizon,w);
  if(trial.hit)return trial;
  const period=trial.work.skipped;
  if(!period)throw RangeError("orbit probe exhausted");
  const prior=native.orbit(s,horizon-period,w);
  const a=prior.state,b=trial.state;
  ensure(!prior.hit&&equal(stamp(program,a),stamp(program,b)),"wide orbit control");
  const copies=(t-horizon)/period;
  const scale=(x,y)=>y+copies*(y-x);
  const array=(x,y)=>y.map((v,j)=>scale(x[j],v));
  for(let i=0;i<b.parts.length;i++){
    const x=a.parts[i],y=b.parts[i];
    if(x.x){
      ensure(equal(x.x,y.x),"wide orbit payload");
      y.rounds=scale(x.rounds,y.rounds);y.pulses=scale(x.pulses,y.pulses);
    }else{
      ensure(x.bus===y.bus,"wide orbit bus");
      y.idle=time(scale(x.idle,y.idle));
      for(const key of ["blocked","shipped"])y[key]=array(x[key],y[key]).map(time);
    }
  }
  b.t+=copies*period;b.calls=scale(a.calls,b.calls);b.clocks=scale(a.clocks,b.clocks);b.counts=array(a.counts,b.counts);
  const result=native.orbit(b,(t-horizon)%period,w);
  ensure(!result.hit);
  result.work.skipped+=period*(copies+1n);
  result.work.lead=trial.work.lead;result.work.period=trial.work.period;
  result.work.cuts+=trial.work.cuts+prior.work.cuts;
  result.work.checks+=trial.work.checks+prior.work.checks;
  result.work.calls=result.state.calls-s.calls;result.work.clocks=result.state.clocks-s.clocks;
  return result;
}
function routes(plan,native){
  const label=(r,route)=>{
    r.work.route=route;r.work.skipped??=0n;
    return r;
  };
  const run={
    native:(s,t,w)=>label(native.advance(s,t,w),"native"),
    orbit:(s,t,w)=>label(t>ceiling?wide(native,plan.program,s,t,w):native.orbit(s,t,w),"orbit"),
    mosaic:(s,t,w)=>label(plan.advance(s,t,w),"mosaic")
  };
  function fallback(s,t,w){
    for(const k of t>ceiling?["orbit","mosaic"]:["native","orbit","mosaic"]){
      try{return run[k](s,t,w)}catch(e){if(!limit(e)||k==="mosaic")throw e}
    }
  }
  return {run,fallback};
}
function session(ctx,opts={}){
  shape(opts,["uses","profiles","attempts"]);
  const uses=num(opts.uses??1,1,1000000),capacity=num(opts.profiles??4,1,64);
  const attempts=num(opts.attempts??256,1,4096);
  const {nodes,wires}=ctx.plan.program;
  const profiles=new Map();
  const stats={requests:0,orbitTrials:0,orbitBuildNs:0,orbitReuses:0,trials:0,declined:0,buildNs:0,failedNs:0,failures:0,
    routes:{native:0,orbit:0,hierarchy:0,mosaic:0},elapsedNs:0};
  const density=nodes.reduce((a,n)=>a+(n.kind==="cell"?[n.config,...n.config.lanes].reduce((s,c)=>s+1/c.period,0):
    1/Math.min(...n.rows.map(r=>r.delay))),0);
  const open=ctx.plan.info().deferred===wires.length;
  const width=Math.max(1,...nodes.map(n=>n.width??0));
  const size=nodes.length+wires.length;
  const threshold=Math.max(256,64*size);
  const proofEstimate=attempts*nodes.length*(width+1)*32;
  const directed=nodes.map(()=>[]),degree=nodes.map(()=>0);
  for(const w of wires){directed[w.from].push(w.to);degree[w.to]++}
  const stack=nodes.flatMap((_,i)=>degree[i]?[]:[i]);
  for(const i of stack)for(const j of directed[i])if(!--degree[j])stack.push(j);
  const dag=stack.length===nodes.length&&nodes.every(n=>n.kind==="machine");
  const frameEstimate=128*size*(width+1)**2;
  const selectors=nodes.map(()=>[]);
  for(const wire of wires)if(wire.every>1)selectors[wire.from].push(BigInt(wire.every));
  function signature(s){
    let k="";
    for(let i=0;i<nodes.length;i++){
      const x=s.parts[i],n=nodes[i];
      if(n.kind==="machine"){
        k+=":"+x.q+","+x.age;
        for(const d of selectors[i])k+=","+(x.pulses%d);
      }else{
        k+=":"+x.turn+","+x.packing+","+x.q.join(",")+","+x.enabled.join(",")+","+s.t%BigInt(n.config.period);
        for(const l of n.config.lanes)k+=","+s.t%BigInt(l.period);
      }
    }
    return k;
  }
  function finish(r,started){
    stats.requests++;stats.routes[r.work.route]++;stats.elapsedNs+=Number(now()-started);
    return r;
  }
  function advance(s,t,w){
    const started=now();
    time(time(s.t)+time(t));
    const effort=Math.min(1e12,Number(t)*density);
    if(t<=ceiling&&effort<=threshold){
      try{return finish(ctx.run.native(s,t,w),started)}catch(e){
        if(!limit(e))throw e;
        stats.failures++;stats.failedNs+=Number(now()-started);
      }
    }
    const key=signature(s);
    const row=profiles.get(key)??{calls:0,last:0n,growth:0,tried:false,law:null,seen:{},saved:0};
    profiles.delete(key);
    if(profiles.size>=capacity)profiles.delete(profiles.keys().next().value);
    profiles.set(key,row);
    row.growth=row.calls&&t>row.last?Math.min(4,row.growth+1):0;
    const expected=Math.max(1,uses-stats.requests,row.growth+1);
    const factor=row.last?Math.min(1e6,Number(t*1024n/row.last)/1024):1;
    function attempt(){
      if(row.tried)return;
      const a=now();
      row.tried=true;stats.trials++;
      try{
        const g=ctx.hierarchy(s,{attempts});
        if(g.info().accepted)row.law=g;
        else stats.declined++;
      }finally{stats.buildNs+=Number(now()-a)}
    }
    if(!w&&row.probe&&!row.cached&&t>=row.probe.lead+2n*row.probe.period){
      const {lead,period}=row.probe;
      const start=now();
      stats.orbitTrials++;
      try{row.cached=returnLaw(ctx.run,ctx.plan.program,s,lead,period)}
      catch(e){if(!limit(e))throw e}
      finally{row.probe=null;stats.orbitBuildNs+=Number(now()-start)}
    }
    if(!w&&row.cached?.eligible(s,t)){
      const result=row.cached.advance(s,t);
      stats.orbitReuses++;
      row.calls++;row.last=t;
      return finish(result,started);
    }
    const seen=row.seen;
    const prediction=seen.native?seen.native*Math.min(1e6,Number(t*1024n/row.nativeT)/1024):0;
    const estimatedCuts=row.recent==null?effort:Math.min(1e12,factor*row.recent);
    const returns=!!row.saved&&seen.orbit!==undefined;
    const amortized=Math.max(expected,row.calls>1?Math.min(8,row.calls):1);
    const worth=row.recent!=null&&amortized*estimatedCuts>proofEstimate&&amortized>1&&!returns;
    if(!open&&!w&&(t>ceiling||dag&&effort*expected>frameEstimate||worth&&(!prediction||prediction*expected>1000*size)))attempt();
    const prefer=returns||seen.orbit===undefined||!seen.native&&row.last<t||
      (seen.native!==undefined&&seen.orbit<prediction)||row.calls%8===0;
    const order=prefer?["orbit","native"]:["native","orbit"];
    if(open&&effort>=threshold*8)order.unshift("mosaic");
    else order.push("mosaic");
    if(!row.law)order.splice(open?2:1,0,"hierarchy");
    else if(!seen.hierarchy||t>ceiling||seen.hierarchy<Math.min(prediction||Infinity,seen.orbit??Infinity))order.unshift("hierarchy");
    else order.push("hierarchy");
    let error;
    for(const k of order){
      if(k==="native"&&t>ceiling)continue;
      if(k==="hierarchy"){
        attempt();
        if(!row.law)continue;
      }
      const a=now();
      try{
        const result=k==="hierarchy"?row.law.advance(s,t,w):ctx.run[k](s,t,w);
        const ns=Number(now()-a);
        seen[k]=seen[k]?(seen[k]*3+ns)/4:ns;
        if(k==="native")row.nativeT=t;
        if((k==="native"||k==="orbit")&&!w)row.recent=result.work.cuts;
        if(k==="orbit"){
          row.saved=result.work.skipped>0n;
          if(result.work.period>0n&&!w&&t<=ceiling){
            row.probe={period:result.work.period,lead:result.work.lead};
            row.cached=null;
          }
        }
        row.calls++;row.last=t;
        return finish(result,started);
      }catch(e){
        if(!limit(e))throw e;
        error=e;stats.failures++;stats.failedNs+=Number(now()-a);
      }
    }
    throw error;
  }
  return Object.freeze({advance,info:()=>structuredClone({...stats,profiles:profiles.size})});
}
module.exports={routes,session};
