"use strict";
const assert=require("node:assert/strict");
const dense=require("../../dispatch/web/compiler.js");
const shape=[2,2,2,2,2,2,2,2];
const specs=[
  ["gain",5,2,"add",8,8,shape,251],
  ["toggle",13,4,"xor",8,12,shape,127],
  ["copy",7,0,"store",1,0,shape,37],
  ["triple",5,2,"add",8,8,[3,2,2,2,2,2,3],198],
  ["visible",5,2,"add",8,8,shape,92,7]
];
const targets=[["measure",2**12],["run",2**16+1],["measure",2**40],["run",2**48]];
function build(spec,index){
  const [name,k,mask,mode,scale,bias,lengths,pc,pause]=spec;
  const order=Array.from({length:16},(_,i)=>(i*(3+2*index)+7+index)&15);
  const rom=Array(256).fill(0),watches=[],wires=[],start={pc,regs:mask*4096+0x600+k*16+14,flags:9,ram:[]};
  const blocks=[];
  let a=0;
  for(const len of lengths){
    const b=a+len-1;
    blocks.push({a,b});
    for(let i=a;i<=b;i++){
      const d=order[i],owner=order[a],copy=i===b&&mode==="store";
      const code=copy?[0xb0+d,0x11,0xc0+d,0xc0+owner]:[0xb0+d,0x53,0x11,0xc0+d];
      code.push(i===15?0:0xe3,i?0xf8:0xfb,0,0);
      for(const [j,op] of code.entries())rom[(pc+i*8+j)&255]=op;
      start.ram[d]=[2,9,4][i-a];
      watches.push({op:[255,0xc0+d]});
      const feedback=i===b&&!copy;
      wires.push({source:0,target:0,trigger:1n<<BigInt(i),field:"ram",index:d,
        digit:feedback?owner:d,mode:feedback?mode:"xor",scale:feedback?scale:0,bias:feedback?bias:0});
    }
    a+=len;
  }
  assert.equal(a,16);
  const publish=pause===undefined?0n:1n<<BigInt(pause);
  return {name,k,mask,mode,scale,bias,blocks,pause,order,start,wires,devices:[{rom,watches,publish}]};
}
function local(b,len){
  const size=16**len,powers=[];
  function layer(){
    return {out:new Uint16Array(size),counts:Array.from({length:len+1},()=>new Float64Array(size))};
  }
  const first=layer();
  for(let s=0;s<size;s++){
    let packed=s;
    for(let j=0;j<=len;j++){
      first.counts[j][s]=1;
      if(j===len)break;
      const shift=4*j,sum=(((s>>shift)&15)^b.mask)+b.k;
      packed=(packed&~(15<<shift))|((sum&15)<<shift);
      if(j+1===len){
        const y=b.scale*(sum&15)+b.bias;
        const prev=packed&15;
        const next=b.mode==="store"?y:b.mode==="add"?prev+y:prev^y;
        packed=(packed&~15)|(next&15);
      }
      if(sum<16)break;
    }
    first.out[s]=packed;
  }
  powers.push(first);
  for(let bit=1;bit<46;bit++){
    const last=powers.at(-1),level=layer();
    for(let s=0;s<size;s++){
      const u=last.out[s];
      level.out[s]=last.out[u];
      for(let j=0;j<=len;j++)level.counts[j][s]=last.counts[j][s]+last.counts[j][u];
    }
    powers.push(level);
  }
  function jump(s,n){
    const totals=Array(len+1).fill(0);
    for(let bit=0;n>0;bit++,n=Math.floor(n/2)){
      if(n%2===0)continue;
      const q=powers[bit];
      for(let j=0;j<=len;j++)totals[j]+=q.counts[j][s];
      s=q.out[s];
    }
    return {s,feed:totals.pop(),totals};
  }
  function period(s){
    const seen=new Map();
    let feeds=0,flips=0;
    while(!seen.has(s)){
      seen.set(s,[seen.size,feeds,flips]);
      const q=jump(s,1);
      if((((s&15)^b.mask)+b.k)%16!==(q.s&15))flips++;
      feeds+=q.feed;s=q.s;
    }
    const [prefix,prev,back]=seen.get(s);
    return {prefix,length:seen.size-prefix,feeds:feeds-prev,flips:flips-back};
  }
  return {jump,period};
}
function oracle(b){
  const tables=new Map();
  for(const {a,b:last} of b.blocks){
    const len=last-a+1;
    if(!tables.has(len))tables.set(len,local(b,len));
  }
  const plan=dense.compile(b.devices,b.wires,"dense");
  return function forState(input){
    const blocks=b.blocks.map(({a,b:last})=>{
      const loc=tables.get(last-a+1);
      let seed=0;
      for(let j=last;j>=a;j--)seed=seed*16+input.ram[b.order[j]];
      return {a,last,seed,loc};
    });
    function boundary(rounds){
      let n=rounds,clocks=0;
      const counts=Array(16).fill(0),ram=input.ram.slice();
      for(const {a,last,seed,loc} of blocks){
        const {s,feed,totals}=loc.jump(seed,n);
        for(let i=a;i<=last;i++){
          counts[i]=totals[i-a];
          clocks+=(i?7:6)*counts[i];
          ram[b.order[i]]=(s>>(4*(i-a)))&15;
        }
        if(b.mode==="store")counts[a]+=counts[last];
        n=feed;
      }
      assert(Number.isSafeInteger(clocks));
      return {clocks,counts,ram};
    }
    function ask(kind,t){
      const round=kind==="measure";
      let low=0,high=(round?t:Math.floor(t/6))+1;
      while(low+1<high){
        const mid=Math.floor((low+high)/2),q=boundary(mid);
        if((round||q.clocks<=t)&&!q.counts[b.pause])low=mid;
        else high=mid;
      }
      const pre=boundary(Math.max(0,low-1)),at=boundary(low);
      const extra=round?(low===t?0:111):Math.min(111,t-at.clocks);
      const tail=plan.run([{...input,ram:pre.ram}],at.clocks-pre.clocks+extra);
      const elapsed=pre.clocks+tail.elapsed;
      if(!tail.hits[0])assert.equal(round?low:elapsed,t);
      const counts=tail.counts.map((n,i)=>n+pre.counts[i]),partial=elapsed-at.clocks;
      assert.equal(tail.states[0].pc===input.pc,!partial);
      return {states:tail.states,counts,hits:tail.hits,elapsed,rounds:low,partial};
    }
    return {ask,periods:blocks.map(({loc,seed})=>loc.period(seed))};
  };
}
function fixture(spec,i){
  const b=build(spec,i),make=oracle(b);
  const inputs=Array.from({length:5},()=>structuredClone(b.start));
  inputs[2].ram[b.order[15]]^=9;
  inputs[3].ram[b.order[0]]^=11;
  inputs[4].regs+=32;
  const queries=inputs.slice(0,4).map(make),periods=queries[0].periods;
  queries.push(oracle({...b,k:b.k+2})(inputs[4]));
  assert(periods.every(p=>p.flips&&p.feeds));
  const data=targets.map(([kind,t],k)=>({
    id:b.name+"."+k,kind,t,k,
    answers:queries.map(ref=>ref.ask(kind,t))
  }));
  for(const {answers} of data.slice(2))for(const q of answers){
    if(b.pause===undefined)assert.ok(q.counts[15]>0);
    else assert.equal(q.hits[0],b.devices[0].publish);
  }
  return {b,inputs,periods,data};
}

function ring(width){
  const pc=width===8?231:43;
  const order=Array.from({length:width},(_,i)=>(5*i+11)&15);
  const rom=Array(256).fill(0),watches=[],wires=[];
  const start={pc,regs:0xa91e,flags:12,ram:Array.from({length:16},(_,i)=>(3*i+1)&15)};
  for(const [i,d] of order.entries()){
    const terminal=i===width-1;
    const code=[0xb0+d,0,0x11,0xc0+d,terminal?0:0xd3,i?0xf8:0xfb,0,0];
    for(const [j,op] of code.entries())rom[(pc+i*8+j)&255]=op;
    start.ram[d]=terminal?5:15;
    watches.push({op:[255,0xc0+d]});
    wires.push({source:0,target:0,trigger:1n<<BigInt(i),field:"ram",index:d,
      digit:terminal?order[0]:d,mode:"xor",scale:terminal?1:0,bias:0});
  }
  return {name:"ring"+width,mode:"ring",width,order,start,devices:[{rom,watches,publish:0n}],wires};
}
function closed(b,input){
  const {width,order}=b;
  const base=16n**BigInt(width-1),period=16n*base-120n;
  const k=(input.regs>>4)&15,inv=Array.from({length:16},(_,i)=>i).find(i=>i*k%16===1);
  assert.ok(inv);
  let initial=0n;
  for(const d of order.toReversed())initial=16n*initial+BigInt(input.ram[d]*inv%16);
  const first=base-initial%base,top=initial/base;
  function boundary(n){
    let t=0n;
    if(n>=first){
      t=1n+16n*((n-first)/period);
      let extra=(n-first)%period;
      for(let j=1n;j<16n;j++){
        const gap=base-(top+j)%16n;
        if(extra<gap)break;
        extra-=gap;
        t++;
      }
    }
    let adjusted=n+120n*(t/16n);
    for(let j=1n;j<=t%16n;j++)adjusted+=(top+j)%16n;
    const counts=[],ram=input.ram.slice();
    let place=1n;
    for(const d of order){
      counts.push(place===1n?n:(initial%place+adjusted)/place);
      ram[d]=Number((initial+adjusted)/place%16n)*k%16;
      place*=16n;
    }
    assert.equal(counts.at(-1),t);
    const clocks=7n*counts.reduce((a,c)=>a+c)-n;
    return {clocks,counts,ram};
  }
  const scalar=dense.compile(b.devices,b.wires,"dense");
  function ask(kind,t,wide=false){
    let low=BigInt(t);
    if(kind==="run"){
      low=0n;
      let high=BigInt(t)/6n+1n;
      while(low+1n<high){
        const mid=(low+high)/2n;
        if(boundary(mid).clocks<=BigInt(t))low=mid;
        else high=mid;
      }
    }
    const prev=boundary(low?low-1n:0n);
    const at=boundary(low),time=kind==="run"?BigInt(t):at.clocks;
    const span=time-prev.clocks;
    assert(span>=0n&&span<=222n);
    const tail=scalar.run([{...input,ram:prev.ram}],Number(span));
    assert.equal(tail.elapsed,Number(span));
    const numeric=n=>{
      if(wide)return n;
      assert.equal(BigInt(Number(n)),n);
      assert(Number.isSafeInteger(Number(n)));
      return Number(n);
    };
    return {states:tail.states,counts:prev.counts.map((v,j)=>numeric(v+BigInt(tail.counts[j]))),
      hits:tail.hits,elapsed:numeric(time),rounds:numeric(low),partial:numeric(time-at.clocks)};
  }
  return {ask,period,first,boundary};
}
function renewalFixture(width){
  const b=ring(width),inputs=Array.from({length:5},()=>structuredClone(b.start));
  inputs[2].ram[b.order.at(-1)]^=9;
  inputs[3].ram[b.order[0]]^=11;
  inputs[4].regs+=32;
  const queries=inputs.map(s=>closed(b,s));
  const data=targets.map(([kind,t],k)=>({id:b.name+"."+k,kind,t,k,answers:queries.map(q=>q.ask(kind,t))}));
  return {b,inputs,data};
}
function fixtures(){
  return [...specs.map((spec,index)=>fixture(spec,index)),renewalFixture(8),renewalFixture(16)];
}
module.exports={fixtures,targets,closed,ring};
