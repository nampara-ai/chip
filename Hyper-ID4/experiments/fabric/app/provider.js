"use strict";
const timerError="Unable to reach the local timer. Start the server and reload.";
async function makeSchedule(data) {
  const resp=await fetch("/timeline",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
  if(!resp.ok) throw Error("timeline");
  const p=await resp.json();
  p.details="C engine, including replay. "+p.native.toLocaleString()+" native, "+p.scalar.toLocaleString()+" scalar, "+p.certified.toLocaleString()+" certified and "+p.folded.toLocaleString()+" folded leaf clocks.";
  return p;
}
