"use strict";
const {binding}=require("../../cadence/web/library.js");
const {ensure,shape,num,list,event}=require("../../mosaic/web/schema.js");
const {time,nat}=require("../../mosaic/web/state.js");
const compile=require("../../../build/strata/strata.node");
const signals=["shipped","blocked","full","pulse"];
const actions=["feed","pack","deliver","goto","add","xor","set"];
const origin=binding();
const header=12;
const base=["t","counts","calls","clocks","parts"];
const machine=["q","age","x","rounds","pulses"];
const cell=["turn","packing","bus","idle","q","enabled","shipped","blocked"];
function wide(p,i){return BigInt(p[i])+(BigInt(p[i+1])<<31n)}
function setup({nodes,wires}){
  let length=header+wires.length,words=2+wires.length*7;
  for(const n of nodes)if(n.kind==="machine"){
    length+=4+n.width;
    words+=3+n.rows.length*(3+n.width*(n.width+1));
  }else{
    words+=2+2*n.config.lanes.length;
    length+=5+6*n.config.lanes.length;
  }
  const buf=new Int32Array(words);
  let k=0;
  buf[k++]=nodes.length;buf[k++]=wires.length;
  for(const n of nodes)if(n.kind==="machine"){
    buf[k++]=0;buf[k++]=n.width;buf[k++]=n.rows.length;
    for(const r of n.rows){
      buf[k++]=r.delay;buf[k++]=r.next;buf[k++]=Number(r.emit);
      for(const row of r.matrix){buf.set(row,k);k+=n.width+1}
    }
  }else{
    buf[k++]=n.config.period;buf[k++]=n.config.lanes.length;
    for(const l of n.config.lanes){buf[k++]=l.period;buf[k++]=l.capacity}
  }
  for(const w of wires){
    const a=w.action;
    buf[k++]=w.from;buf[k++]=w.to;buf[k++]=signals.indexOf(w.event);
    buf[k++]=actions.indexOf(a.op);buf[k++]=a.lane??a.digit??0;
    buf[k++]=Number(a.value??0);buf[k++]=w.every;
  }
  ensure(k===words);
  return {image:Buffer.concat([origin,Buffer.from(buf.buffer)]),length};
}
function due(c,t){
  const m=c.period;
  return t===0n?m-c.phase:m-(Number(t%BigInt(m))+c.phase)%m;
}
function encode(program,s,dt,watch,search,p){
  const {nodes,wires}=program;
  shape(s,base);
  time(time(s.t)+time(dt));
  if(dt>1000000000n)throw RangeError("native time limit");
  nat(s.calls);nat(s.clocks);
  if(watch!=null){
    shape(watch,["node","event"]);
    event(nodes[num(watch.node,0,nodes.length-1)],watch.event);
  }
  p[0]=Number(dt);p[1]=Number(search);p[2]=watch?.node??-1;
  p[3]=watch?signals.indexOf(watch.event):0;
  list(s.parts,nodes.length,nodes.length);
  list(s.counts,wires.length,wires.length);
  let k=header+wires.length;
  for(let i=0;i<nodes.length;i++){
    const n=nodes[i],x=s.parts[i];
    if(n.kind==="machine"){
      shape(x,machine);
      ensure(nat(x.pulses)<=nat(x.rounds));
      p[k]=num(x.q,0,n.rows.length-1);p[k+1]=num(x.age,0,n.rows[x.q].delay-1);
      k+=4;
      list(x.x,n.width,n.width);
      for(let j=0;j<n.width;j++)p[k++]=num(x.x[j],0,15);
    }else{
      shape(x,cell);
      const c=n.config,m=c.lanes.length;
      ensure(typeof x.packing==="boolean");
      time(x.idle);
      p[k]=num(x.turn,0,m-1);p[k+1]=num(x.bus,0,15);p[k+2]=Number(x.packing);
      p[k+3]=due(c,s.t);k+=5;
      list(x.q,m,m);list(x.shipped,m,m);list(x.blocked,m,m);list(x.enabled,m,m);
      for(let j=0;j<m;j++){
        const l=c.lanes[j];
        ensure(typeof x.enabled[j]==="boolean");
        time(x.shipped[j]);time(x.blocked[j]);
        p[k]=num(x.q[j],0,l.capacity);p[k+1]=Number(x.enabled[j]);p[k+2]=due(l,s.t);
        k+=6;
      }
    }
  }
  for(let i=0;i<wires.length;i++){
    nat(s.counts[i]);
    const w=wires[i];
    p[header+i]=w.every===1?0:(Number(s.parts[w.from].pulses%BigInt(w.every))+w.phase)%w.every;
  }
  ensure(k===p.length);
}
function decode(s,watch,p){
  const t=s.t+BigInt(p[0]);
  const calls=wide(p,6),clocks=wide(p,8);
  const counts=Array(s.counts.length),parts=Array(s.parts.length);
  let k=header;
  for(let i=0;i<counts.length;i++)counts[i]=s.counts[i]+BigInt(p[k++]);
  for(let i=0;i<parts.length;i++){
    const x=s.parts[i];
    if(x.x){
      const a=parts[i]={q:p[k],age:p[k+1],rounds:x.rounds+BigInt(p[k+2]),pulses:x.pulses+BigInt(p[k+3]),x:Array(x.x.length)};
      k+=4;
      for(let j=0;j<x.x.length;j++)a.x[j]=p[k++];
    }else{
      const m=x.q.length;
      const a=parts[i]={turn:p[k],bus:p[k+1],packing:!!p[k+2],idle:time(x.idle+BigInt(p[k+4])),
        q:Array(m),enabled:Array(m),shipped:Array(m),blocked:Array(m)};
      k+=5;
      for(let j=0;j<m;j++,k+=6){
        a.q[j]=p[k];a.enabled[j]=!!p[k+1];a.shipped[j]=time(x.shipped[j]+BigInt(p[k+3]));
        a.blocked[j]=time(x.blocked[j]+wide(p,k+4));
      }
    }
  }
  let hit=null;
  if(p[1]){
    const lanes=[];
    for(let m=p[2];m;m&=m-1)lanes.push(31-Math.clz32(m&-m));
    hit={t,node:watch.node,event:watch.event,lanes};
  }
  const state={t,parts,counts,calls:s.calls+calls,clocks:s.clocks+clocks};
  return {state,hit,work:{calls,clocks,cuts:p[3],skipped:BigInt(p[4]),checks:p[5],period:BigInt(p[10]),lead:BigInt(p[11])}};
}
function native(plan){
  const {program}=plan;
  const {image,length}=setup(program);
  const run=compile(image),io=new Int32Array(length),buffer=Buffer.from(io.buffer);
  let busy=false;
  function execute(s,dt,watch,search){
    ensure(!busy,"native plan reentry");
    busy=true;
    try{
      encode(program,s,dt,watch,search,io);
      try{run(buffer)}
      catch(error){
        if(error.message==="native event budget exhausted")throw RangeError(error.message);
        throw error;
      }
      return decode(s,watch,io);
    }finally{busy=false}
  }
  return Object.freeze({advance:(s,t,w)=>execute(s,t,w,false),orbit:(s,t,w)=>execute(s,t,w,true)});
}
module.exports=Object.freeze({native,setup,encode,decode});
