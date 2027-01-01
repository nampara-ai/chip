"use strict";

const FoundryReplay=(()=>{
  function compare(a,b,path){
    if(Object.is(a,b))return;
    if(a&&b&&typeof a==="object"&&typeof b==="object"&&Array.isArray(a)===Array.isArray(b)){
      if(Array.isArray(a)&&a.length!==b.length)throw Error("Mismatch in "+path);
      const fields=Object.keys(a);
      if(fields.length===Object.keys(b).length&&fields.every(k=>Object.hasOwn(b,k))){
        for(const k of fields)compare(a[k],b[k],path+"."+k);
        return;
      }
    }
    throw Error("Mismatch in "+path);
  }

  function check(factory,log,end,window){
    if(typeof window!=="bigint"||window<=0n||window>50000n)throw RangeError("Invalid window");
    const from=end.t>window?end.t-window:0n;
    const edits=log.entries().filter(e=>e.t>from&&e.t<=end.t);
    const start=log.at(from);
    let host=structuredClone(start),direct=structuredClone(start),fast=structuredClone(start);
    let calls=0n,steps=0n,lookups=0n,laneHits=0n,reused=0n,repeats=0n,lastCall=null,elapsed=0n;
    function match(t){
      compare(host.t,t,"host clock");
      compare(host,direct,"direct state at "+t);
      compare(host,fast,"analytical state at "+t);
    }
    function runTo(t){
      const dt=t-host.t;
      if(dt===0n)return;
      const a=factory.scalar(host,dt);
      const b=factory.direct(direct,dt);
      const c=factory.advance(fast,dt);
      host=a.state;
      direct=b.state;
      fast=c.state;
      match(t);
      compare(BigInt(a.work.blocks),dt,"host tick count at "+t);
      compare(b.work.calls,c.work.calls,"routine count at "+t);
      compare(b.work.clocks,c.work.clocks,"instruction count at "+t);
      compare(BigInt(b.work.steps),b.work.clocks,"direct steps at "+t);
      const w=c.work;
      compare(b.work.repeatedCellTicks,0n,"direct recurrence at "+t);
      compare(b.work.lookups,0,"direct lookups at "+t);
      compare(w.steps,0,"analytical interpreter steps at "+t);
      compare(Number.isSafeInteger(w.lookups)&&w.lookups>=0&&BigInt(w.lookups)<=w.calls,true,"lookup bounds at "+t);
      compare(w.repeatedCellTicks>=0n&&w.repeatedCellTicks<=dt*BigInt(host.cells.length),true,"recurrence bounds at "+t);
      compare(b.work.laneHits,0,"direct lane hits at "+t);
      compare(b.work.reusedCalls,0,"direct reused calls at "+t);
      compare(Number.isSafeInteger(w.laneHits)&&w.laneHits>=0,true,"lane hits at "+t);
      compare(Number.isSafeInteger(w.reusedCalls)&&w.reusedCalls>=w.laneHits,true,"lane reuse at "+t);
      const covered=BigInt(w.lookups)+BigInt(w.reusedCalls);
      compare(covered<=w.calls,true,"call bounds at "+t);
      compare(covered===w.calls,w.repeatedCellTicks===0n,"call coverage at "+t);
      compare(b.lastCall===null,b.work.calls===0n,"capture presence at "+t);
      if(b.lastCall)compare(b.lastCall.t>t-dt&&b.lastCall.t<=t,true,"captured tick at "+t);
      elapsed+=dt;
      calls+=b.work.calls;
      steps+=b.work.clocks;
      lookups+=BigInt(c.work.lookups);
      laneHits+=BigInt(w.laneHits);
      reused+=BigInt(w.reusedCalls);
      repeats+=w.repeatedCellTicks;
      lastCall=b.lastCall??lastCall;
    }
    match(from);
    for(const {t,edit} of edits){
      runTo(t);
      host=factory.edit(host,edit);
      direct=factory.edit(direct,edit);
      fast=factory.edit(fast,edit);
      match(t);
    }
    runTo(end.t);
    compare(host,end,"displayed state at "+end.t);
    compare(elapsed,end.t-from,"replay span");
    return {from,elapsed,edits:edits.length,steps,calls,lookups,laneHits,reused,repeats,lastCall};
  }
  return Object.freeze({check});
})();
if(typeof module!=="undefined")module.exports=FoundryReplay;
