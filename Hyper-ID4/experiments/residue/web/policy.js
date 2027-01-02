"use strict";
const {shape,num}=require("../../mosaic/web/schema.js");
const {time}=require("../../mosaic/web/state.js");
const {returnLaw}=require("../../strata/web/return.js");
const {affine}=require("../../helix/web/fiber.js");
const {descriptor}=require("../../axis/web/coordinates.js");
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
function demand(nodes,wires,startup){
  const counts=nodes.map(()=>0);
  for(const w of wires)if(w.action.op!=="goto")counts[w.to]++;
  let price=0;
  for(let i=0;i<nodes.length;i++){
    if(counts[i]<2)continue;
    const n=nodes[i].width+1;
    price+=counts[i]*n**3*(n+8);
  }
  return price?startup+price:0;
}
function pressure(nodes,wires){
  const inputs=nodes.map(()=>new Map());
  for(const w of wires){
    if(w.action.op==="goto")continue;
    const {digit,multiple,period}=descriptor(w.action);
    if(multiple!==1||period<=1)continue;
    const sources=inputs[w.to];
    if(!sources.has(w.from))sources.set(w.from,[]);
    sources.get(w.from).push({digit,every:w.every});
  }
  function gcd(x,y){
    while(y)[x,y]=[y,x%y];
    return x;
  }
  let total=0;
  for(const [i,sources] of inputs.entries())for(const ports of sources.values()){
    if(ports.length<2)continue;
    const {rows,width}=nodes[i];
    const digits=[...new Set(ports.map(p=>p.digit))];
    if(digits.length<2)continue;
    const reach=digits.map(a=>digits.reduce((v,b,k)=>
      (a===b||rows.every(r=>r.matrix[b][a]&1))?v|(1<<k):v,0));
    for(let k=0;k<reach.length;k++)for(let j=0;j<reach.length;j++){
      if(reach[j]>>k&1)reach[j]|=reach[k];
    }
    const done=new Set();
    for(let k=0;k<reach.length;k++){
      if(done.has(digits[k]))continue;
      const group=new Set(digits.filter((_,j)=>(reach[k]>>j&1)&&(reach[j]>>k&1)));
      if(group.size<2)continue;
      for(const d of group)done.add(d);
      let period=1;
      for(const {digit,every} of ports)if(group.has(digit)){
        period=Math.min(2048,period/gcd(period,every)*every);
      }
      total+=2*period*(width+1)**3;
    }
  }
  return total;
}
function quote(groups,startup,query){
  let setup=startup,application=query;
  for(const g of groups){
    if(g.memory){
      const n=g.width+1;
      const {rows,deliveries}=g.memory;
      setup+=n*n*(2+g.ports);
      application+=n*n*Number(rows)+2*n*Number(deliveries);
      continue;
    }
    for(const item of g.terms){
      const n=item.width+1;
      const rows=Math.min(limits.tape+1,Number(item.entries));
      const deliveries=Math.min(limits.tape+1,Number(item.deliveries));
      const span=rows>8*(deliveries+1)?(deliveries+2)*(1+Math.ceil(Math.log2(1+rows))):rows;
      const ops=span+deliveries;
      setup+=2*n**3*ops;
      if(g.split)setup+=4*(g.width+1)**2*n;
      application+=4*n**2+Math.min(ops,limits.tape);
      if(g.coupled&&deliveries>limits.tape)setup=full;
    }
  }
  return {setup:Math.min(setup,full),application:Math.min(application,full)};
}
function session(plan,feedback,cyclic,opts={},probe){
  shape(opts,["uses","profiles","attempts","reuse","meter","probe"]);
  const uses=num(opts.uses??1,1,1000000),capacity=num(opts.profiles??4,1,64);
  const attempts=num(opts.attempts??256,1,4096);
  const reuse=opts.reuse??true;
  if(typeof reuse!=="boolean")throw RangeError("reuse flag");
  const meter=opts.meter??false;
  if(typeof meter!=="boolean")throw RangeError("meter flag");
  const enabled=opts.probe??true;
  if(typeof enabled!=="boolean")throw RangeError("probe flag");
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
  const potential=probe&&machines?demand(nodes,wires,startup):0;
  const threshold=enabled?potential:0;
  let memory,period,priorQuote,recent;
  function smallMemory(){
    return memory??=(threshold>4*startup&&Boolean(plan.memoryHint?.()));
  }
  function clockFloor(){
    if(period===undefined){
      const single=nodes.every(n=>n.rows.length===1);
      period=single?minimumPeriod(nodes,wires)({parts:nodes.map(()=>({q:0}))}):1n;
    }
    return period;
  }
  const controls=new Map();
  const traffic=[];
  let started=false;
  function survival(horizon){
    const p=traffic.length?traffic.reduce((s,v)=>s+v,0)/traffic.length:1;
    let h=1;
    for(let i=1;i<horizon;i++)h=1+p*h;
    return h;
  }
  let prior,separation,minimum,surcharge,estimate=startup+variable;
  const stats={requests:0,elapsedNs:0,buildNs:0,trials:0,declined:0,anchors:0,anchorNs:0,
    cold:0,shared:0,repriced:0,noSkip:0,capped:0,interrupted:0,raised:0,deferred:0,priced:0,sampledCuts:0,units:0,anchorChecks:0,
    probeTrials:0,probeDeclined:0,probeUnits:0,probeReuses:0,probeBuilds:0,probeDeferred:0,probeNs:0,
    failures:0,failedNs:0,routes:{native:0,orbit:0,hierarchy:0,mosaic:0,feedback:0,anchor:0,prefix:0,cached:0}};
  function previous(s,t,w){
    prior??=plan.session({uses,profiles:capacity,attempts});
    return prior.advance(s,t,w);
  }
  function profile(s){
    let key="";
    for(const p of s.parts)key+=":"+p.q+","+p.age;
    for(const w of wires)if(w.every>1)key+="/"+(s.parts[w.from].pulses%BigInt(w.every));
    const control=key;
    if(!linear)for(const p of s.parts)for(const d of p.x)key+=","+(d&3);
    if(threshold){
      if(started)traffic.push(+profiles.has(key));
      if(traffic.length>8)traffic.shift();
      started=true;
    }
    const row=profiles.get(key)??{control,attempt:0,spent:0,rate:density,volume:0,direct:0,probes:0,last:0n,growth:0};
    profiles.delete(key);
    if(profiles.size===capacity)profiles.delete(profiles.keys().next().value);
    row.key=key;
    profiles.set(key,row);
    return row;
  }
  function inspect(s,row,available,force){
    const key=row.control;
    const slot=controls.get(key)??{attempt:0,spent:0};
    if(slot.plan&&!slot.plan.matches(s))return;
    controls.delete(key);
    if(controls.size===capacity)controls.delete(controls.keys().next().value);
    controls.set(key,slot);
    if(slot.plan){
      stats.probeReuses++;
      return slot;
    }
    const offer=Math.min(full,Math.floor(available-slot.spent));
    if(force||slot.attempt===full)return;
    if(offer<full){
      if(offer<Math.max(Math.min(threshold,2*startup),2*slot.attempt))return;
      const price=smallMemory()?Math.min(threshold,2*startup):threshold;
      if(offer<price)return;
      surcharge??=memory?0:pressure(nodes,wires);
      if(offer<price+surcharge)return;
      if(priorQuote&&offer<price+priorQuote&&traffic.at(-1)===0){
        stats.repriced++;
        return;
      }
    }
    const a=now();
    stats.probeTrials++;
    slot.attempt=offer;
    const view=probe(s,grant(offer));
    const record=view.cost(),units=bill(record);
    slot.spent+=units;
    stats.probeUnits+=units;
    if(record.accepted){
      const {groups}=view.info();
      slot.plan=view;
      slot.model=quote(groups,startup,query);
      if(slot.model.setup===full)priorQuote=undefined;
      else priorQuote=slot.model.setup+units;
    }else stats.probeDeclined++;
    stats.probeNs+=Number(now()-a);
    return slot.plan?slot:undefined;
  }
  function choose(s,t,w){
    time(time(s.t)+time(t));
    const wide=t>limit;
    if(!cyclic&&!(machines&&(wide||potential&&w==null&&Number(t)*density>=short)))return previous(s,t,w);
    const effort=Number(t)*density;
    if(!wide&&effort<128)return plan.native(s,t,w);
    const forecast=uses-stats.requests;
    if(!reuse&&w==null&&recent!==undefined){
      const resident=profiles.get(recent);
      if(resident?.law?.matches(s)){
        const row=profile(s);
        if(row!==resident)stats.shared++;
        row.law=resident.law;
        recent=row.key;
        return row.law.advance(s,t,w);
      }
      recent=undefined;
    }
    const early=threshold&&w==null&&effort<short&&effort*Math.min(8,Math.max(1,forecast))>=2*startup&&smallMemory();
    if(!wide&&effort<short&&!early){
      if(potential&&clockFloor()*2n>t)return plan.native(s,t,w);
      return plan.orbit(s,t,w);
    }
    if(!wide&&w!=null){
      const a=now();
      try{return plan.orbit(s,t,w)}
      catch(e){
        if(!(e instanceof RangeError&&e.message==="native event budget exhausted"))throw e;
        stats.failures++;stats.failedNs+=Number(now()-a);
      }
    }
    if(!wide&&w==null&&!reuse&&!profiles.size&&threshold&&effort<2000000){
      const predicted=Math.min(8,Math.max(1,forecast,Math.min(stats.cold+1,4)));
      const offer=(effort-query)*predicted;
      if(offer<Math.min(threshold,estimate)&&2n*clockFloor()>t&&
        (offer<2*startup||!smallMemory())){
        const result=plan.native(s,t);
        stats.cold++;
        stats.noSkip++;
        stats.sampledCuts+=result.work.cuts;
        return result;
      }
    }
    if(!wide&&!profiles.size&&forecast===1&&uses>1&&effort<2000000&&2n*clockFloor()<=t)return plan.orbit(s,t,w);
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
    if(row.law?.matches(s)){
      recent=row.key;
      return row.law.advance(s,t,w);
    }
    const neighbor=profiles.get(controls.get(row.control)?.shared);
    if(neighbor!==row&&neighbor?.law?.matches(s)){
      stats.shared++;
      row.law=neighbor.law;recent=row.key;
      return row.law.advance(s,t,w);
    }
    function attempt(credit,slot,price=estimate){
      credit=Math.min(full,Math.floor(credit));
      if(row.attempt===full||credit<full&&credit<Math.max(price,row.attempt*2))return;
      const a=now(),cap=grant(credit);
      if(row.attempt)stats.raised++;
      row.attempt=credit;
      stats.trials++;
      if(credit<full)stats.capped++;
      if(slot)stats.probeBuilds++;
      const g=slot?slot.plan.feedback(s,cap):feedback(s,cap);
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
      if(slot)slot.model.setup=Math.ceil((slot.model.setup+Math.max(startup,units))/2);
      else estimate=Math.ceil((estimate+Math.max(startup,units))/2);
      if(slot)slot.shared=row.key;
      row.law=g;recent=row.key;row.anchor=null;row.proposal=null;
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
    function force(){
      const slot=threshold?inspect(s,row,full,true):undefined;
      return attempt(full,slot)??previous(s,t,w);
    }
    if(wide||w!=null)return force();
    row.growth=row.last&&t>row.last?Math.min(4,row.growth+1):0;
    row.last=t;
    const horizon=Math.min(8,Math.max(forecast,row.growth+1,Math.min(row.probes,4)));
    const offered=Math.min(5000000,Number(t)*row.rate);
    if(row.floor===undefined){
      minimum??=minimumPeriod(nodes,wires);
      row.floor=period>1n?period:minimum(s);
    }
    const noSkip=2n*row.floor>t;
    if(noSkip)stats.noSkip++;
    const rent=row.probes&&!noSkip?Math.min(offered,row.direct):offered;
    const residue=eligible?Number(p.lead+(t-p.lead)%p.period)*row.rate:Infinity;
    const verify=eligible?Number(p.lead+p.period)*row.rate+256:Infinity;
    const h=threshold?survival(horizon):horizon;
    const future=Math.min(h*rent,verify+h*residue);
    const credit=future-h*query-row.spent;
    stats.priced++;
    separation??=dispersion(nodes,wires,cost);
    const distributed=effort*h>256*cost*separation;
    let inspected;
    if(threshold&&row.attempt<full&&(noSkip||row.probes||effort>2000000)){
      const value=future-row.spent;
      inspected=inspect(s,row,value-h*query,false);
      if(inspected){
        const {setup,application}=inspected.model;
        const gain=value-h*application-inspected.spent;
        const before=stats.trials;
        const result=attempt(gain,inspected,setup);
        if(result)return result;
        if(stats.trials===before){
          stats.probeDeferred++;
          stats.deferred++;
        }
      }
    }
    if(!inspected&&(row.probes||distributed&&forecast>2||noSkip&&credit>4*estimate||effort>2000000)){
      const before=stats.trials;
      const denied=controls.get(row.control);
      const retry=denied&&!denied.plan?2*denied.attempt:0;
      const r=attempt(credit,undefined,Math.max(estimate,surcharge||0,retry));
      if(r)return r;
      if(stats.trials===before)stats.deferred++;
    }
    if(eligible&&verify+h*(residue+96)<h*rent){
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
      return force();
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
    const plans=Array.from(controls.values(),({attempt,spent,model})=>({attempt,spent,model}));
    return structuredClone({...stats,profiles:profiles.size,cyclic,estimate,history,avoided,threshold,surcharge:surcharge??null,plans,traffic,memory:memory??null,priorQuote:priorQuote??null});
  }
  return Object.freeze({advance,info});
}
module.exports={session};
