"use strict";
const assert=require("node:assert/strict");
const {compile,Refusal}=require("../web/cascade.js");
const {same}=require("../../weighted/tests/deep.js");
const dense=require("../../dispatch/web/compiler.js");
const tally={systems:0,decoded:0,orbits:0,checks:0,shifts:0,tails:0,resets:0,rejections:0,partialFlags:0};
function solve(board,initial){
  const d=dense.compile(board.devices,board.wires,"dense"),states=[],times=[],counts=[],index=new Map();
  let t=0,current=initial,totals=Array(board.wires.length).fill(0);
  while(!index.has(JSON.stringify(current))){
    index.set(JSON.stringify(current),states.length);
    states.push(current);times.push(t);counts.push(totals);
    do{
      const next=d.run([current],1);
      t++;
      current=next.states[0];
      totals=totals.map((v,j)=>v+next.counts[j]);
      assert(t<=1048576);
    }while((current.pc&15)!==(initial.pc&15));
  }
  const start=index.get(JSON.stringify(current)),period=states.length-start,clocks=t-times[start];
  const row=totals.map((x,i)=>BigInt(x-counts[start][i]));
  function at(n){
    const left=n-BigInt(start),q=left<0?0n:left/BigInt(period);
    const j=Number(n-q*BigInt(period));
    return {states:[states[j]],counts:counts[j].map((v,k)=>BigInt(v)+q*row[k]),hits:[0n],elapsed:BigInt(times[j])+BigInt(clocks)*q};
  }
  function time(limit){
    const left=limit-BigInt(times[start]),q=left<0?0n:left/BigInt(clocks);
    const rem=Number(limit-BigInt(clocks)*q);
    const r=d.run([initial],rem);
    return {states:r.states,counts:r.counts.map((v,k)=>BigInt(v)+q*row[k]),hits:[0n],elapsed:limit};
  }
  tally.decoded+=t;
  return {time,at,start,period,clocks,row};
}
for(let id=0;id<48;id++){
  const pc=id*87&255,digit=(id*7+2)&15,other=(digit+3)&15;
  const tile=[176+digit,[17,33,81,49,65,113][id%6],id%3===0?50:83,192+digit,212,247,0,0,
    176+other,[17,33,112,96,128][id%5],83,192+other,0,0,0,0];
  const rom=Array.from({length:256},(_,i)=>tile[(i-pc)&15]);
  const watches=[digit,other].map(k=>({op:[255,192+k]}));
  const wires=[digit,other].map((digit,i)=>({source:0,target:0,digit,field:"reg",index:0,
    mode:["add","set","xor"][id%3],trigger:1n<<BigInt(i),scale:id%2?0:1,bias:id%5===1?7:0}));
  const board={devices:[{rom,watches,publish:0n}],wires};
  const p=compile(board.devices,board.wires);
  for(let j=0;j<3;j++){
    const s={pc,flags:(id+j*3)&15,regs:((id*3+9)&15)*4096+0x700+(2*j+1)*16+j,
      ram:Array.from({length:16},(_,i)=>(i+j+id)&15)};
    const o=solve(board,s),q=p.orbit([s]),b=p.bounds([s]);
    assert.equal(q.prefix,BigInt(o.start));
    assert.equal(q.period,BigInt(o.period));
    assert.equal(q.clocks,BigInt(o.clocks));
    assert.deepEqual(q.counts,o.row);
    assert.equal(q.clocks*b.degree,q.period*b.rate);
    if(q.pcFactor>1n)tally.shifts++;
    if(q.prefix)tally.tails++;
    if(b.local.some(a=>a.events===0)&&b.local.length>1)tally.resets++;
    if(p.certificate([s]).stages.some(a=>a.rows.some(r=>r.keep)))tally.partialFlags++;
    for(const n of [0n,1n,14n,15n,17n,4096n,2n**75n-1n,10n**100n+BigInt(id)]){
      const v=p.measureBig([s],n),w=p.runBig([s],n);
      same(v,o.at(n));same(w,o.time(n));
      const dev=v.elapsed*b.degree-n*b.rate;
      assert(dev>=b.low&&dev<=b.high);
      assert(w.work.bracket<=b.width);
      tally.checks+=2;
    }
    tally.orbits++;
  }
  tally.systems++;
}
const s={pc:0,regs:17,flags:1,ram:Array(16).fill(0)};
function bad(fn,kind){
  assert.throws(fn,kind);
  tally.rejections++;
}
const device={rom:[176,17,192,253],watches:[],publish:0n},p=compile([device],[]);
for(const k of [-1,1.3,NaN,Infinity,1n]){
  bad(()=>p.run([s],k),RangeError);bad(()=>p.measure([s],k),RangeError);
}
bad(()=>p.run([s],2**48+1),RangeError);
bad(()=>p.measure([s],2**40+1),RangeError);
for(const k of [-1n,1,"33",null]){
  bad(()=>p.runBig([s],k),RangeError);bad(()=>p.measureBig([s],k),RangeError);
}
for(const d of [{rom:[0]},{rom:[176,225,253]},{rom:[176,193,254]},
  {rom:[176,21,192,253]},{watches:[{ram:[[1,1,0]]}],publish:1n}]){
  const u=compile([{...device,...d}],[]);
  bad(()=>u.runBig([s],1n),Refusal);bad(()=>u.certificate([s]),Refusal);
  same(u.run([s],512),dense.compile([{...device,...d}],[],"dense").run([s],512));
}
const multi=compile([device,device],[]);
bad(()=>multi.measureBig([s,s],1n),Refusal);
same(multi.run([s,s],512),dense.compile([device,device],[],"dense").run([s,s],512));
assert(tally.shifts&&tally.tails&&tally.resets&&tally.partialFlags);
console.log(JSON.stringify(tally));
