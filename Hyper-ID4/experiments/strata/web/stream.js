"use strict";
const {ensure}=require("../../mosaic/web/schema.js");
const {machine}=require("../../mosaic/web/machine.js");
const {apply}=require("../../mosaic/web/state.js");
class Capacity extends Error{}
const check=x=>{if(!x)throw new Capacity("stream limit")};
const gcd=(a,b)=>b?gcd(b,a%b):a;
const lcm=(a,b)=>a/gcd(a,b)*b;
function index(a,test){
  let i=0,j=a.length;
  while(i<j){
    const m=(i+j)>>>1;
    if(test(a[m]))i=m+1;
    else j=m;
  }
  return i;
}
function timed(spec,q,age){
  const seen=new Map();
  let t=-BigInt(age);
  while(!seen.has(q)){
    seen.set(q,t);
    const r=spec.rows[q];
    q=r.next;t+=BigInt(r.delay);
  }
  const anchor=seen.get(q);
  return {lead:anchor<0n?0n:anchor,period:t-anchor};
}
function standalone(spec,start){
  const m=machine(spec),{lead,period}=timed(spec,start.q,start.age);
  const rank=t=>m.count(start,t);
  return {lead,period,rank,select:k=>m.select(start,k),value:(s,t)=>m.advance(s,t),
    proof:{type:"Autonomous",lead,period}};
}
function trace(lead,period,times){
  const n=index(times,t=>t<=lead),m=times.length-n;
  function select(k){
    if(k<=BigInt(n))return times[Number(k-1n)];
    if(!m)return null;
    const j=k-1n-BigInt(n);
    return times[n+Number(j%BigInt(m))]+period*(j/BigInt(m));
  }
  function rank(t){
    const laps=t>lead?(t-lead)/period:0n;
    return BigInt(index(times,a=>a<=t-laps*period))+laps*BigInt(m);
  }
  return {rank,select,lead,period};
}
function channel(stream,initial,edge,id){
  const d=BigInt(edge.every),h=(initial+BigInt(edge.phase))%d;
  const {lead,period}=stream,n=stream.rank(lead+period)-stream.rank(lead);
  const count=t=>(stream.rank(t)+h)/d;
  function event(k){
    const t=stream.select(k*d-h);
    ensure(t!==null&&t>0n&&count(t-1n)===k-1n&&count(t)===k,"ordinal mismatch");
    return t;
  }
  return {lead,period:n?period*(d/gcd(d,n)):1n,reset:edge.action.op==="goto",event,count,id};
}
function join(spec,start,channels,wires,budget){
  let lead=0n,period=1n;
  for(const c of channels){
    if(c.lead>lead)lead=c.lead;
    period=lcm(period,c.period);
    check(period.toString(2).length<=4096);
  }
  let reset=null,last=0n,q=start.q;
  for(const c of channels)if(c.reset){
    const k=c.count(lead);
    if(c.count(lead+c.period)>k){
      const t=c.event(k+1n);
      if(reset===null||t<reset)reset=t;
    }
    if(k){
      const t=c.event(k);
      if(t>=last){last=t;q=wires[c.id].action.value}
    }
  }
  if(reset!==null)lead=reset;
  else{
    const local=timed(spec,q,last?0:start.age);
    if(last+local.lead>lead)lead=last+local.lead;
    period=lcm(period,local.period);
  }
  const end=lead+period;
  check(end.toString(2).length<=4096);
  const changes=new Map();
  const add=t=>{if(!changes.has(t))changes.set(t,[]);return changes.get(t)};
  add(lead);add(end);
  for(const c of channels){
    const n=c.count(end);
    check(n<=BigInt(budget.signals));
    budget.signals-=Number(n);
    for(let i=1n;i<=n;i++)add(c.event(i)).push(c.id);
  }
  const keys=[...changes.keys()].filter(t=>t>0n).sort((a,b)=>a<b?-1:1);
  check((budget.cells-=keys.length*(spec.width+1)**2)>=0);
  return {lead,period,entries:keys.map(t=>({t,ids:changes.get(t)}))};
}
const multiply=(matrix,x)=>matrix.map(row=>row.reduce((v,a,j)=>v+a*(j===x.length?1:x[j]),0)&15);
const identity=n=>Array.from({length:n},(_,i)=>Array.from({length:n+1},(_,j)=>Number(i===j)));
const base=(q,age,x)=>({q,age,x,rounds:0n,pulses:0n});
function block(m,width,seed,origin,steps,wires){
  const init=base(seed.q,seed.age,Array(width).fill(0));
  let probes=[init,...identity(width).map(v=>({...init,x:v.slice(0,width)}))];
  const frames=[{t:0n,q:init.q,age:init.age,rounds:0n,pulses:0n,matrix:identity(width)}];
  for(const step of steps){
    const t=step.t-origin,dt=t-frames.at(-1).t;
    probes=probes.map(s=>{
      const z=m.advance(s,dt);
      for(const id of step.ids)apply(z,wires[id].action);
      return z;
    });
    const {x,q,age,rounds,pulses}=probes[0];
    const matrix=x.map((v,i)=>[...x.map((_,j)=>(probes[j+1].x[i]-v)&15),v]);
    frames.push({t,q,age,rounds,pulses,matrix});
  }
  const final=frames.at(-1);
  function floor(t){return frames[index(frames,r=>r.t<=t)-1]}
  function rank(t){
    const f=floor(t);
    return f.pulses+m.count(base(f.q,f.age,init.x),t-f.t);
  }
  function select(k){
    if(k>final.pulses)return null;
    const f=frames[index(frames,r=>r.pulses<k)-1];
    return f.t+m.select(base(f.q,f.age,init.x),k-f.pulses);
  }
  function at(x,t){
    const f=floor(t);
    const s={q:f.q,age:f.age,x:multiply(f.matrix,x),rounds:f.rounds,pulses:f.pulses};
    return f.t===t?s:m.advance(s,t-f.t);
  }
  return {frames,rank,select,at,final};
}
function driven(spec,start,channels,wires,budget){
  const {lead,period,entries}=join(spec,start,channels,wires,budget);
  const m=machine(spec);
  const prefix=block(m,spec.width,start,0n,entries.filter(e=>e.t<=lead),wires);
  const lap=block(m,spec.width,prefix.final,lead,entries.filter(e=>e.t>lead),wires);
  const u=prefix.final,v=lap.final;
  ensure(u.q===v.q&&u.age===v.age,"clock closure");
  const power=machine({kind:"machine",width:spec.width,rows:[{next:0,delay:1,emit:false,matrix:v.matrix}]});
  function rank(t){
    if(t<=lead)return prefix.rank(t);
    return u.pulses+(t-lead)/period*v.pulses+lap.rank((t-lead)%period);
  }
  function select(k){
    if(k<=u.pulses)return prefix.select(k);
    if(!v.pulses)return null;
    const j=k-u.pulses-1n;
    return lead+period*(j/v.pulses)+lap.select(1n+j%v.pulses);
  }
  function value(s,t){
    let z;
    if(t<=lead)z=prefix.at(s.x,t);
    else{
      const n=(t-lead)/period;
      const x=multiply(u.matrix,s.x);
      z=lap.at(n?power.advance(base(0,0,x),n).x:x,(t-lead)%period);
      z.pulses+=u.pulses+n*v.pulses;
      z.rounds+=u.rounds+n*v.rounds;
    }
    z.pulses+=s.pulses;z.rounds+=s.rounds;
    return z;
  }
  const proof={type:"Driven",lead,period,entries,prefix:prefix.frames,lap:lap.frames};
  verify(spec,start,channels,wires,proof);
  return {lead,period,rank,select,value,proof};
}
function verify(spec,start,channels,wires,proof){
  const {lead,period,entries,prefix,lap}=proof;
  const end=lead+period,m=machine(spec),w=spec.width;
  const prior=new Map();
  for(const c of channels){
    ensure(lead>=c.lead&&period%c.period===0n,"incommensurate");
    prior.set(c.id,0n);
  }
  const witness=new Map(channels.map(c=>[c.id,c]));
  for(const row of entries){
    let last=-1;
    for(const id of row.ids){
      const c=witness.get(id),k=prior.get(id)+1n;
      ensure(id>last&&c.count(row.t)===k&&c.count(row.t-1n)===k-1n,"wire order");
      prior.set(id,k);last=id;
    }
  }
  for(const c of channels)ensure(c.count(end)===prior.get(c.id),"missing event");
  const a=prefix.at(-1),b=lap.at(-1);
  ensure(a.q===b.q&&a.age===b.age&&a.t===lead&&b.t===period);
  let pos=0;
  for(const [frames,offset,seed] of [[prefix,0n,start],[lap,lead,a]]){
    const origins=Array.from({length:w+1},(_,k)=>Array.from({length:w},(_,j)=>(3+5*j+Number(j===k))%16));
    let inputs=origins.map(x=>base(seed.q,seed.age,x));
    let t=0n;
    for(const [idx,f] of frames.entries()){
      if(idx){
        const step=entries[pos++];
        ensure(step.t===offset+f.t&&f.t>t);
        inputs=inputs.map(old=>{
          const z=m.advance(old,f.t-t);
          for(const id of step.ids){
            const {op,digit,value}=wires[id].action;
            if(op==="goto"){z.q=value;z.age=0}
            else if(op==="set")z.x[digit]=value;
            else if(op==="add")z.x[digit]=(z.x[digit]+value)%16;
            else{
              for(let x=0;x<16;x++)ensure((x^value)===(value+x*((1^value)-value+16))%16);
              z.x[digit]^=value;
            }
          }
          return z;
        });
      }
      t=f.t;
      for(const [k,z] of inputs.entries()){
        ensure(z.q===f.q&&z.age===f.age&&z.rounds===f.rounds&&z.pulses===f.pulses);
        for(let j=0;j<w;j++){
          let sum=f.matrix[j][w];
          for(let i=0;i<w;i++)sum+=f.matrix[j][i]*origins[k][i];
          ensure(sum%16===z.x[j],"invalid affine frame");
        }
      }
    }
  }
  ensure(pos===entries.length);
}
module.exports={standalone,channel,driven,trace,Capacity};
