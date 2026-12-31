"use strict";
const assert=require("node:assert/strict");
const d=require("../../dispatch/web/compiler.js");
const f=require("../web/cascade.js");
let seed=87314321;
const rnd=k=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32*k)|0, choose=a=>a[rnd(a.length)];
const stats={accepted:0,refused:0,early:0,whole:0,observed:0,transient:0,cycles:0,wide:0,clocks:0,replies:0,partialFlag:0};
const get=(x,t,co,h)=>({states:[x],elapsed:t,counts:co,hits:h});
function equal(q,a){
 const got={states:q.states,elapsed:q.elapsed,counts:q.counts,hits:q.hits};
 assert.deepEqual(got,a);
 stats.replies++;
}
function test(id){
 const entry=rnd(256),width=1+rnd(3);
 const rom=Array.from({length:256},()=>rnd(256));
 const wires=[],watches=[];
 const ord=Array.from({length:width},(_,i)=>(5*i+id)&15);
 const a=ord[rnd(width)];
 for(let j=0;j<width;j++){
  const k=ord[j],extra=choose([0,0,0,51,65,82,96,0x70,0x80,0xa0]);
  const gate=extra===0x70||extra===0x80?choose([211,227]):211;
  const op=choose([17,33,18,34,19,35,97,113,129]);
  const row=[176+k,210,op,extra,192+k,j+1===width?0:gate,j?248:250,0];
  for(let z=0;z<8;z++)rom[(entry+j*8+z)&255]=row[z];
  for(let z=0;z<3;z++){
    const w={op:[255,192+k]};
    if(rnd(2))w.regs=[rnd(16),rnd(16)];
    if(rnd(2))w.ram=[[k,rnd(16),rnd(16)],[k,rnd(16),rnd(16)]];
    if(rnd(2))w.flags=[rnd(2)?1:5,rnd(256)];
    if(rnd(2))w.pc=[255,(entry+j*8+5)&255];
    if(z===0)watches.push({op:w.op});
    else watches.push(w);
    const field=choose(["reg","ram","pc"]);
    wires.push({source:0,target:0,trigger:1n<<BigInt(watches.length-1),mode:choose(["set","add","xor"]),field,
      index:field==="reg"?rnd(4):field==="ram"?k:rnd(2),digit:k,scale:rnd(7)?0:rnd(256)-128,bias:rnd(5)?0:rnd(256)-128});
  }
 }
 while(watches.length<63)watches.push({op:[255,193+a]});
 const publicWatch=choose([{op:[255,192+a],regs:[15,rnd(16)]},{pc:[255,entry],flags:[5,rnd(16)]},{op:[255,176+a],flags:[1,1]},{op:[255,192+a],ram:[[a,11,rnd(16)]]},{op:[255,192+a],flags:[15,rnd(16)]}]);
 watches.push(publicWatch);
 const dev=[{rom,publish:rnd(4)?1n<<63n:0n,watches}];
 const s={pc:entry,regs:rnd(65536),ram:Array.from({length:16},()=>rnd(16)),flags:rnd(16)};
 const p=f.compile(dev,wires),m=d.compile(dev,wires,"dense");
 const prefix=p.measure([s],1);
 if(prefix.work.mode!=="cascade"){stats.refused++;return;}
 stats.accepted++;
 const b=p.bounds([s]),o=p.orbit([s]),c=p.certificate([s]);
 if(c.stages.some(t=>t.rows.some(u=>u.keep)))stats.partialFlag++;
 let state=s,elapsed=0,co=Array(wires.length).fill(0),hit=0n;
 const ledger=[],keys=new Map();
 for(let n=0;n<8193;n++){
   const k=JSON.stringify([state.pc,state.regs,state.flags,state.ram]);
   if(keys.has(k)){
      const start=keys.get(k);
      assert.equal(o.firstPublicRound,null);
      assert.equal(Number(o.prefix),start);
      assert.equal(Number(o.period),n-start);
      assert.equal(Number(o.clocks),elapsed-ledger[start].elapsed);
      if(start)stats.transient++;
      stats.cycles++;
      const huge=(1n<<512n)+BigInt(rnd(999999));
      const t=BigInt(ledger[start].elapsed),period=BigInt(n-start);
      const copies=(huge-BigInt(start))/period;
      const j=Number(huge-copies*period);
      const expectedTime=copies*o.clocks+BigInt(ledger[j].elapsed);
      const expectedCo=ledger[j].co.map((v,z)=>BigInt(v)+copies*BigInt(co[z]-ledger[start].co[z]));
      const expected=get(ledger[j].state,expectedTime,expectedCo,[0n]);
      equal(p.measureBig([s],huge),expected);
      equal(p.runBig([s],expectedTime),expected);
      const delta=m.run([ledger[j].state],1);
      equal(p.runBig([s],expectedTime+1n),get(delta.states[0],expectedTime+1n,expectedCo.map((x,y)=>x+BigInt(delta.counts[y])),delta.hits));
      stats.wide+=3;
      return;
   }
   keys.set(k,n); ledger.push({state,elapsed,co});
   do{
      const q=m.run([state],1);
      state=q.states[0];co=co.map((x,j)=>x+q.counts[j]);elapsed++;
      hit=q.hits[0];
      stats.clocks++;
   }while(!hit&&state.pc!==entry);
   if(n<5||rnd(8)===0||hit){
     const expected=get(state,elapsed,co,[hit]);
     equal(p.measure([s],n+1),expected);
     equal(p.run([s],elapsed),expected);
     if(!hit){
       const r=BigInt(elapsed)*b.degree-b.rate*BigInt(n+1);
       assert(r>=b.low&&r<=b.high);
     }
   }
   if(hit){
      stats.observed++;
      if(state.pc===entry)stats.whole++;else stats.early++;
      assert.equal(o.firstPublicRound,BigInt(n+1));
      assert.equal(b.firstPublicRound,BigInt(n+1));
      const expected=get(state,BigInt(elapsed),co.map(BigInt),[hit]);
      equal(p.measureBig([s],1n<<512n),expected);
      equal(p.runBig([s],1n<<512n),expected);
      stats.wide+=2;
      return;
   }
 }
 throw Error("trajectory bound");
}
for(let i=0;i<3500;i++){try{test(i)}catch(e){console.log("failed",i,stats);throw e}}
console.log(stats);
