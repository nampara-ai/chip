"use strict";
const {shape,num}=require("../../mosaic/web/schema.js");
const {time}=require("../../mosaic/web/state.js");
const {probeAnchor}=require("./anchor.js");
const {affine}=require("../../helix/web/fiber.js");
const limit=1000000000n;
const now=()=>process.hrtime.bigint();
function compatible(keys,s){
  for(let i=0;i<keys.length;i++){
    const a=s.parts[i].x,b=keys[i];
    for(let j=0;j<a.length;j++)if(a[j]!==b[j])return false;
  }
  return true;
}
function checkpoint(s,result,t){
  const parts=result.state.parts.map((y,i)=>({
    q:y.q,age:y.age,x:y.x.slice(),rounds:y.rounds-s.parts[i].rounds,pulses:y.pulses-s.parts[i].pulses
  }));
  const counts=result.state.counts.map((c,j)=>c-s.counts[j]);
  const digits=s.parts.map(p=>p.x.slice());
  return {t,resume(input){
    if(!compatible(digits,input))return;
    const out={t:input.t+t,calls:input.calls,clocks:input.clocks,counts:counts.map((c,j)=>input.counts[j]+c),
      parts:parts.map((v,i)=>({q:v.q,age:v.age,x:v.x.slice(),rounds:input.parts[i].rounds+v.rounds,pulses:input.parts[i].pulses+v.pulses}))};
    return out;
  }};
}
function dispersion(nodes,wires,cost){
  let joint=1,peak=1;
  const local=nodes.map(()=>1);
  function combine(a,b){
    let x=a,y=b;
    while(y)[x,y]=[y,x%y];
    return Math.min(2**40,a/x*b);
  }
  for(const w of wires)if(w.action.op!=="goto"&&w.every>1){
    joint=combine(joint,w.every);
    local[w.to]=combine(local[w.to],w.every);
    peak=Math.max(peak,local[w.to]);
  }
  return joint/peak>=cost?Math.log2(1+peak):Infinity;
}
function session(plan,feedback,cyclic,opts={}){
  shape(opts,["uses","profiles","attempts","reuse"]);
  const uses=num(opts.uses??1,1,1000000),capacity=num(opts.profiles??4,1,64);
  const attempts=num(opts.attempts??256,1,4096);
  const reuse=opts.reuse??true;
  if(typeof reuse!=="boolean")throw RangeError("reuse flag");
  const {nodes,wires}=plan.program;
  const machines=nodes.every(n=>n.kind==="machine");
  const density=cyclic?nodes.reduce((a,n)=>a+1/Math.min(...n.rows.map(r=>r.delay)),0):0;
  const size=nodes.length+wires.length;
  let separation;
  const cost=nodes.reduce((a,n)=>a+(1+(n.width??0))**2,wires.length);
  const linear=cyclic&&affine(wires.map(w=>w.action));
  const profiles=new Map();
  let prior;
  const stats={requests:0,elapsedNs:0,buildNs:0,trials:0,declined:0,anchors:0,anchorNs:0,
    failures:0,failedNs:0,routes:{native:0,orbit:0,hierarchy:0,mosaic:0,feedback:0,anchor:0,prefix:0,cached:0}};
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
    const wide=t>limit;
    if(!cyclic){
      try{return previous(s,t,w)}catch(e){
        if(!machines||!wide||!(e instanceof RangeError&&/exhausted/.test(e.message)))throw e;
      }
    }
    const effort=Number(t)*density;
    if(!wide&&effort<128)return plan.native(s,t,w);
    if(!wide&&effort<Math.min(2000000,Math.max(256*size,160*cost)))return plan.orbit(s,t,w);
    const left=Math.max(1,uses-stats.requests);
    const last=effort<2000000&&uses>1&&stats.requests+1===uses;
    if(!wide&&last&&!profiles.size)return plan.orbit(s,t,w);
    plan.native(s,0n,w);
    const row=profile(s);
    if(w==null&&row.saved&&row.saved.t<=t){
      const extra=t-row.saved.t;
      if(!extra||extra<=limit&&extra*2n<=t&&Number(extra)*density<=Math.min(2000000,Math.max(row.recent,128))){
        const base=row.saved.resume(s);
        if(base){
          if(!extra)return {state:base,hit:null,work:{route:"cached",calls:0n,clocks:0n,skipped:t,cuts:0}};
          const r=plan.orbit(base,extra);
          r.work.route="prefix";r.work.skipped+=row.saved.t;
          row.saved=checkpoint(s,r,t);
          return r;
        }
      }
    }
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
    const target=Math.ceil((448+cost*12)/Math.sqrt(Math.min(left,8)));
    if(w==null&&row.anchor?.eligible(s,t)){
      const {lead,period}=row.anchorInfo;
      const replay=lead+(t-lead)%period;
      if(Number(replay)*row.rate>target){
        const r=attempt(available);
        if(r)return r;
      }
      return row.anchor.advance(s,t);
    }
    if(wide)return attempt(32768)??previous(s,t,w);
    if(last)return plan.orbit(s,t,w);
    const p=row.proposal&&compatible(row.proposal.keys,s)?row.proposal:null;
    const residual=p&&t>=p.lead?Number(p.lead+(t-p.lead)%p.period)*row.rate:row.recent;
    const projected=Math.min(residual,row.recent);
    separation??=dispersion(nodes,wires,cost);
    const phases=effort*Math.min(left,8)>256*cost*separation;
    if(w==null&&(phases||projected>target||row.recent>target*4||effort>2000000)){
      const r=attempt(available);
      if(r)return r;
    }
    if(w==null&&p&&t>=p.lead+p.period&&row.recent>256&&row.recent-residual>target/12){
      row.proposal=null;
      const start=now();
      row.anchor=p.build();row.anchorInfo=row.anchor.info();
      stats.anchors++;stats.anchorNs+=Number(now()-start);
      if(row.anchor.eligible(s,t))return row.anchor.advance(s,t);
    }
    const a=now();
    try{
      const probe=w==null?probeAnchor(plan,s,t):null;
      const result=probe?probe.answer:plan.orbit(s,t,w);
      if(w==null){
        const {cuts,period,lead,skipped}=result.work;
        row.rate=cuts/Number(t-skipped);
        row.recent=cuts;
        row.proposal=probe&&period&&cuts>256?{lead,period,build:probe.build,keys:probe.keys}:null;
        if(reuse&&cuts>32)row.saved=checkpoint(s,result,t);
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
