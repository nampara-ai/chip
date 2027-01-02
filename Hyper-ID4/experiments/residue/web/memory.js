"use strict";
const {ensure}=require("../../mosaic/web/schema.js");
const {charge}=require("../../helix/web/clock.js");
const {execute}=require("../../helix/web/fiber.js");
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const ceil=(x,y)=>(x+y-1n)/y;
function binary(M){
  return M.map(r=>r.slice(0,M.length).reduce((a,x,i)=>a|((x&1)<<i),0));
}
function image(row,x){
  let y=0;
  for(let k=0;k<row.length;k++){
    let a=x&row[k];
    a^=a>>8;
    a^=a>>4;
    y|=((0x6996>>(a&15))&1)<<k;
  }
  return y;
}
function step(space,M,optional,forced){
  const pivots=[],out=[];
  function insert(x){
    while(x){
      const j=31-Math.clz32(x);
      if(!pivots[j]){
        pivots[j]=x;
        out.push(x);
        return;
      }
      x^=pivots[j];
    }
  }
  let seen=0;
  for(const v of space){
    const x=image(M,v)&~forced;
    seen|=x;
    insert(x);
  }
  for(let m=seen&optional;m;m&=m-1)insert(m&-m);
  return out;
}
function descend(width,maps,resets,required,budget){
  let space=list(width,j=>1<<j);
  const ranks=[width],R=maps.length;
  for(let cycle=0;cycle<width;cycle++){
    const before=space.length;
    for(let j=0;j<R;j++){
      charge(budget,"work",width*(3*space.length+width));
      space=step(space,maps[j],resets,required[j]);
      if(!space.length){
        ranks.push(0);
        const depth=cycle*R+j+1;
        return {depth,ranks,retain:depth+3*(cycle+1)*R+Number(required[j]!==0)};
      }
    }
    ensure(space.length<=before,"expanding lap");
    if(space.length===before)return;
    ranks.push(space.length);
  }
}
function hint({nodes,wires}){
  const inputs=nodes.map(()=>0);
  for(const w of wires)if(w.action.op!=="goto")inputs[w.to]++;
  let fuel=4096;
  for(const [i,{rows,width}] of nodes.entries()){
    if(inputs[i]<2||!width||rows.length*width**2>fuel)continue;
    const ops=rows.map(r=>binary(r.matrix));
    fuel-=ops.length*width**2;
    let x=(1<<width)-1,y=1;
    for(let j=0;j<width&&fuel>=0;j++){
      for(const m of ops){
        x=image(m,x);y=image(m,y);
      }
      if(!(x|y))return true;
      fuel-=2*width*ops.length;
    }
  }
  return false;
}
function infer(i,{sources,incoming},{wires},s,total,budget){
  const home=sources[i],w=s.parts[i].x.length,lap=Number(home.rounds);
  if(!lap||!w)return;
  const pre=home.ops.length-lap;
  const inputs=incoming[i],required=Array(lap).fill(0);
  let resets=0;
  const nth=j=>home.completion(BigInt(pre+j+1))[0];
  for(const j of inputs){
    const wire=wires[j],a=wire.action;
    if(a.op!=="set")continue;
    const bit=1<<a.digit,d=BigInt(wire.every),src=sources[wire.from];
    resets|=bit;
    if(src.head>home.head||home.period%src.period||(home.period/src.period*src.pulses)%d)continue;
    charge(budget,"work",lap*8);
    const h=s.parts[wire.from].pulses+BigInt(wire.phase);
    const count=t=>(src.at(t-1n).pulses+h)/d;
    let lo=count(nth(0));
    for(let k=0;k<lap;k++){
      const end=count(nth(k+1));
      if(end>lo)required[k]|=bit;
      lo=end;
    }
  }
  charge(budget,"space",lap*(w+1)+w*w);
  charge(budget,"work",lap*w*w);
  const maps=home.ops.slice(pre).map(r=>binary(r.matrix));
  const chain=descend(w,maps,resets,required,budget);
  if(!chain)return;
  return bounded(home,sources,wires,inputs,budget,chain,{type:"Memory",required,resets},total);
}
function bounded(home,sources,wires,inputs,budget,chain,data,total){
  const lap=Number(home.rounds),pre=home.ops.length-lap;
  const bound=pre+chain.retain+lap;
  const duration=home.head+BigInt(Math.ceil((chain.retain+lap)/lap)+1)*home.period;
  let due=0n;
  for(const j of inputs){
    const wire=wires[j],src=sources[wire.from];
    const pulses=src.at(src.head).pulses+ceil(duration,src.period)*src.pulses;
    due+=ceil(pulses,BigInt(wire.every));
  }
  if(due+BigInt(bound)>BigInt(budget.tape))return;
  return {...data,...chain,pre,lap,rows:bound,deliveries:Number(due),duration,
    head:total.head,period:total.span};
}
function memory(i,{sources,incoming},{wires},s,c,budget,prefix){
  const home=sources[i],w=s.parts[i].x.length;
  const capacity=c.rows+c.deliveries;
  charge(budget,"tape",capacity);
  charge(budget,"work",c.rows*w*(w+1)+c.deliveries*(1+Math.ceil(Math.log2(capacity+1))));
  const edges=incoming[i].map(j=>{
    const wire=wires[j];
    return {j,src:sources[wire.from],h:s.parts[wire.from].pulses+BigInt(wire.phase),d:BigInt(wire.every)};
  });
  function advance(x,t){
    const n=home.at(t).rounds,extra=n-BigInt(c.pre+c.retain);
    const pos=extra<0n?0n:BigInt(c.pre)+extra/BigInt(c.lap)*BigInt(c.lap);
    const start=pos?home.completion(pos)[0]:0n;
    ensure(t-start<=c.duration&&n-pos<=BigInt(c.rows),"memory interval");
    const ev=[];
    for(const {j,src,h,d} of edges){
      const end=src.at(t).pulses,past=src.at(start).pulses;
      for(let k=past+d-(past+h)%d;k<=end;k+=d)ev.push({j,t:src.arrival(k)});
    }
    ensure(ev.length<=c.deliveries,"memory deliveries");
    ev.sort((a,b)=>a.t<b.t?-1:a.t>b.t?1:a.j-b.j);
    const ops=[];
    let k=0;
    for(let r=pos+1n;r<=n;r++){
      const [time,index]=home.completion(r);
      while(k<ev.length&&ev[k].t<time)ops.push(wires[ev[k++].j].action);
      ops.push(home.ops[index]);
    }
    while(k<ev.length)ops.push(wires[ev[k++].j].action);
    const seed=pos?(prefix?prefix(x,start):Array(w).fill(0)):x;
    return execute(ops,seed);
  }
  const {head,period,depth}=c;
  return {proof:c,advance,guard:false,settle:head+c.duration,
    info:{type:c.type,head,period,depth,ops:capacity,compressed:true,rows:c.rows,deliveries:c.deliveries}};
}
module.exports={binary,image,step,descend,hint,infer,memory,bounded};
