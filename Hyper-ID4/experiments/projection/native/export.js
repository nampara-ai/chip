"use strict";
const {emitC}=require("../web/projection.js");
const u64=x=>"UINT64_C("+x+")";
function watch(w){
  const state=i=>{
    let ram=0n;
    const seen=new Set();
    for(const [j,m,v] of w.ram||[]){
      if(seen.has(j))throw RangeError("duplicate RAM watch");
      seen.add(j);
      ram|=BigInt(i?v:m)<<BigInt(4*j);
    }
    const [regs,flags,pc]=["regs","flags","pc"].map(k=>w[k]?.[i]||0);
    return "{.regs="+regs+",.flags="+flags+",.pc="+pc+",.ram="+u64(ram)+"}";
  };
  return "{.mask="+state(0)+",.value="+state(1)+",.op_mask="+(w.op?.[0]||0)+",.op_value="+(w.op?.[1]||0)+"}";
}
function image(name,devices,wires,states,whole=false){
  if(!/^[A-Za-z][A-Za-z0-9_]*$/.test(name))throw RangeError("image name");
  const code=emitC(devices,wires,states,whole);
  const out=['#include "bridge.h"',code.replace(/\b(block[0-9]+|id4_prefix)\b/g,name+"_$1")];
  const bytes=devices.map(d=>"{"+d.rom.join(",")+"}").join(",\n");
  out.push("static const uint8_t "+name+"_rom[][256]={"+bytes+"};");
  const dev=devices.map(({watches,publish},i)=>{
    const id=name+"_watch"+i;
    if(watches.length)out.push("static const Id4Watch "+id+"[]={"+watches.map(watch).join(",")+"};");
    return "{.count="+watches.length+",.watch="+(watches.length?id:"NULL")+",.publish="+u64(publish)+"}";
  });
  out.push("static const Device "+name+"_dev[]={"+dev.join(",")+"};");
  const edges=wires.map(w=>{
    const field="SOURCE_"+w.field.toUpperCase(),mode="WRITE_"+w.mode.toUpperCase();
    return "{"+[w.source,w.target,u64(w.trigger),field,w.index,w.digit,w.scale,w.bias,mode].join(",")+"}";
  });
  if(edges.length)out.push("static const Wire "+name+"_wires[]={"+edges.join(",")+"};");
  const data=[devices.length,wires.length,name+"_rom",name+"_dev",edges.length?name+"_wires":"NULL",name+"_id4_prefix"];
  out.push("static const ProjectionImage "+name+"={"+data.join(",")+"};");
  return out.join("\n");
}
module.exports={image};
