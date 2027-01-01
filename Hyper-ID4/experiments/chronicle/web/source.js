"use strict";
const dense=require("../../dispatch/web/compiler.js");
const {range}=require("../../confluence/web/stages.js");
const digits=Array.from({length:16},(_,i)=>i);
function parse(input){
  const {control,step=1,double=false,entry=0,body}=input;
  range(control,15);range(step,15);range(entry,255);
  if(typeof double!=="boolean"||!Array.isArray(body)||body.length>128)throw TypeError("process");
  function action(op,depth){
    if(!Array.isArray(op))throw TypeError("action");
    const [kind,i,j,k]=op;
    if(kind==="unless"||kind==="below"){
      if(depth||op.length!==3)throw TypeError("one guard per action");
      return [kind,range(i,15),action(j,1)];
    }
    if(kind==="wait"&&op.length===2)return [kind,range(i,128)];
    if(kind==="repeat"&&op.length===3&&!depth){
      if(!Array.isArray(j)||j.length>64)throw TypeError("repeat body");
      return [kind,range(i,32),j.map(x=>action(x,1))];
    }
    if(!["copy","set","add","sub","bias"].includes(kind)||k!==undefined||op.length!==3||i===control)throw TypeError("payload action");
    return [kind,range(i,15),range(j,15)];
  }
  return {control,step,double,entry,body:Array.from(body,x=>action(x,0))};
}
function expand(body,visit){
  for(const a of body)if(a[0]==="repeat"){
    for(let i=0;i<a[1];i++)expand(a[2],visit);
  }else visit(a);
}
function evolve(model,ram){
  const {body,control,step,double}=model,x=ram.slice();
  const q=x[control]=(x[control]*(double?2:1)+step)&15;
  function run([op,i,j]){
    switch(op){
      case "wait":break;
      case "unless":if(q!==i)run(j);break;
      case "below":if(q<i)run(j);break;
      case "set":x[i]=j;break;
      case "copy":x[i]=x[j];break;
      case "add":x[i]=(x[i]+x[j])&15;break;
      case "sub":x[i]=(x[i]-x[j])&15;break;
      case "bias":x[i]=(x[i]+j)&15;break;
      default:throw TypeError("action");
    }
  }
  expand(body,run);
  return x;
}
function lower(model){
  const {control:q,entry,body,step,double}=model,code=[];
  function emit(...ops){
    for(const op of ops){
      if(code.length%8===6)code.push(242,code.length===6?249:248);
      if(code.length>=256)throw RangeError("ROM capacity");
      code.push(op);
    }
    return code.length-1;
  }
  function action([op,i,j]){
    switch(op){
      case "wait":emit(...Array(i).fill(0));break;
      case "copy":emit(176+j,192+i);break;
      case "set":emit(144+j,192+i);break;
      case "bias":emit(144+j,164,176+i,17,192+i);break;
      case "add":case "sub":emit(176+j,164,176+i,op==="add"?17:33,192+i);break;
      case "unless":case "below":{
        emit(144+i,164,176+q,33);
        while(code.length%8>0&&code.length%8<6)emit(0);
        const from=emit(0);
        action(j);
        const skip=code.length-from;
        if(skip>7)throw RangeError("branch span");
        code[from]=(op==="below"?224:208)+skip;
        break;
      }
      default:throw TypeError("action");
    }
  }
  emit(144+step,164,176+q);
  if(double)emit(16);
  emit(17,192+q);
  expand(body,action);
  emit(145,164,144,17);
  const back=emit(0),distance=back%8+1;
  code[back]=256-distance;
  const rom=Array(256).fill(0);
  code.forEach((op,i)=>{rom[(i+entry)&255]=op});
  return rom;
}
function build(input,observation={}){
  const model=parse(input),{control,entry}=model,rom=lower(model);
  const devices=[{rom,watches:structuredClone(observation.watches??[]),publish:observation.publish??0n}];
  const plan=dense.compile(devices,[],"dense");
  const guard={pc:entry,regs:17,flags:0};
  const reset={...guard,ram:digits.map(()=>0)};
  const ids=digits.filter(i=>i!==control);
  const rows=digits.map(q=>{
    const x=digits.map(i=>i===control?q:0),constant=evolve(model,x);
    const images=ids.map(j=>evolve(model,x.map((v,i)=>i===j?1:v)));
    const matrix=ids.map(i=>images.map(y=>(y[i]-constant[i])&15).concat(constant[i]));
    let s={...guard,ram:x},read=0,write=0,cost=0,first=0,mask="0";
    do{
      if(++cost>256)throw RangeError("return horizon");
      const op=rom[s.pc],bit=1<<(op&15);
      if(op>>4===11)read|=bit&~write;
      if(op>>4===12)write|=bit;
      const r=plan.run([s],1);
      if(!first&&r.hits[0]){first=cost;mask=String(r.hits[0])}
      s=r.states[0];
    }while(s.pc!==entry);
    return {next:constant[control],cost,read,write,first,mask,matrix};
  });
  const binding={rom:rom.slice(),watches:structuredClone(devices[0].watches),publish:String(devices[0].publish)};
  return {devices,wires:[],start:[reset],proof:{version:1,binding,control,guard,rows}};
}
module.exports={parse,evolve,build};
