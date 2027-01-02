"use strict";
const {shape,num}=require("../../mosaic/web/schema.js");
const {time}=require("../../mosaic/web/state.js");
const {returnLaw}=require("../../strata/web/return.js");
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
function minimumPeriod(nodes,wires){
  const reset=new Set(),divisors=nodes.map(()=>[]);
  for(const w of wires){
    if(w.action.op==="goto")reset.add(w.to);
    if(w.every>1)divisors[w.from].push(BigInt(w.every));
  }
  function gcd(x,y){
    while(y)[x,y]=[y,x%y];
    return x;
  }
  return function(s){
    let period=1n;
    function impose(n){period=period/gcd(period,n)*n}
    for(let i=0;i<nodes.length&&period<=limit;i++){
      const rows=nodes[i].rows;
      let ticks=1n,pulses=1n;
      if(reset.has(i)){
        if(!rows.every(r=>r.emit&&r.delay===1))continue;
      }else{
        let q=s.parts[i].q;
        const seen=new Uint8Array(rows.length);
        while(!seen[q]){
          seen[q]=1;
          q=rows[q].next;
        }
        const start=q;
        ticks=0n;pulses=0n;
        do{
          const r=rows[q];
          ticks+=BigInt(r.delay);
          if(r.emit)pulses++;
          q=r.next;
        }while(q!==start);
      }
      impose(ticks);
      for(const d of divisors[i]){
        if(period>limit)break;
        impose(ticks*(d/gcd(d,pulses)));
      }
    }
    return period;
  };
}
const limits={steps:32768,space:4000000,work:48000000,tape:262144,lifts:131072};
const prices={steps:128,space:4,work:1/16,tape:64,lifts:8};
const full=Math.max(...Object.keys(limits).map(k=>prices[k]*limits[k]));
function grant(credit){
  const cap={};
  for(const k in limits)cap[k]=Math.min(limits[k],Math.max(1,Math.floor(credit/prices[k])));
  return cap;
}
function bill(record){
  let total=0;
  for(const k in prices)total+=prices[k]*Math.min(record[k],limits[k]);
  return Math.ceil(total);
}
function session(plan,feedback,cyclic,opts={}){
  shape(opts,["uses","profiles","attempts","reuse","meter"]);
  const uses=num(opts.uses??1,1,1000000),capacity=num(opts.profiles??4,1,64);
  const attempts=num(opts.attempts??256,1,4096);
  const reuse=opts.reuse??true;
  if(typeof reuse!=="boolean")throw RangeError("reuse flag");
  const meter=opts.meter??false;
  if(typeof meter!=="boolean")throw RangeError("meter flag");
  let lower=0n,upper=0n,paid=0n,measured=0;
  function observe(s,{state,work}){
    let total=0n,peak=0n;
    for(let i=0;i<s.parts.length;i++){
      const delta=state.parts[i].rounds-s.parts[i].rounds;
      total+=delta;
      if(delta>peak)peak=delta;
    }
    const dt=state.t-s.t,used=BigInt(work.cuts);
    lower+=peak>used?peak-used:0n;
    upper+=(total<dt?total:dt)-used;
    paid+=used;
    measured++;
  }
  const {nodes,wires}=plan.program;
  const machines=nodes.every(n=>n.kind==="machine");
  const density=machines?nodes.reduce((a,n)=>a+1/Math.min(...n.rows.map(r=>r.delay)),0):0;
  const size=nodes.length+wires.length;
  const cost=machines?nodes.reduce((a,n)=>a+(1+n.width)**2,wires.length):0;
  const linear=machines&&affine(wires.map(w=>w.action));
  const profiles=new Map();
  const short=Math.min(1000000,Math.max(192*size,48*cost));
  const startup=256*size+24*cost;
  const variable=machines?wires.reduce((s,w)=>{
    if(w.action.op==="goto")return s;
    return s+2*Math.min(w.every,2048)*(1+nodes[w.to].width)**3;
  },0):0;
  const query=64*nodes.length+3*cost;
  let prior,separation,minimum,estimate=startup+variable;
  const stats={requests:0,elapsedNs:0,buildNs:0,trials:0,declined:0,anchors:0,anchorNs:0,
    noSkip:0,capped:0,interrupted:0,raised:0,deferred:0,priced:0,sampledCuts:0,units:0,anchorChecks:0,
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
    const row=profiles.get(key)??{attempt:0,spent:0,rate:density,volume:0,direct:0,probes:0,last:0n,growth:0};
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
    if(!wide&&effort<short)return plan.orbit(s,t,w);
    if(!wide&&w!=null){
      const a=now();
      try{return plan.orbit(s,t,w)}
      catch(e){
        if(!(e instanceof RangeError&&e.message==="native event budget exhausted"))throw e;
        stats.failures++;stats.failedNs+=Number(now()-a);
      }
    }
    const forecast=uses-stats.requests;
    if(!wide&&!profiles.size&&forecast===1&&uses>1&&effort<2000000)return plan.orbit(s,t,w);
    plan.native(s,0n,w);
    const row=profile(s);
    if(w==null&&row.saved&&row.saved.t<=t){
      const extra=t-row.saved.t;
      if(!extra||extra<=limit&&extra*2n<=t&&Number(extra)*density<=Math.min(2000000,Math.max(row.direct,128))){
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
    function attempt(credit){
      credit=Math.min(full,Math.floor(credit));
      if(row.attempt===full||credit<full&&credit<Math.max(estimate,row.attempt*2))return;
      const a=now(),cap=grant(credit);
      if(row.attempt)stats.raised++;
      row.attempt=credit;
      stats.trials++;
      if(credit<full)stats.capped++;
      const g=feedback(s,cap);
      const record=g.cost();
      const units=bill(record);
      stats.units+=units;row.spent+=units;
      const ok=g.matches(s);
      stats.buildNs+=Number(now()-a);
      if(!ok){
        stats.declined++;
        if(credit<full)stats.interrupted++;
        return;
      }
      estimate=Math.ceil((estimate+Math.max(startup,units))/2);
      row.law=g;row.anchor=null;row.proposal=null;
      return g.advance(s,t,w);
    }
    const p=w==null&&row.proposal&&compatible(row.proposal.keys,s)?row.proposal:null;
    const eligible=p&&t>=p.lead+p.period;
    function anchored(){
      const r=row.anchor.advance(s,t);
      r.work.route="anchor";
      return r;
    }
    if(eligible&&row.anchor?.eligible(s,t))return anchored();
    if(wide||w!=null)return attempt(full)??previous(s,t,w);
    row.growth=row.last&&t>row.last?Math.min(4,row.growth+1):0;
    row.last=t;
    const horizon=Math.min(8,Math.max(forecast,row.growth+1,Math.min(row.probes,4)));
    const offered=Math.min(5000000,Number(t)*row.rate);
    if(row.floor===undefined){
      minimum??=minimumPeriod(nodes,wires);
      row.floor=minimum(s);
    }
    const noSkip=2n*row.floor>t;
    if(noSkip)stats.noSkip++;
    const rent=row.probes&&!noSkip?Math.min(offered,row.direct):offered;
    const residue=eligible?Number(p.lead+(t-p.lead)%p.period)*row.rate:Infinity;
    const verify=eligible?Number(p.lead+p.period)*row.rate+256:Infinity;
    const future=Math.min(horizon*rent,verify+horizon*residue);
    const credit=future-horizon*query-row.spent;
    stats.priced++;
    separation??=dispersion(nodes,wires,cost);
    const distributed=effort*horizon>256*cost*separation;
    if(row.probes||distributed&&forecast>2||noSkip&&credit>4*estimate||effort>2000000){
      const before=stats.trials;
      const r=attempt(credit);
      if(r)return r;
      if(stats.trials===before)stats.deferred++;
    }
    if(eligible&&verify+horizon*(residue+96)<horizon*rent){
      const a=now();
      row.anchor=returnLaw(plan,plan.program,s,p.lead,p.period);
      if(!row.anchor)throw RangeError("missing measured return");
      stats.anchorChecks+=p.checks;
      stats.anchors++;stats.anchorNs+=Number(now()-a);
      return anchored();
    }
    const a=now();
    try{
      const result=noSkip?plan.native(s,t,w):plan.orbit(s,t,w);
      const {cuts,checks,period,lead,skipped}=result.work;
      stats.sampledCuts+=cuts;
      row.rate=cuts/Number(t-skipped);
      row.direct=row.probes?(cuts+row.direct)/2:cuts;
      row.probes++;row.volume+=cuts;
      if(!eligible){
        row.anchor=null;
        row.proposal=period?{lead,period,checks,keys:s.parts.map(p=>p.x.slice())}:null;
      }
      if(reuse)row.saved=checkpoint(s,result,t);
      return result;
    }catch(e){
      if(!(e instanceof RangeError&&e.message==="native event budget exhausted"))throw e;
      stats.failures++;stats.failedNs+=Number(now()-a);
      return attempt(full)??previous(s,t,w);
    }
  }
  function advance(s,t,w){
    const a=now(),result=choose(s,t,w);
    const k=result.work.route;
    if(meter&&machines&&(k==="feedback"||k==="anchor"||k==="cached"||k==="prefix"))observe(s,result);
    stats.elapsedNs+=Number(now()-a);stats.requests++;stats.routes[k]++;
    return result;
  }
  function info(){
    const history=Array.from(profiles.values(),({attempt,spent,rate,volume,direct,probes,growth,floor})=>
      ({attempt,spent,rate,volume,direct,probes,growth,floor:floor?.toString()}));
    const avoided=meter?{measured,lower:String(lower),upper:String(upper),paid:String(paid)}:null;
    return structuredClone({...stats,profiles:profiles.size,cyclic,estimate,history,avoided});
  }
  return Object.freeze({advance,info});
}
module.exports={session};
