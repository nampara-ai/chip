"use strict";
const {compile}=require("../../dispatch/web/compiler.js");
const {prepare,range,records}=require("../../confluence/web/stages.js");
const {create}=require("../../continuity/web/scalar.js");
const digits=Array.from({length:16},(_,i)=>i);
const binary={add:17,sub:33,and:49,or:65,xor:81};
const unary={not:96,shl:112,shr:128};
const nonlinear=["and","or","xor","shr"];
function parse(input){
  const {controls,entry=0,body}=input;
  range(entry,255);
  if(!Array.isArray(controls)||controls.length<1||controls.length>2)throw TypeError("control width");
  const ids=Array.from(controls,x=>range(x,15));
  if(new Set(ids).size!==ids.length)throw TypeError("repeated digit");
  if(!Array.isArray(body)||body.length>128)throw TypeError("body");
  if(Object.keys(input).some(k=>!["controls","entry","body"].includes(k)))throw TypeError("field");
  function action(a,guarded=false){
    if(!Array.isArray(a)||typeof a[0]!=="string")throw TypeError("action");
    const [op,i,j,k]=a;
    if(op==="wait"&&!guarded&&a.length===2)return [op,range(i,128)];
    range(i,15);
    if((op==="below"||op==="unless")&&!guarded&&a.length===4&&ids.includes(i)){
      return [op,i,range(j,15),action(k,true)];
    }
    if(Object.hasOwn(unary,op)&&a.length===2){
      if(op==="shr"&&!ids.includes(i))throw TypeError("nonlinear payload");
      return [op,i];
    }
    if((Object.hasOwn(binary,op)||["copy","set","bias"].includes(op))&&a.length===3){
      range(j,15);
      if(!["set","bias"].includes(op)&&ids.includes(i)&&!ids.includes(j))throw TypeError("controller feedback");
      if(nonlinear.includes(op)&&!ids.includes(i))throw TypeError("nonlinear payload");
      return [op,i,j];
    }
    throw TypeError("action");
  }
  return {controls:ids,entry,body:Array.from(body,a=>action(a))};
}
function evolve(model,ram){
  const x=ram.slice();
  function run([op,i,j,k]){
    switch(op){
      case "wait":break;
      case "unless":if(x[i]!==j)run(k);break;
      case "below":if(x[i]<j)run(k);break;
      case "set":x[i]=j;break;
      case "copy":x[i]=x[j];break;
      case "add":x[i]=(x[i]+x[j])&15;break;
      case "sub":x[i]=(x[i]-x[j])&15;break;
      case "bias":x[i]=(x[i]+j)&15;break;
      case "and":x[i]&=x[j];break;
      case "or":x[i]|=x[j];break;
      case "xor":x[i]^=x[j];break;
      case "not":x[i]^=15;break;
      case "shl":x[i]=(x[i]<<1)&15;break;
      case "shr":x[i]>>=1;break;
      default:throw TypeError("action");
    }
  }
  for(const a of model.body)run(a);
  return x;
}
function lower({entry,body}){
  const code=[];
  function emit(...ops){
    for(const op of ops){
      if(code.length%8===6)code.push(242,code.length===6?249:248);
      if(code.length>=256)throw RangeError("ROM capacity");
      code.push(op);
    }
    return code.length-1;
  }
  function action([op,i,j,k]){
    if(Object.hasOwn(binary,op))emit(176+j,164,176+i,binary[op],192+i);
    else if(Object.hasOwn(unary,op))emit(176+i,unary[op],192+i);
    else if(op==="copy")emit(176+j,192+i);
    else if(op==="set")emit(144+j,192+i);
    else if(op==="bias")emit(144+j,164,176+i,17,192+i);
    else if(op==="wait")emit(...Array(i).fill(0));
    else{
      emit(144+j,164,176+i,33);
      while(code.length%8>0&&code.length%8<6)emit(0);
      const from=emit(0);
      action(k);
      const skip=code.length-from;
      if(skip>7)throw RangeError("branch span");
      code[from]=(op==="below"?224:208)+skip;
    }
  }
  for(const a of body)action(a);
  emit(145,164,144,17);
  while(code.length<6)emit(0);
  const back=emit(0);
  code[back]=255-back%8;
  const rom=Array(256).fill(0);
  code.forEach((op,i)=>{rom[(i+entry)&255]=op});
  return rom;
}
function build(input,observation={}){
  const model=parse(input),{controls,entry}=model;
  if(Object.keys(observation).some(k=>!["watches","publish"].includes(k)))throw TypeError("observation field");
  const {watches=[],publish=0n}=observation;
  const [devices,wires]=records([{rom:lower(model),watches,publish}],[]);
  compile(devices,wires,"dense");
  if(devices[0].watches.reduce((n,w)=>n+(w.ram?.length||0),0)>256)throw RangeError("predicate budget");
  const board=prepare(devices,wires),scalar=create(board),guard={pc:entry,regs:17,flags:0};
  const reset={...guard,ram:digits.map(()=>0)};
  const payload=digits.filter(i=>!controls.includes(i));
  const rows=Array.from({length:16**controls.length},(_,q)=>{
    const x=reset.ram.slice();
    for(const [j,i] of controls.entries())x[i]=(q>>(4*j))&15;
    const baseline=evolve(model,x);
    const images=payload.map(j=>evolve(model,x.map((v,i)=>i===j?1:v)));
    const matrix=payload.map(i=>images.map(y=>(y[i]-baseline[i])&15).concat(baseline[i]));
    const next=controls.reduce((v,i,j)=>v|(baseline[i]<<(j*4)),0);
    const s={...guard,ram:x};
    let read=0,write=0,cost=0,first=0,mask="0";
    do{
      if(++cost>256)throw RangeError("return horizon");
      const op=board.bytes[s.pc],bit=1<<(op&15);
      if(op>>4===11)read|=bit&~write;
      if(op>>4===12)write|=bit;
      const hit=scalar.tick(s,[]);
      if(!first&&hit){first=cost;mask=String(hit)}
    }while(s.pc!==entry);
    if(s.regs!==guard.regs||s.flags!==guard.flags||s.ram.some((v,i)=>v!==baseline[i]))throw Error("lowering mismatch");
    return {next,cost,read,write,first,mask,matrix};
  });
  const binding={rom:devices[0].rom.slice(),watches:structuredClone(devices[0].watches),publish:String(publish)};
  const proof=require("./discovery.js").verify(devices,wires,{version:2,binding,controls,guard,rows});
  return {devices,wires,start:[reset],proof};
}
module.exports={parse,evolve,build};
