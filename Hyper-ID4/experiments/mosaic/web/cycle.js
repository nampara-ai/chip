"use strict";
const {isDeepStrictEqual:equal}=require("node:util");
const {machine}=require("./machine.js");
const {ensure,freeze,num,shape}=require("./schema.js");
const {time}=require("./state.js");
function stamp(program,s){
  return program.nodes.map((n,i)=>{
    const x=s.parts[i];
    if(n.kind==="cell")return [x.q,x.turn,x.enabled,x.packing,
      ...[n.config,...n.config.lanes].map(c=>s.t%BigInt(c.period))];
    return [x.q,x.age,...program.wires.filter(w=>w.from===i&&w.every!==1).map(w=>x.pulses%BigInt(w.every))];
  });
}
function allowed(program){
  for(const w of program.wires)if(w.action.op==="xor"){
    const b=w.action.value,m=(1^b)-b;
    for(let x=0;x<16;x++)if(((m*x+b)&15)!==(x^b))return false;
  }
  return true;
}
function periodOf(program){
  const gcd=(x,y)=>y?gcd(y,x%y):x;
  let p=1n;
  for(const node of program.nodes)if(node.kind==="cell")for(const c of [node.config,...node.config.lanes]){
    const t=BigInt(c.period);
    p=p/gcd(p,t)*t;
    if(p>100000n)return p;
  }
  return p;
}
const key=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v):v);
function difference(x,y){
  return y.map((v,j)=>v-x[j]);
}
function synthesize(program,input,lead,span,run){
  const seed=structuredClone(input);
  seed.t=input.t;
  seed.calls=0n;seed.clocks=0n;seed.counts.fill(0n);
  for(const x of seed.parts)if(x.x){
    x.x.fill(0);
  }else{
    x.bus=0;x.idle=0n;x.shipped.fill(0n);x.blocked.fill(0n);
  }
  const first=run(seed,lead).state;
  function image(column){
    const x=structuredClone(first);
    for(const p of x.parts)if(p.x)p.x=p.x.map((_,j)=>Number(j===column));
    return run(x,span).state;
  }
  const y=image(-1),guard=stamp(program,first);
  ensure(equal(guard,stamp(program,y)),"control period mismatch");
  const width=Math.max(0,...program.nodes.map(x=>x.width??0));
  const columns=Array.from({length:width},(_,k)=>image(k));
  const effects=y.parts.map((v,i)=>{
    const u=first.parts[i];
    if(!v.x)return {type:"Translation",bus:(v.bus-u.bus)&15,idle:v.idle-u.idle,
      shipped:difference(u.shipped,v.shipped),blocked:difference(u.blocked,v.blocked)};
    return {type:"AffinePower",rounds:v.rounds-u.rounds,pulses:v.pulses-u.pulses,
      matrix:v.x.map((b,j)=>[...v.x.map((_,k)=>(columns[k].parts[i].x[j]-b)&15),b])};
  });
  return {type:"ControlCycle",program,lead,span,entry:stamp(program,input),guard,effects,
    counts:difference(first.counts,y.counts),calls:y.calls-first.calls,clocks:y.clocks-first.clocks};
}
function cycle(program,contract,advance,direct){
  const width=Math.max(0,...program.nodes.map(x=>x.width??0));
  const maxTicks=BigInt(Math.floor(100000/(program.nodes.length*(1+width))));
  function discover(s,opts={}){
    shape(opts,["stride","attempts"]);
    const {stride=periodOf(program),attempts=256}=opts;
    num(attempts,1,4096);ensure(time(stride)>0n);
    const input=contract.copy(s);
    if(!allowed(program))return null;
    const points=new Map();
    let current=structuredClone(input);
    for(const p of current.parts)if(!p.x){
      p.shipped.fill(0n);p.blocked.fill(0n);p.idle=0n;
    }
    for(let i=0;i<=attempts;i++){
      const k=key(stamp(program,current));
      if(points.has(k)){
        const lead=points.get(k);
        return structuredClone(synthesize(program,input,lead,current.t-input.t-lead,advance));
      }
      points.set(k,current.t-input.t);
      if(i===attempts||current.t-input.t+stride>maxTicks||current.t+stride>=(1n<<4096n))return null;
      current=advance(current,stride).state;
    }
    return null;
  }
  function certify(s,claim){
    const x=contract.copy(s),c=structuredClone(claim);
    ensure(c&&time(c.span)>0n&&time(c.lead)+c.span<=maxTicks,"cycle limits");
    const checked=require("./witness.js").validate(program,x,c,direct);
    const powers=checked.effects.map(e=>e.matrix?machine({kind:"machine",width:e.matrix.length,
      rows:[{next:0,delay:1,emit:false,matrix:e.matrix}]}):null);
    function run(s,dt,watch){
      const {state:input,end}=contract.begin(s,dt,watch);
      if(!equal(stamp(program,input),c.entry)||dt<c.lead+2n*c.span)return advance(input,dt,watch);
      const prefix=advance(input,c.lead,watch);
      if(prefix.hit)return prefix;
      let tested;
      if(watch){
        tested=advance(prefix.state,c.span,watch);
        if(tested.hit){tested.work.prelude=prefix.work;return tested}
      }
      const z=prefix.state;
      ensure(equal(stamp(program,z),c.guard),"invalid cycle entry");
      const copies=(end-z.t)/c.span;
      z.t+=copies*c.span;
      z.calls+=c.calls*copies;z.clocks+=c.clocks*copies;
      z.counts=z.counts.map((a,i)=>a+c.counts[i]*copies);
      for(const [i,e] of c.effects.entries()){
        const part=z.parts[i],p=powers[i];
        if(p){
          part.x=p.advance({...p.initial(),x:part.x},copies).x;
          part.pulses+=e.pulses*copies;part.rounds+=e.rounds*copies;
        }else{
          part.bus=(part.bus+Number(copies%16n)*e.bus)&15;
          part.idle=time(part.idle+copies*e.idle);
          for(const k of ["shipped","blocked"])part[k]=part[k].map((a,j)=>time(a+copies*e[k][j]));
        }
      }
      const tail=advance(z,end-z.t,watch);
      tail.work.copies=copies;
      tail.work.represented=copies*c.span;
      tail.work.prelude=prefix.work;
      if(tested)tail.work.watchProbe=tested.work;
      return tail;
    }
    return Object.freeze({type:"ControlCycle",claim:freeze(c),advance:run});
  }
  return {discover,certify};
}
module.exports={cycle,stamp};
