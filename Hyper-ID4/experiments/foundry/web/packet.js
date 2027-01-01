"use strict";
const {range}=require("../../confluence/web/stages.js");
function pack(law,options={}){
  const slots=law.controls??[law.control],g=law.guard;
  const b=Buffer.alloc(272*(law.rows.length+1));
  b[0]=slots.length;b.set(slots,1);b[3]=g.pc;b.writeUInt16LE(g.regs,4);b[6]=g.flags;
  b.writeUInt16LE(range(options.powerBits??4096,4096),8);
  b[10]=range(options.profiles??4,8);
  if(!b[10])throw RangeError("profile capacity");
  b.set(law.binding.rom,16);
  for(const [i,r] of law.rows.entries()){
    const p=272*(i+1);
    b[p]=r.next;b.writeUInt16LE(r.cost,p+2);b.writeUInt16LE(r.first,p+4);
    b.writeBigUInt64LE(BigInt(r.mask),p+8);
    for(let j=0;j<16;j++){
      if(j<r.matrix.length)b.set(r.matrix[j],p+16+j*16);
      else b[p+16+j*17]=1;
    }
  }
  return b;
}
const ceiling=1n<<4096n;
function write(b,s,n,measure,wide){
  for(let j=0;j<16;j++)b[j]=s.ram[j];
  b[16]=+measure;
  if(!wide){
    b.writeUInt32LE(2,64);
    b.writeUInt32LE(n>>>0,68);
    b.writeUInt32LE(Math.floor(n/4294967296),72);
    return;
  }
  if(n>=ceiling)throw RangeError("budget exceeds 4096 bits");
  let k=0;
  do{
    b.writeUInt32LE(Number(n&4294967295n),68+4*k++);
    n>>=32n;
  }while(n);
  b.writeUInt32LE(k,64);
}
function read(b,pos,wide){
  const len=b.readUInt32LE(pos);
  if(!wide){
    const x=b.readUInt32LE(pos+4)+(len===1?0:b.readUInt32LE(pos+8)*4294967296);
    if(len>2||!Number.isSafeInteger(x))throw RangeError("use BigInt");
    return x;
  }
  let x=0n;
  for(let j=len;j;j--)x=(x<<32n)|BigInt(b.readUInt32LE(pos+4*j));
  return x;
}
module.exports={pack,write,read};
