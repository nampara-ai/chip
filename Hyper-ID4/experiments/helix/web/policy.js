"use strict";
const {shape,num}=require("../../mosaic/web/schema.js");
const {time}=require("../../mosaic/web/state.js");
const {probeAnchor}=require("./anchor.js");
const {affine}=require("./fiber.js");
const limit=1000000000n;
const now=()=>process.hrtime.bigint();
function session(plan,feedback,opts={}){
  shape(opts,["uses","profiles","attempts"]);
  const uses=num(opts.uses??1,1,1000000),capacity=num(opts.profiles??4,1,64);
  const attempts=num(opts.attempts??256,1,4096);
  const {nodes,wires}=plan.program;
  const machines=nodes.every(n=>n.kind==="machine");
  const out=nodes.map(()=>[]),degree=nodes.map(()=>0);
  for(const w of wires){out[w.from].push(w.to);degree[w.to]++}
  const ready=nodes.flatMap((_,i)=>degree[i]?[]:[i]);
  for(const i of ready)for(const j of out[i])if(!--degree[j])ready.push(j);
  const cyclic=machines&&ready.length<nodes.length;
  const density=machines?nodes.reduce((a,n)=>a+1/Math.min(...n.rows.map(r=>r.delay)),0):0;
  const size=nodes.length+wires.length;
  const cost=nodes.reduce((a,n)=>a+(1+(n.width??0))**2,wires.length);
  const linear=cyclic&&affine(wires.map(w=>w.action));
  const profiles=new Map();
  let prior;
  const stats={requests:0,elapsedNs:0,buildNs:0,trials:0,declined:0,anchors:0,anchorNs:0,
    failures:0,failedNs:0,routes:{native:0,orbit:0,hierarchy:0,mosaic:0,feedback:0,anchor:0}};
  function previous(s,t,w){
    prior??=plan.session({uses,profiles:capacity,attempts});
    return prior.advance(s,t,w);
  }
  function profile(s){
    let key="";
    for(const p of s.parts){
      key+=":"+p.q+","+p.age;
      if(!linear)for(const d of p.x)key+=","+(d&3);
    }
    for(const w of wires)if(w.every>1)key+="/"+(s.parts[w.from].pulses%BigInt(w.every));
    const row=profiles.get(key)??{failed:0,recent:0};
    profiles.delete(key);
    if(profiles.size===capacity)profiles.delete(profiles.keys().next().value);
    profiles.set(key,row);
    return row;
  }
  function choose(s,t,w){
    time(time(s.t)+time(t));
    if(!machines)return previous(s,t,w);
    const effort=Number(t)*density,wide=t>limit;
    if(!cyclic){
      try{return previous(s,t,w)}catch(e){
        if(!wide||!(e instanceof RangeError&&/exhausted/.test(e.message)))throw e;
      }
    }
    if(!wide&&effort<128)return plan.native(s,t,w);
    const horizon=Math.min(250000,Math.max(256*size,384*cost));
    if(!wide&&effort<horizon)return plan.orbit(s,t,w);
    const usesLeft=Math.max(1,uses-stats.requests);
    if(!wide&&uses>1&&stats.requests+1===uses&&!profiles.size&&effort<2000000)return plan.orbit(s,t,w);
    plan.native(s,0n,w);
    const row=profile(s);
    if(row.law?.matches(s))return row.law.advance(s,t,w);
    function attempt(steps){
      if(steps<=row.failed)return;
      const c=now();
      stats.trials++;
      const g=feedback(s,{steps});
      const ok=g.matches(s);
      stats.buildNs+=Number(now()-c);
      if(!ok){row.failed=steps;stats.declined++;return}
      row.law=g;row.anchor=null;row.proposal=null;
      return g.advance(s,t,w);
    }
    const available=Math.min(32768,Math.max(32,Math.floor(effort/(size*64))));
    const target=Math.ceil((384+cost*9)/Math.sqrt(Math.min(usesLeft,8)));
    if(w==null&&row.anchor?.eligible(s,t)){
      const {lead,period}=row.anchorInfo;
      const replay=lead+(t-lead)%period;
      if(Number(replay)*row.rate>target){
        const r=attempt(available);
        if(r)return r;
      }
      return row.anchor.advance(s,t);
    }
    if(wide){
      const r=attempt(32768);
      return r??previous(s,t,w);
    }
    const p=row.proposal;
    const residual=p&&t>=p.lead?Number(p.lead+(t-p.lead)%p.period)*row.rate:row.recent;
    const expensive=residual>target||row.recent>target*3;
    if(w==null&&(expensive||effort>2000000)){
      const r=attempt(available);
      if(r)return r;
    }
    if(w==null&&p&&t>=p.lead+p.period&&row.recent>256){
      row.proposal=null;
      const start=now();
      row.anchor=p.build();row.anchorInfo=row.anchor.info();
      stats.anchors++;stats.anchorNs+=Number(now()-start);
      if(row.anchor.eligible(s,t))return row.anchor.advance(s,t);
    }
    const a=now();
    try{
      const probe=w==null&&linear?probeAnchor(plan,s,t):null;
      const result=probe?probe.answer:plan.orbit(s,t,w);
      if(w==null){
        const {cuts,period,lead,skipped}=result.work;
        row.rate=cuts/Number(t-skipped);

        row.recent=cuts;
        row.proposal=probe&&period&&cuts>256?{lead,period,build:probe.build}:null;
      }
      return result;
    }catch(e){
      if(!(e instanceof RangeError&&e.message==="native event budget exhausted"))throw e;
      stats.failures++;stats.failedNs+=Number(now()-a);
      return attempt(32768)??previous(s,t,w);
    }
  }
  function advance(s,t,w){
    const a=now(),result=choose(s,t,w);
    stats.elapsedNs+=Number(now()-a);stats.requests++;stats.routes[result.work.route]++;
    return result;
  }
  return Object.freeze({advance,info:()=>structuredClone({...stats,profiles:profiles.size,cyclic})});
}
module.exports={session};
