"use strict";
const {records,one,range,prepare,maxClock,maxRounds}=require("../../confluence/web/stages.js");
const Scalar=require("../../continuity/web/scalar.js");
const Selector=require("./select.js");
const {verify}=require("./check.js");
const {periodic}=require("./clock.js");
const Fabric=require("./fabric.js");
const {Refusal}=Selector;
const identity=()=>Uint8Array.from({length:256},(_,i)=>+(i%17===0));
function product(a,b){
  const c=new Uint8Array(256);
  for(let i=0;i<256;i+=16)for(let j=0;j<16;j++){
    const x=a[i+j];
    if(x)for(let k=0;k<16;k++)c[i+k]+=x*b[16*j+k];
  }
  for(let i=0;i<256;i++)c[i]&=15;
  return c;
}
function apply(m,x){
  const y=Array(16);
  for(let i=0;i<16;i++){
    let a=0;
    for(let k=0;k<16;k++)a+=x[k]*m[16*i+k];
    y[i]=a&15;
  }
  return y;
}
function create(law,limit){
  const {control,rows}=law,charts=[],banks=new Map();
  const mats=rows.map(r=>{
    const m=identity();m.set(r.matrix.flat());return m;
  });
  function chart(q){
    if(charts[q])return charts[q];
    const ids=[],prefix=[0n];
    let stop=null,x=q;
    while(!ids.includes(x)){
      const r=rows[x];
      if(r.first&&!stop)stop={at:prefix.at(-1)+BigInt(r.first),before:ids.length,mask:BigInt(r.mask)};
      prefix.push(prefix.at(-1)+BigInt(r.cost));
      ids.push(x);x=r.next;
    }
    const lead=ids.indexOf(x),cycle=ids.slice(lead),anchor=Math.min(...cycle);
    if(!banks.has(anchor)){
      const k=cycle.indexOf(anchor),order=cycle.slice(k).concat(cycle.slice(0,k));
      banks.set(anchor,{clock:periodic(order.map(j=>rows[j].cost)),order,powers:[]});
    }
    const bank=banks.get(anchor);
    return charts[q]={ids,prefix,stop,lead,align:ids.indexOf(anchor),bank,phase:bank.order.indexOf(x)};
  }
  function locate(q,t,returns){
    const {lead,prefix,bank,phase,stop}=chart(q),head=BigInt(lead),base=prefix[lead];
    if(stop&&(returns?t>BigInt(stop.before):t>=stop.at)){
      return {n:BigInt(stop.before),elapsed:prefix[stop.before],end:stop.at,hit:stop.mask,probes:0};
    }
    if(returns){
      const elapsed=t<head?prefix[Number(t)]:base+bank.clock.elapsed(phase,t-head);
      return {n:t,elapsed,end:elapsed,hit:0n,probes:0};
    }
    if(t<base){
      let k=0;
      while(prefix[k+1]<=t)k++;
      return {n:BigInt(k),elapsed:prefix[k],end:t,hit:0n,probes:k};
    }
    const r=bank.clock.decode(phase,t-base);
    return {n:r.n+head,elapsed:base+bank.clock.elapsed(phase,r.n),end:t,hit:0n,probes:r.probes};
  }
  function advance(s,n,work){
    if(!n)return s;
    let q=s.ram[control],x=s.ram.filter((_,i)=>i!==control).concat(1);
    const {align,bank}=chart(q),len=BigInt(bank.order.length);
    function step(){x=apply(mats[q],x);q=rows[q].next;work.applications++}
    for(let i=0;i<align&&n;i++){step();n--}
    let laps=n/len;
    if(laps>>BigInt(limit))throw new Refusal("power storage budget");
    const powers=bank.powers;
    for(let i=0;laps;i++,laps>>=1n){
      if(i===powers.length){
        if(i)powers.push(product(powers[i-1],powers[i-1]));
        else powers.push(bank.order.reduce((a,id)=>product(mats[id],a),identity()));
        work.built++;
      }
      if(laps&1n){x=apply(powers[i],x);work.applications++}
    }
    for(let i=Number(n%len);i>0;i--)step();
    x.pop();x.splice(control,0,q);
    return {...s,ram:x};
  }
  function diagnostics(q){
    const {lead,bank,phase,stop}=chart(q),{law}=bank.clock;
    return {lead,phase,period:bank.order.length,clock:structuredClone(law),first:stop?.at??null};
  }
  function stream(q){
    const {lead,ids,stop}=chart(q);
    if(lead||stop)throw new Refusal("return stream requires an uninterrupted recurrent entry");
    return Fabric.gaps(ids.map(i=>rows[i].cost));
  }
  function retained(){
    return [...banks.values()].reduce((n,b)=>n+b.powers.length*256,0);
  }
  return {advance,locate,diagnostics,stream,retained};
}
function compile(devices,wires,claim=null,options={}){
  const [d,w]=records(devices,wires);
  const base=Selector.compile(d,w,options);
  if(claim===null)return base;
  const start=process.hrtime.bigint(),law=verify(d,w,structuredClone(claim));
  const verifiedNs=Number(process.hrtime.bigint()-start);
  const {guard,control}=law,board=prepare(d,w),direct=Scalar.create(board);
  const limit=range(options.powerBits??2048,4096);
  const model=create(law,limit);
  let queries=0,accepted=0,guardMisses=0,bridges=0,probed=0;
  const valid=s=>s.pc===guard.pc&&s.regs===guard.regs&&s.flags===guard.flags;
  function entry(states){
    const s=one(states);
    if(!valid(s))throw new Refusal("entry guard");
    return s.ram[control];
  }
  function query(states,n,round,wide){
    queries++;
    const method=(round?"measure":"run")+(wide?"Big":"");
    if(wide){
      if(typeof n!=="bigint"||n<0n)throw RangeError("nonnegative BigInt");
    }else range(n,round?maxRounds:maxClock);
    const t=BigInt(n),unit=wide?BigInt:Number;
    if(!t)return base[method](states,n);
    const s=one(states);
    let prefix=0n;
    if(!valid(s)){
      guardMisses++;
      if(round||s.pc===guard.pc||t<=256n)return base[method](states,n);
      for(;prefix<256n&&s.pc!==guard.pc;){
        prefix++;probed++;
        if(direct.tick(s,[]))return base[method](states,n);
      }
      if(!valid(s))return base[method](states,n);
      bridges++;
    }
    const q=s.ram[control],r=model.locate(q,t-prefix,round);
    const work={mode:"law",probes:r.probes,applications:0,built:0,prefix:unit(prefix),cuts:0};
    const elapsed=r.end+prefix,rem=r.end-r.elapsed;
    if(!wide&&elapsed>BigInt(Number.MAX_SAFE_INTEGER))throw new Refusal("use BigInt");
    const y=model.advance(s,r.n,work);
    if(rem<0n||rem>256n)throw Error("clock residual");
    const tail=direct(y,Number(rem),false,BigInt,0);
    if(tail.hits[0]!==r.hit||tail.elapsed!==rem)throw Error("observation discrepancy");
    work.steps=unit(prefix+rem);work.folded=unit(r.elapsed);
    work.rounds=prefix?null:unit(r.n+tail.work.rounds);
    work.partial=prefix?null:unit(tail.work.partial);
    if(work.steps+work.folded!==unit(elapsed)||(!r.hit&&(round?work.rounds:unit(elapsed))!==n))throw Error("receipt");
    accepted++;
    return {complete:true,status:r.hit?"published":"deadline",states:tail.states,elapsed:unit(elapsed),
      counts:[],hits:[r.hit],work};
  }
  return {run:(s,t)=>query(s,t,false,false),runBig:(s,t)=>query(s,t,false,true),
    measure:(s,t)=>query(s,t,true,false),measureBig:(s,t)=>query(s,t,true,true),
    info:()=>({queries,accepted,guardMisses,bridges,probed,verifiedNs,powerBytes:model.retained(),base:base.info()}),
    describe:s=>model.diagnostics(entry(s)),stream:s=>model.stream(entry(s)),
    certificate:()=>structuredClone(law)};
}
module.exports={compile,Refusal};
