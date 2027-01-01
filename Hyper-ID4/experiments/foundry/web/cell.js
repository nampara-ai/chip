"use strict";
const FoundryCell=(()=>{
  const scalar=typeof module!=="undefined"?require("../../continuity/web/scalar.js"):ContinuityScalar;
  const binary={add:0x11,sub:0x21,and:0x31,or:0x41,xor:0x51,carry:0x11,borrow:0x21};
  const checks=Array.from({length:256},()=>[]);
  function requireValid(ok,reason){
    if(!ok)throw RangeError(reason);
  }
  function freeze(x){
    if(x&&typeof x==="object"){
      for(const y of Object.values(x))freeze(y);
      Object.freeze(x);
    }
    return x;
  }
  function operation(kind,k){
    switch(kind){
      case "summary":return {
        fields:{digit:16,occupied:2,matched:2},outputs:["used","full"],
        body:[
          ["used","select","digit",1,"occupied"],
          ["different","xor","digit",k],
          ["full","select","different",0,"matched"]
        ],
        law:([q,o,m])=>[Number(o||q>0),Number(m&&q===k)]
      };
      case "dispatch":return {
        fields:{packing:2,claimed:2,occupied:2,turn:16},outputs:["take","chosen","cursor","idle"],
        body:[
          ["free","xor",1,"claimed"],
          ["search","and","packing","free"],
          ["take","and","search","occupied"],
          ["chosen","or","claimed","take"],
          ["cursor","select","take",k,"turn"],
          ["idle","xor","search","take"]
        ],
        law:([p,c,o,t])=>{
          const take=Number(p&&!c&&o);
          return [take,Number(c||take),take?k:t,Number(p&&!c&&!take)];
        }
      };
      case "admit":return {
        fields:{enabled:2,full:2,take:2},outputs:["accept","blocked"],
        body:[
          ["retained","xor",1,"take"],
          ["closed","and","full","retained"],
          ["blocked","and","enabled","closed"],
          ["accept","xor","enabled","blocked"]
        ],
        law:([e,f,t])=>[Number(e&&(!f||t)),Number(e&&f&&!t)]
      };
      case "adjust":return {
        fields:{digit:16,plus:2,minus:2},outputs:["result","carry","borrow"],
        body:[
          ["change","xor","plus","minus"],
          ["inc","and","change","plus"],
          ["dec","and","change","minus"],
          ["sum","add","digit","inc"],
          ["carry","carry","digit","inc"],
          ["result","sub","sum","dec"],
          ["borrow","borrow","sum","dec"]
        ],
        law:([q,a,b])=>[(q+a-b+16)%16,Number(q+a-b>=16),Number(q+a-b<0)]
      };
      case "edge":return {
        fields:{before:2,after:2},outputs:["rise"],
        body:[["open","xor",1,"before"],["rise","and","open","after"]],
        law:([b,a])=>[Number(!b&&a)]
      };
      case "signal":return {
        fields:{bus:16},outputs:["next"],
        body:[["next","add","bus",k]],
        law:([bus])=>[(bus+k)%16]
      };
      default:throw RangeError("unknown cell operation");
    }
  }
  function lower({fields,body,outputs}){
    const rom=[],addresses=new Map(Object.keys(fields).map((x,i)=>[x,i]));
    const free=Array.from({length:16},(_,i)=>i).filter(i=>i>=addresses.size&&(i<8||i>=8+outputs.length));
    function load(x){
      if(Number.isInteger(x)&&x>=0&&x<16)return 0x90+x;
      requireValid(addresses.has(x),"unbound operand");
      return 0xb0+addresses.get(x);
    }
    for(const [target,op,a,b,c] of body){
      requireValid(!addresses.has(target),"duplicate assignment");
      const output=outputs.indexOf(target);
      const slot=output<0?free.shift():8+output;
      requireValid(slot!==undefined&&slot<16,"scratch space");
      if(op==="select"){
        requireValid(addresses.has(a),"selection must load flags");
        rom.push(load(a),0xd3,load(b),0xf2,load(c));
      }else{
        requireValid(Object.hasOwn(binary,op),"unknown operation");
        rom.push(load(b),0xa4,load(a),binary[op]);
        if(op==="carry")rom.push(0xe3,0x90,0xf2,0x91);
        if(op==="borrow")rom.push(0xe3,0x91,0xf2,0x90);
      }
      rom.push(0xc0+slot);
      addresses.set(target,slot);
    }
    rom.push(0xf0);
    requireValid(rom.length<=256&&outputs.every(x=>addresses.has(x)),"cell image");
    return {rom,addresses};
  }
  function evaluate({fields,body,outputs,law},inputs,addresses){
    const ram=Array(16).fill(0);
    const env=new Map(Object.keys(fields).map((x,i)=>[x,ram[i]=inputs[i]]));
    const read=x=>typeof x==="string"?env.get(x):x;
    let cost=0;
    for(const [target,op,...args] of body){
      const [a,b,c]=args.map(read);
      let v;
      cost+=5;
      switch(op){
        case "add":v=(a+b)&15;break;
        case "sub":v=(a-b)&15;break;
        case "and":v=a&b;break;
        case "or":v=a|b;break;
        case "xor":v=a^b;break;
        case "select":v=a?b:c;cost-=Number(!a);break;
        case "carry":v=Number(a+b>15);cost+=3-v;break;
        case "borrow":v=Number(a<b);cost+=2+v;break;
        default:throw Error("unknown equation");
      }
      env.set(target,v);
      ram[addresses.get(target)]=v;
    }
    const result=law(inputs);
    requireValid(outputs.length===result.length&&outputs.every((k,i)=>env.get(k)===result[i]),"incorrect cell equation");
    return {ram,cost,result};
  }
  function compile(kind,value=null,bytes){
    if(["summary","dispatch","signal"].includes(kind))requireValid(Number.isInteger(value)&&value>=0&&value<16,"nibble constant");
    else requireValid(value===null,"unexpected constant");
    const op=operation(kind,value),inputs=Object.keys(op.fields),radices=Object.values(op.fields);
    const name=value===null?kind:kind+"("+value+")";
    const {rom:code,addresses}=lower(op);
    if(bytes!==undefined)requireValid(Array.isArray(bytes)&&bytes.length===code.length,"ROM length");
    const rom=Array.from(bytes??code),stop=rom.length-1;
    requireValid(rom.every(x=>Number.isInteger(x)&&x>=0&&x<256)&&rom[stop]===0xf0,"ROM bytes");
    const step=scalar.create({bytes:rom,checks,publish:0n,wires:[]}).tick;
    const rows=radices.reduce((a,b)=>a*b,1);
    function index(args){
      requireValid(Array.isArray(args)&&args.length===radices.length,"cell argument count");
      let id=0;
      for(let i=0;i<radices.length;i++){
        requireValid(Number.isInteger(args[i])&&args[i]>=0&&args[i]<radices[i],"cell argument out of range");
        id=id*radices[i]+args[i];
      }
      return id;
    }
    function execute(args,trace){
      const s={pc:0,regs:0,flags:0,ram:Array(16).fill(0)};
      for(let i=0;i<args.length;i++)s.ram[i]=args[i];
      let cost=0;
      if(trace)trace.push({...s,ram:s.ram.slice()});
      while(s.pc!==stop){
        requireValid(s.pc<stop&&++cost<=256,"ROM failed to return");
        step(s,[]);
        if(trace)trace.push({...s,ram:s.ram.slice()});
      }
      return {cost,ram:s.ram,result:s.ram.slice(8,8+op.outputs.length)};
    }
    let min=Infinity,max=0;
    const table=Array.from({length:rows},(_,i)=>{
      let j=i;
      const args=[];
      for(let k=radices.length-1;k>=0;k--){
        args[k]=j%radices[k];
        j=Math.floor(j/radices[k]);
      }
      requireValid(index(args)===i,"cell index");
      const expected=evaluate(op,args,addresses),actual=execute(args);
      requireValid(actual.ram.every((v,k)=>expected.ram[k]===v),"ROM state mismatch");
      requireValid(actual.cost===expected.cost,"ROM clock mismatch");
      min=Math.min(min,actual.cost);
      max=Math.max(max,actual.cost);
      return Object.freeze({result:Object.freeze(expected.result),cost:expected.cost});
    });
    const image=freeze({name,kind,value,inputs,outputs:op.outputs,radices,equations:op.body,rom,rows,min,max});
    return Object.freeze({image,
      lookup:args=>table[index(args)],
      run:args=>{index(args);return execute(args)},
      trace:(args=radices.map(x=>x-1))=>{index(args);const log=[];execute(args,log);return log}
    });
  }
  return Object.freeze({compile});
})();
if(typeof module!=="undefined")module.exports=FoundryCell;
else globalThis.FoundryCell=FoundryCell;
