"use strict";
const {records,range,one,prepare,maxRounds,maxClock}=require("../../confluence/web/stages.js");
const Scalar=require("../../continuity/web/scalar.js");
const Fallback=require("../../chronicle/web/select.js");
const Legacy=require("../../chronicle/web/check.js");
const Discovery=require("./discovery.js");
const {pack,write,read}=require("./packet.js");
const load=require("../../../build/foundry/foundry.node");
const {Refusal}=Fallback;
const now=()=>process.hrtime.bigint();
function compile(devices,wires,claim=null,options={}){
  const [d,w]=records(devices,wires);
  const base=Fallback.compile(d,w,options);
  if(claim===null)return base;
  const start=now();
  const copy=structuredClone(claim);
  const law=(copy.version===1?Legacy:Discovery).verify(d,w,copy);
  const verifiedNs=Number(now()-start);
  const before=now(),image=pack(law,options),run=load(image),io=Buffer.alloc(1624);
  const initNs=Number(now()-before);
  const direct=Scalar.create(prepare(d,w)),g=law.guard;
  const valid=s=>s.pc===g.pc&&s.regs===g.regs&&s.flags===g.flags;
  const stats={queries:0,accepted:0,guardMisses:0,bridges:0,probed:0,evictions:0,
    verifiedNs,initNs,imageBytes:image.length,nativeBytes:null};
  function query(states,n,measure,wide){
    stats.queries++;
    if(wide){
      if(typeof n!=="bigint"||n<0n||n>=(1n<<4096n))throw RangeError("expected unsigned 4096-bit BigInt");
    }else range(n,measure?maxRounds:maxClock);
    const s=one(states),unit=wide?BigInt:Number;
    let prefix=0;
    if(!valid(s)){
      stats.guardMisses++;
      const fallback=()=>base[(measure?"measure":"run")+(wide?"Big":"")](states,n);
      if(measure||s.pc===g.pc||n<=256)return fallback();
      while(prefix<256&&s.pc!==g.pc){
        stats.probed++;prefix++;
        if(direct.tick(s,[]))return fallback();
      }
      if(!valid(s))return fallback();
      stats.bridges++;
    }
    const bridge=unit(prefix);
    write(io,s,n-bridge,measure,wide);
    try{run(io)}
    catch(e){
      if(e.message==="power storage budget")throw new Refusal(e.message);
      throw e;
    }
    const elapsed=read(io,584,wide)+bridge,rounds=read(io,1104,wide);
    const hit=io.readBigUInt64LE(24),tail=io.readUInt16LE(22);
    s.flags=io[17];s.pc=io[18];s.regs=io.readUInt16LE(20);
    for(let j=0;j<16;j++)s.ram[j]=io[j];
    const steps=unit(tail+prefix),folded=elapsed-steps;
    if(tail>256||folded<0||(!hit&&(measure?rounds:elapsed)!==n)||
       (hit&&(measure?rounds:elapsed)>n)||(!tail&&!valid(s)))throw Error("inconsistent native receipt");
    const work={mode:"native-law",steps,folded,prefix:bridge,rounds:prefix?null:rounds,
      partial:prefix?null:unit(s.pc===g.pc?0:tail),cuts:0,built:io.readUInt32LE(32),
      applications:io.readUInt32LE(36),probes:io.readUInt32LE(60),lead:io.readUInt16LE(44),
      period:io.readUInt16LE(46),lap:io.readUInt32LE(52),levels:io.readUInt32LE(56)};
    stats.accepted++;
    stats.nativeBytes=io.readUInt32LE(40);
    stats.evictions+=io.readUInt32LE(48);
    return {complete:true,status:hit?"published":"deadline",states:[s],elapsed,hits:[hit],counts:[],work};
  }
  return {run:(s,t)=>query(s,t,false,false),runBig:(s,t)=>query(s,t,false,true),
    measure:(s,t)=>query(s,t,true,false),measureBig:(s,t)=>query(s,t,true,true),
    info:()=>({...stats,base:base.info()}),certificate:()=>structuredClone(law)};
}
function infer(devices,wires,states,options={}){
  const [d,w]=records(devices,wires);
  return compile(d,w,Discovery.discover(d,w,states),options);
}
module.exports={compile,infer,Refusal,...Discovery,...require("./language.js")};
