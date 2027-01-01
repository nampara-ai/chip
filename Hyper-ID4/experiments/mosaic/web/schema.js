"use strict";
const Host=require("../../chronicle/app/factory.js");
const ensure=(ok,reason="invalid mosaic declaration")=>{if(!ok)throw RangeError(reason)};
function shape(o,fields){
  ensure(o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).every(f=>fields.includes(f)));
}
function num(n,lo,hi){
  ensure(Number.isSafeInteger(n)&&lo<=n&&n<=hi);
  return n;
}
function list(x,lo,hi){
  ensure(Array.isArray(x));
  num(x.length,lo,hi);
  for(let i=0;i<x.length;i++)ensure(Object.hasOwn(x,i));
  return x;
}
function freeze(o){
  if(o&&typeof o==="object"&&!Object.isFrozen(o)){
    for(const v of Object.values(o))freeze(v);
    Object.freeze(o);
  }
  return o;
}
function validateAction(node,a){
  const cell=node.kind==="cell";
  if(cell){
    ensure(["feed","pack","deliver"].includes(a?.op));
    const fields=["op"];
    if(a.op!=="pack"){
      num(a.lane,0,node.config.lanes.length-1);
      fields.push("lane");
    }
    if(a.op!=="deliver"){
      ensure(typeof a.value==="boolean");
      fields.push("value");
    }
    shape(a,fields);
  }else if(a?.op==="goto"){
    shape(a,["op","value"]);
    num(a.value,0,node.rows.length-1);
  }else{
    shape(a,["op","digit","value"]);
    ensure(["add","xor","set"].includes(a.op));
    num(a.digit,0,node.width-1);
    num(a.value,0,15);
  }
}
function event(node,key){
  ensure(node.kind==="machine"?key==="pulse":["shipped","blocked","full"].includes(key),"invalid event");
}
function normalize(source){
  const spec=structuredClone(source);
  shape(spec,["nodes","wires"]);
  list(spec.nodes,1,512);
  for(const n of spec.nodes){
    if(n?.kind==="cell"){
      shape(n,["kind","config"]);
      shape(n.config,["period","phase","lanes"]);
      for(const l of list(n.config.lanes,1,16))shape(l,["period","phase","capacity"]);
      n.config=Host.create([n.config]).config[0];
    }else{
      shape(n,["kind","rows","width"]);
      ensure(n.kind==="machine");
      const d=num(n.width,0,16);
      list(n.rows,1,256);
      for(const r of n.rows){
        shape(r,["next","delay","emit","matrix"]);
        num(r.next,0,n.rows.length-1);num(r.delay,1,1000000000);
        ensure(typeof r.emit==="boolean");
        for(const a of list(r.matrix,d,d))for(const v of list(a,d+1,d+1))num(v,0,15);
      }
    }
  }
  for(const w of list(spec.wires,0,4096)){
    shape(w,["from","event","to","action","every","phase"]);
    const a=spec.nodes[num(w.from,0,spec.nodes.length-1)];
    const b=spec.nodes[num(w.to,0,spec.nodes.length-1)];
    event(a,w.event);
    validateAction(b,w.action);
    if(w.every===undefined)w.every=1;
    if(w.phase===undefined)w.phase=0;
    num(w.every,1,a.kind==="machine"?1000000000:1);
    num(w.phase,0,w.every-1);
  }
  return freeze(spec);
}
module.exports={normalize,ensure,shape,num,list,freeze,event,validateAction};
