"use strict";
const {compile}=require("../web/cascade.js");
const fs=require("node:fs");
const rows=JSON.parse(fs.readFileSync(0,"utf8"));
function answer(q){
  const {states,hits,counts,elapsed}=q;
  return {states,hits,counts,elapsed};
}
const replies=rows.map(({board,start,requests})=>{
  const {devices,wires}=board;
  for(const d of devices)d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const p=compile(devices,wires),s=[start];
  const bounds=p.bounds(s),cert=p.certificate(s);
  const answers=requests.map(([kind,target])=>{
    const q=p[kind](s,BigInt(target));
    if(q.work.mode!=="cascade")throw Error("ineligible");
    return [answer(q),q.work.rounds,q.work.partial,q.work.probes,q.work.bracket];
  });
  return {bounds,answers,min:cert.min,max:cert.max};
});
console.log(JSON.stringify(replies,(k,v)=>typeof v==="bigint"?String(v):v));
