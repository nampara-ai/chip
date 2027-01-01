"use strict";
const {isDeepStrictEqual:equal}=require("node:util");
const {prepare,range}=require("../../confluence/web/stages.js");
const {compile}=require("../../dispatch/web/compiler.js");
class InvalidLaw extends Error{}
function need(ok,why){
  if(!ok)throw new InvalidLaw(why);
}
const vec=f=>Array.from({length:16},(_,j)=>f(j));
const constant=n=>vec(j=>j===15?n:0);
const known=a=>a.slice(0,15).every(x=>x===0)?a[15]:null;
function row(device,guard,control,q){
  const {rom,watches,publish}=device;
  let pc=guard.pc,flags=guard.flags,reads=0,writes=0,first=0,mask="0",cost=0;
  const r=Array.from({length:4},(_,i)=>constant((guard.regs>>(4*i))&15));
  const m=vec(i=>i===control?constant(q):vec(j=>Number(j===i-Number(i>control))));
  const zn=x=>Number(x===0)|((x&8)>>1);
  do{
    need(++cost<=256,"unbounded return");
    const byte=rom[pc]||0,op=byte>>4,k=byte&15,u=k>>2,v=k&3;
    let target=(pc+1)&255;
    if(op===1||op===2){
      const a=known(r[u]),b=known(r[v]),sign=op===1?1:-1;
      const z=vec(i=>(r[u][i]+sign*r[v][i])&15);
      r[u]=z;
      if(a===null||b===null)flags=null;
      else{
        const carry=op===1?a+b>=16:a>=b;
        const overflow=(op===1?~(a^b):(a^b))&(a^z[15])&8;
        flags=zn(z[15])|Number(carry)*2|overflow;
      }
    }else if(op===9)r[0]=constant(k);
    else if(op===10)r[u]=r[v];
    else if(op===11){
      reads|=(1<<k)&~writes;
      r[0]=m[k];
      const x=known(m[k]);
      flags=flags===null||x===null?null:(flags&10)|zn(x);
    }else if(op===12){
      writes|=1<<k;m[k]=r[0];
    }else if(op>=13){
      need(op===15||flags!==null,"payload-dependent control");
      if(op===15||(flags&(op===13?1:2)))target=(pc+(k<8?k:k-16))&255;
    }else need(op===0,"unsupported instruction");
    pc=target;
    if(publish&&!first){
      let hits=0n;
      for(let i=0;i<watches.length;i++){
        const bit=1n<<BigInt(i),w=watches[i];
        if(!(publish&bit))continue;
        if(w.op&&((w.op[1]^byte)&w.op[0]))continue;
        if(w.pc&&((w.pc[1]^pc)&w.pc[0]))continue;
        if(w.ram?.some(([digit,field,value])=>{
          const x=known(m[digit]);
          need(x!==null,"unresolved public read");
          return !!((x^value)&field);
        }))continue;
        hits|=bit;
      }
      if(hits){first=cost;mask=String(hits)}
    }
  }while(pc!==guard.pc);
  const next=known(m[control]);
  need(next!==null&&flags===guard.flags&&r.every((a,i)=>known(a)===((guard.regs>>(4*i))&15)),"return guard");
  return {next,cost,read:reads,write:writes,first,mask,matrix:m.filter((_,i)=>i!==control)};
}
function verify(devices,wires,claim){
  need(devices.length===1&&wires.length===0,"board scope");
  compile(devices,wires,"dense");
  const device=devices[0],{rom,watches,publish}=device;
  need(prepare(devices,wires).mask===255,"short PC phase");
  need(claim&&claim.version===1&&Array.isArray(claim.rows)&&claim.rows.length===16,"law version or shape");
  const control=range(claim.control,15),g=claim.guard;
  const guard={pc:range(g.pc,255),regs:range(g.regs,65535),flags:range(g.flags,15)};
  for(const w of watches)need(!w.regs&&!w.flags&&(!w.ram||w.ram.every(t=>t[0]===control)),"watch scope");
  const binding={rom,watches,publish:String(publish)};
  need(equal(binding,claim.binding),"executable or observation binding");
  const rows=vec(q=>row(device,guard,control,q));
  const checked={version:1,binding,control,guard,rows};
  need(equal(checked,claim),"incorrect law");
  return structuredClone(checked);
}
function discover(devices,wires,states){
  const {records,one}=require("../../confluence/web/stages.js");
  const [ds,ws]=records(devices,wires);
  if(ds.length!==1||ws.length)return null;
  compile(ds,ws,"dense");
  const {pc,regs,flags}=one(states),guard={pc,regs,flags},device=ds[0];
  const binding={rom:device.rom,watches:device.watches,publish:String(device.publish)};
  for(let control=0;control<16;control++){
    try{
      const rows=vec(q=>row(device,guard,control,q));
      return verify(ds,ws,{version:1,binding,control,guard,rows});
    }catch(e){if(!(e instanceof InvalidLaw))throw e}
  }
  return null;
}
module.exports={verify,discover,InvalidLaw};
