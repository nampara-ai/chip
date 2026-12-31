"use strict";
const assert=require("node:assert/strict");
const {compile}=require("../web/weighted.js");
const direct=require("../../dispatch/web/compiler.js");
function chain(width,down,offset,order,stop=-1){
  const rom=Array(256).fill(0);
  for(let bank=0;bank<256;bank+=128)for(let j=0;j<width;j++){
    const k=order[j];
    const first=down?0xfb:0xfc,tail=j?0xf8:first;
    const row=down?[176+k,33,192+k,j+1===width?242:226,242,tail,0,0]:
      [176+k,17,192+k,j+1===width?0:211,tail,0,0,0];
    for(let i=0;i<8;i++)rom[(offset+bank+8*j+i)&255]=row[i];
  }
  const watches=order.slice(0,width).map(k=>({op:[255,192+k]}));
  const devices=[{rom,watches,publish:stop<0?0n:1n<<BigInt(stop)}];
  const wires=order.slice(0,width).map((k,j)=>({source:0,target:0,mode:"add",field:"ram",
    index:k,digit:k,scale:0,bias:0,trigger:1n<<BigInt(j)}));
  return {devices,wires,offset,order,width,down};
}
function initial(spec,value){
  const ram=Array.from({length:16},(_,i)=>(i*7+3)&15);
  for(let i=0;i<spec.width;i++)ram[spec.order[i]]=Number((value>>BigInt(4*i))&15n);
  return {pc:spec.offset,flags:11,regs:0xac13,ram};
}
function oracle(spec,value){
  const {width,down,order,offset}=spec;
  const mask=(1n<<BigInt(width*4))-1n;
  value&=mask;
  const x=down?mask-value:value;
  function visits(n,j){
    const bits=BigInt(4*j);
    return ((x+n)>>bits)-(x>>bits);
  }
  function cost(n){
    let t=5n*n;
    for(let i=1;i<width;i++)t+=(down?8n:7n)*visits(n,i);
    return Number(t);
  }
  function at(n){
    const v=initial(spec,(value+(down?-n:n))&mask);
    if(n>0n){
      let high=0;
      for(let i=1;i<width;i++)if(visits(n,i)!==visits(n-1n,i))high=i;
      const r=v.ram[order[high]];
      v.regs=(v.regs&65520)|r;
      const carry=down?r!==15:r===0;
      v.flags=Number(r===0)+2*Number(carry)+4*Number(r>=8)+8*Number(r===(down?7:8));
    }
    return {elapsed:cost(n),counts:order.slice(0,width).map((_,i)=>Number(visits(n,i))),states:[v],hits:[0n]};
  }
  const dense=direct.compile(spec.devices,spec.wires,"dense");
  function byClock(t){
    let lo=0n,hi=BigInt(t)+1n;
    while(hi-lo>1n){
      const mid=(lo+hi)/2n;
      if(cost(mid)<=t)lo=mid;else hi=mid;
    }
    const start=at(lo),rest=t-start.elapsed;
    const tail=dense.run(start.states,rest);
    return {elapsed:start.elapsed+tail.elapsed,hits:tail.hits,states:tail.states,
      counts:tail.counts.map((v,i)=>v+start.counts[i]),rounds:Number(lo),partial:rest};
  }
  return {visits,cost,at,byClock,dense,mask};
}
function same(x,y){
  for(const key of ["elapsed","hits","states","counts"])assert.deepEqual(x[key],y[key],key);
}
module.exports={chain,initial,oracle,same};
