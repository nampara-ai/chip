"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const scalar=require("../../dispatch/web/compiler.js");
const previous=require("../../feedback/web/feedback.js");
const {ring}=require("../../feedback/bench/fixtures.js");
const families=["chain","rank","pairs","triple","visible","refusal"];
const tracks=["tiny","medium","reuse","mixed"];
const clean=x=>JSON.parse(JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v):v));
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
function stream(seed,tag){
  let pos=0;
  return n=>createHash("sha256").update(seed+" "+tag+" "+pos++).digest().readUInt32LE()%n;
}
function shuffle(a,r){
  for(let i=a.length-1;i;i--){
    const j=r(i+1);
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
}
function board(seed,family,index){
  const rnd=stream(seed,family+index),rank=family==="rank";
  const size=family==="pairs"?2:family==="triple"?3:0;
  const width=size===3?6+index*3:[6,8,12,16][index];
  const order=shuffle(Array.from({length:16},(_,i)=>i),rnd).slice(0,width);
  const rom=Array.from({length:256},()=>rnd(256)),watches=[],wires=[];
  const pc=index%2?rnd(256):255-rnd(4),mode=rnd(2)?"add":"xor";
  const k=3+2*rnd(4),mask=size?2*rnd(8):0;
  const start={pc,regs:mask*4096+256+16*k+rnd(16),ram:order.map(()=>rnd(16)),flags:rnd(16)};
  while(start.ram.length<16)start.ram.push(rnd(16));
  for(const [i,d] of order.entries()){
    const last=i===width-1,gated=!rank&&(!i||!!size);
    const feedback=size?(i+1)%size===0:last;
    const codes=[176+d,size?83:rnd(16),gated?17:18,192+d,last?rnd(16):gated?227:211,i?248:251,rnd(16),rnd(16)];
    if(!i&&family==="refusal")codes[1]=226;
    codes.forEach((op,j)=>rom[(pc+8*i+j)&255]=op);
    watches.push({op:[255,192+d]});
    wires.push({source:0,target:0,trigger:1n<<BigInt(i),mode,field:"ram",index:d,
      digit:feedback?order[size?i-size+1:0]:d,scale:feedback?1:0,bias:0});
    if(!size)start.ram[d]=last?rnd(15):15;
  }
  const publish=family==="visible"?1n<<BigInt(width-1):0n;
  return {devices:[{rom,watches,publish}],wires,order,start,width};
}
function arithmetic(b,state,k){
  const base=16n**BigInt(b.width-1),step=BigInt(k),last=b.wires.at(-1),xor=last.mode==="xor";
  let start=0n;
  for(const digit of b.order.toReversed())start=start*16n+BigInt(state.ram[digit]);
  const lower=start%base,high=start/base;
  const table=[],seen=new Map();
  let x=lower,y=high;
  while(!seen.has(x*16n+y)){
    seen.set(x*16n+y,table.length);
    const length=(base-x+step-1n)/step;
    const residue=x+step*length-base;
    y=(y+1n)%16n;
    x=xor?residue^y:(residue+y)%16n;
    table.push({length,jump:x-residue});
  }
  const prefix=seen.get(x*16n+y);
  const cycle=table.slice(prefix);
  const period=cycle.reduce((a,v)=>a+v.length,0n),bonus=cycle.reduce((a,v)=>a+v.jump,0n);
  assert(table.length<=257&&period>0n);
  function boundary(n){
    let rest=n,shift=0n;
    for(let i=0;i<table.length;i++){
      if(i===prefix){
        shift+=bonus*(rest/period);
        rest%=period;
      }
      const {length,jump}=table[i];
      if(rest<length)break;
      rest-=length;
      shift+=jump;
    }
    const progress=step*n+shift,ram=state.ram.slice(),counts=[];
    let place=1n;
    for(const digit of b.order){
      counts.push(place===1n?n:(start%place+progress)/place);
      ram[digit]=Number(((start+progress)/place)%16n);
      place*=16n;
    }
    const clocks=7n*counts.reduce((a,v)=>a+v)-n;
    return {clocks,counts,ram};
  }
  const d=scalar.compile(b.devices,b.wires,"dense");
  return (kind,n)=>{
    const round=kind==="measure";
    let lo=round?BigInt(n):0n,hi=BigInt(n)/6n+1n;
    while(!round&&lo+1n<hi){
      const m=(lo+hi)/2n;
      if(boundary(m).clocks<=BigInt(n))lo=m;else hi=m;
    }
    const prior=boundary(lo?lo-1n:0n),at=boundary(lo),t=round?at.clocks:BigInt(n);
    const span=Number(t-prior.clocks);
    assert(span>=0&&span<=222);
    const tail=d.run([{...state,ram:prior.ram}],span);
    assert(tail.elapsed===span&&Number.isSafeInteger(Number(t)));
    return {states:tail.states,hits:tail.hits,counts:prior.counts.map((v,j)=>Number(v)+tail.counts[j]),elapsed:Number(t)};
  };
}
function endpoint(q){
  const {states,hits,counts,elapsed}=q;
  return {states:states.map(({pc,ram,flags,regs})=>({pc,ram,flags,regs})),hits,counts,elapsed};
}
function traces(seed){
  assert.match(seed,/^[a-f0-9]{64}$/);
  const sets=[],seen=new Set();
  function add(b,family,index,track,hint,known=false){
    const long=track==="long",id=(known?"fixed":"draw")+"."+family+"."+index+"."+track;
    const rng=stream(seed,id);
    const count=({tiny:1,medium:3,reuse:8,mixed:6,long:4})[track];
    const queries=[];
    const p=scalar.compile(b.devices,b.wires,"dense");
    const ref=previous.compile(b.devices,b.wires);
    for(let j=0;j<count;j++){
      const s=structuredClone(b.start);
      const kind=long&&j%2?"measure":"run";
      let n;
      if(long)n=kind==="measure"?2**40:2**48;
      else if(track==="tiny")n=3+rng(121);
      else if(track==="medium")n=8192+rng(24576);
      else if(track==="reuse")n=4096+rng(16384);
      else n=[128,8191,2443,32000,3072,515][j]+rng(211);
      if(j===2)s.ram[b.order.at(-1)]^=5;
      if(track==="mixed"&&j===3)s.ram[b.order[0]]^=9;
      if((track==="mixed"&&j===4||long&&j===3)&&family!=="rank")s.regs+=32;
      let want;
      if(!long)want=endpoint(p.run([s],n));
      if(family==="chain"||family==="rank"){
        const ask=arithmetic(b,s,family==="rank"?1:(s.regs>>4)&15);
        const answer=endpoint(ask(kind,n));
        if(want)assert.deepEqual(answer,want);
        else want=answer;
        if(family==="rank")assert.equal(ref.certificate([s]).method,"renewal");
        else assert.throws(()=>ref.certificate([s]),previous.Refusal);
      }
      queries.push({s,n,kind,want});
    }
    const methods=long?["auto","compiled",...(family==="rank"?["prior"]:[])]:["auto","compiled","dense","prior"];
    sets.push({id,family,track,known,hint:hint?count:0,methods,b,queries});
  }
  for(const width of [8,16]){
    const b=ring(width);
    for(const track of ["tiny","reuse","long"])add(b,"rank",width,track,false,true);
  }
  for(const [f,family] of families.entries()){
    const order=shuffle(tracks.slice(),stream(seed,"track."+family));
    for(let i=0;i<4;i++){
      const b=board(seed,family,i);
      const digest=hash(b.devices[0].rom);
      assert(!seen.has(digest));
      seen.add(digest);
      add(b,family,i,order[i],(i+f)%2);
      if(family==="chain"||family==="rank")add(b,family,i,"long",(i+f)%2);
    }
  }
  return sets;
}
module.exports={traces,endpoint,clean,hash,stream,shuffle};
