"use strict";
const Continuity=require("../../continuity/web/continuity.js");
const {records,prepare,one,range,maxClock,chooser}=require("../../confluence/web/stages.js");
const Segments=require("../../continuity/web/segments.js");
const Scalar=require("../../continuity/web/scalar.js");

const copy=s=>({...s,ram:s.ram.slice()});
const key=s=>String.fromCharCode(s.pc,s.regs,s.flags,...s.ram);
const price=t=>Number(t>BigInt(maxClock)?BigInt(maxClock):t);
const ticks=()=>process.hrtime.bigint();

function compile(devices,wires,options={}){
  const {probeLimit=8192,checkpoints=8,probeWeight=8,uses=0}=options;
  if(!range(probeWeight,1024))throw RangeError("nonpositive probe price");
  range(probeLimit,262144);range(checkpoints,64);
  const [d,w]=records(devices,wires);
  const base=Continuity.compile(d,w,"auto",options);
  const board=d.length===1&&!w.length&&!d[0].publish?prepare(d,w):null;
  const scalar=board&&Scalar.create(board);
  const block=board?.bytes.length||0;
  const branching=board&&board.bytes.some(op=>op>=208);
  const profiles=new Map();
  const stats={calls:0,repeats:0,checkpoints:0,evictions:0,restores:0,
    probes:0,probeUnits:0,probeNs:0,overruns:0,discardedUnits:0,discardedNs:0,delegated:0};
  let segments;
  function profile(s){
    const id=key(s);
    let row=profiles.get(id);
    if(row){
      profiles.delete(id);
      stats.repeats++;
    }else{
      if(profiles.size===8){
        const first=profiles.keys().next().value;
        stats.checkpoints-=profiles.get(first).points.length;
        profiles.delete(first);
        stats.evictions++;
      }
      row={visits:0,previous:0n,growth:0,points:[],backoff:0n,units:0,resident:false};
    }
    profiles.set(id,row);
    return row;
  }
  function restore(row,t){
    let at=0n,entry;
    for(const x of row.points)if(x.t<=t&&x.t>at){at=x.t;entry=x.s}
    return {at,entry};
  }
  function remember(row,t,s){
    if(!checkpoints||row.points.some(x=>x.t===t))return;
    if(row.points.length===checkpoints)row.points.shift();
    else stats.checkpoints++;
    row.points.push({t,s:copy(s)});
  }
  function offer(row,s,t,gap){
    const growth=t>row.previous&&row.visits;
    row.growth=growth?Math.min(7,row.growth+1):0;
    row.previous=t;
    row.visits++;
    const horizon=Math.max(1+row.growth,uses-stats.calls+1);
    const next={visits:row.visits,horizon,probeUnits:0,probeNs:0,discarded:false};
    if(!branching||!probeLimit||row.resident||t<row.backoff||
      gap<=BigInt(block)||(!row.units&&horizon===1))return next;
    row.prior??=chooser.estimate(chooser.features(board,s));
    const full=row.prior.price/horizon+row.prior.marginal;
    const rent=Math.min(price(t),full);
    const trial=Math.min(probeLimit,2*block);
    const probe=probeWeight*(row.units||trial/horizon);
    next.direct=price(t);
    next.compiled=full;
    next.segments=probe;
    if(probe<=rent)next.cap=Math.min(probeLimit,Math.max(trial,4*Math.ceil(row.units)));
    return next;
  }
  function probe(row,s,t,bid){
    const start=ticks();
    segments??=Segments.create(board,scalar);
    const r=segments.solve(s,t,BigInt(bid.cap));
    bid.probeNs=Number(ticks()-start);
    bid.probeUnits=r?Number(r.work.steps)+r.work.reused:bid.cap;
    stats.probes++;
    stats.probeUnits+=bid.probeUnits;
    stats.probeNs+=bid.probeNs;
    if(!r){
      bid.discarded=true;
      stats.overruns++;
      stats.discardedUnits+=bid.probeUnits;
      stats.discardedNs+=bid.probeNs;
    }
    if(!r||!r.work.folded){
      row.backoff=t+BigInt(bid.probeUnits*probeWeight);
      row.units=0;
    }else{
      row.units=row.units?(row.units+bid.probeUnits)/2:bid.probeUnits;
      row.backoff=0n;
    }
    return r;
  }
  function query(method,states,n){
    stats.calls++;
    const wide=method==="runBig";
    if(!board||method.startsWith("measure")||n===0||n===0n){
      stats.delegated++;
      return base[method](states,n);
    }
    if(wide){
      if(typeof n!=="bigint"||n<0n)throw RangeError("nonnegative BigInt required");
    }else range(n,maxClock);
    const s=one(states),t=BigInt(n),unit=wide?BigInt:Number;
    const row=profile(s),{at,entry}=restore(row,t),gap=t-at;
    const bid=offer(row,s,t,gap);
    let result;
    if(entry&&gap<=BigInt(block)){
      const tail=scalar(copy(entry),Number(gap),false,unit,0);
      result={states:tail.states,elapsed:n,hits:[0n],counts:[],work:{
        mode:"checkpoint",method:"dense",prefix:unit(at),steps:unit(gap),
        folded:unit(at),rounds:null,partial:null,cuts:0}};
      stats.restores++;
    }else if(bid.cap){
      result=probe(row,s,t,bid);
    }
    if(result){
      if(!result.hits.every(x=>x===0n)||result.counts.length||BigInt(result.elapsed)!==t||
        BigInt(result.work.steps)+BigInt(result.work.folded)!==t)throw Error("invalid private result");
      result.status="deadline";
      result.complete=true;
      result.elapsed=n;
      result.work.steps=unit(result.work.steps);
      result.work.folded=unit(result.work.folded);
    }else{
      stats.delegated++;
      result=base[method]([s],n);
      row.resident=result.work.mode==="prism";
    }
    if(!result.complete||result.status!=="deadline"||result.elapsed!==n||
      result.work.steps+result.work.folded!==n)throw Error("incomplete quiet trajectory");
    result.work.chronicleSelection={...bid,route:result.work.mode};
    remember(row,t,result.states[0]);
    return result;
  }
  const plan={certificate:base.certificate,info:()=>({...base.info(),selector:{...stats,profiles:profiles.size}})};
  for(const name of ["run","runBig","measure","measureBig"])plan[name]=(s,n)=>query(name,s,n);
  return plan;
}

module.exports={compile,Refusal:Continuity.Refusal};
