"use strict";
const assert=require("node:assert/strict");
const tied=3n<<62n;
function board({phase=false,keep=false,erase=false,escape=false,publish=0}={}){
  const end=phase?0xf4:0xf8;
  const page=[0xb0,keep?0x31:0x11,0xc0,keep?0xd5:0xe5,0xfc,0,0,0,
    0xb1,keep?0x52:0x12,0xc1,0,end,0,0,0];
  const rom=Array(16).fill(page).flat();
  const watches=[{op:[255,0xc0]},{op:[255,0xc1]},{op:[255,0xc1],ram:[[0,1,1]]}];
  const wire={source:0,target:0,digit:0,mode:"add",field:"ram",index:1,scale:0,bias:0};
  const wires=[{...wire,trigger:1n},{...wire,trigger:2n,mode:"set",scale:keep?0:1,bias:Number(escape)},
    {...wire,trigger:4n}];
  if(erase)wires.push({...wire,trigger:2n,digit:1,mode:"set"});
  if(publish){
    while(watches.length<62)watches.push({op:[255,255]});
    const event={op:[255,publish],ram:[[1,15,6]]};
    watches.push(event,structuredClone(event));
    wires.push({...wire,trigger:tied,bias:7});
  }
  const seed=(lo=14,hi=0)=>({pc:0,flags:0,regs:keep?0x1fd:0x15d,ram:[lo,hi,...Array(14).fill(0)]});
  return {devices:[{rom,watches,publish:publish?tied:0n}],wires,seed,phase,keep,erase,escape,publish};
}
const word=s=>s.ram.reduce((a,b)=>a*16n+BigInt(b),BigInt((s.pc*65536+s.regs)*16+s.flags));
const record=(s,t,m,h,c,hit=0n)=>({states:[structuredClone(s)],elapsed:t,rounds:m,partial:h,counts:c.slice(),hits:[hit]});
function orbit(b,start){
  const s=structuredClone(start),counts=b.wires.map(()=>0n),ticks=[],returns=[],seen=new Map();
  let rounds=0n,part=0n,hit=0n,first,end;
  for(let i=0;;i++){
    assert(i<8192);
    const r=record(s,BigInt(i),rounds,part,counts,hit);
    ticks.push(r);
    if(!part)returns.push(r);
    if(hit){end=r;break}
    if(!part){
      const key=word(s);
      if(seen.has(key)){first=seen.get(key);end=r;break}
      seen.set(key,r);
    }
    const pos=s.pc%16,x=s.regs%16,high=s.regs-x;
    const sign=u=>u>=8?u-16:u;
    const reg=v=>{
      s.regs=high+v;
      s.flags=(s.flags&10)+Number(!v)+4*Number(v>=8);
    };
    let jump=1;
    if(pos===0||pos===8)reg(s.ram[pos>>3]);
    else if(pos===1||pos===9){
      const operand=(s.regs>>(pos===1?4:8))%16;
      if(b.keep)reg(pos===1?x&operand:x^operand);
      else{
        const v=sign(x)+sign(operand);
        s.flags=2*Number(x+operand>=16)+8*Number(v>7||v< -8);
        reg((x+operand)%16);
      }
    }else if(pos===2){
      s.ram[0]=x;
      counts[0]++;
    }else if(pos===3)jump=((s.flags&(b.keep?1:2))?5:1);
    else if(pos===4)jump=-4;
    else if(pos===10){
      counts[1]++;
      if(s.ram[0]%2)counts[2]++;
      s.ram[0]=b.keep?Number(b.escape):x;
      s.ram[1]=b.erase?0:x;
      if(b.erase)counts[3]++;
    }else if(pos===12)jump=b.phase?4:-8;
    else assert.equal(pos,11);
    if(b.publish&&b.devices[0].rom[pos]===b.publish&&s.ram[1]===6){
      hit=tied;
      counts[counts.length-1]++;
      s.ram[0]=(s.ram[0]+7)%16;
    }
    s.pc=(s.pc+256+jump)%256;
    part++;
    if(!(s.pc%16)){rounds++;part=0n}
  }
  function answer(kind,budget){
    const byReturn=kind.startsWith("measure"),wide=kind.endsWith("Big");
    const select=byReturn?returns:ticks,key=byReturn?"rounds":"elapsed",n=BigInt(budget);
    let r;
    if(hit){
      r=n>=BigInt(select.length)?end:select[Number(n)];
    }else{
      const period=end[key]-first[key];
      const q=n<first[key]?0n:(n-first[key])/period;
      const base=select[Number(n-q*period)];
      r={...base,elapsed:base.elapsed+q*(end.elapsed-first.elapsed),
        rounds:base.rounds+q*(end.rounds-first.rounds),
        counts:base.counts.map((v,i)=>v+q*(end.counts[i]-first.counts[i]))};
    }
    return wide?r:{...r,elapsed:Number(r.elapsed),rounds:Number(r.rounds),partial:Number(r.partial),counts:r.counts.map(Number)};
  }
  return {ticks,returns,first,end,answer};
}
module.exports={board,orbit,tied};
