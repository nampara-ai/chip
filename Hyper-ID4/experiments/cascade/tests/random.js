"use strict";
const assert=require("node:assert/strict");
const fast=require("../web/cascade.js");
const legacy=require("../../weighted/web/weighted.js");
const direct=require("../../dispatch/web/compiler.js");
const {same}=require("../../weighted/tests/deep.js");
let rng=7836049;
function pick(n){
  rng=(Math.imul(rng,1664525)+1013904223)>>>0;
  return Math.floor(rng*n/4294967296);
}
function program(id){
  const width=1+pick(5),pc=pick(256),order=Array.from({length:16},(_,j)=>(7*j+id)&15);
  const rom=Array(256).fill(0),watches=[],wires=[];
  for(let i=0;i<width;i++){
    const digit=order[i],first=(1+pick(8))*16+pick(4),second=(1+pick(8))*16+pick(4);
    const row=[176+digit,first,second,192+digit,i+1===width?0:pick(2)?211:227,i?248:251,0,0];
    if(id%4===0)row[1]=17;
    if(i+1<width&&id%3)row[4]=211;
    if(id%9===0)row[1]=pick(256);
    for(let k=0;k<8;k++)rom[(pc+8*i+k)&255]=row[k];
    const check={op:[255,192+digit]};
    if(pick(3)===0)check.ram=[[digit,3,pick(4)]];
    if(pick(4)===0)check.regs=[3,pick(4)];
    watches.push(check);
    for(let j=0;j<1+id%4;j++){
      const field=["reg","ram","pc","flags"][pick(4)];
      wires.push({source:0,target:0,digit,mode:["set","add","xor"][pick(3)],trigger:1n<<BigInt(i),
        scale:pick(256)-128,bias:pick(256)-128,field,
        index:field==="reg"?pick(4):field==="ram"?digit:field==="pc"?pick(2):0});
    }
  }
  const publish=id%7?0n:1n<<BigInt(pick(width));
  return {devices:[{rom,watches,publish}],wires,pc};
}
const totals={calls:0,fast:0,refused:0,hits:0,departures:0,boundaries:0,changed:0};
for(let id=0;id<384;id++){
  const {devices,wires,pc}=program(id),plan=fast.compile(devices,wires,"cascade");
  const a=direct.compile(devices,wires,"dense"),old=legacy.compile(devices,wires,"weighted");
  for(let i=0;i<6;i++){
    const states=[{pc,regs:pick(65536),flags:pick(16),ram:Array.from({length:16},()=>pick(16))}];
    const n=pick(1024),r=pick(40);
    const s=structuredClone(states);
    const q=plan.run(states,n),v=plan.measure(states,r);
    same(q,a.run(states,n));
    same(v,old.measure(states,r));
    assert.deepEqual(states,s);
    totals.calls+=2;
    if(q.work.mode==="cascade"){
      totals.fast+=2;
      const bounds=plan.bounds(states);
      const cert=plan.certificate(states);
      cert.stages[0].rows[0].cost++;
      same(plan.run(states,n),q);
      if(!v.hits[0]){
        const residual=BigInt(v.elapsed)*bounds.degree-bounds.rate*BigInt(r);
        assert(residual>=bounds.low&&residual<=bounds.high);
        totals.boundaries++;
      }
      assert(q.work.bracket<=bounds.width);
      assert.equal(q.work.folded+q.work.steps,q.elapsed);
      const changed=[{...s[0],regs:s[0].regs^15,flags:s[0].flags^15}];
      same(plan.run(changed,n),a.run(changed,n));
      totals.changed++;
    }else totals.refused+=2;
    totals.departures+=q.counts.reduce((x,y)=>x+y,0);
    totals.hits+=Number(!!q.hits[0]);
  }
}
assert(totals.refused&&totals.hits&&totals.fast>totals.calls/2&&totals.boundaries&&totals.departures);
console.log(JSON.stringify(totals));
