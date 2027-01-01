"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const Library=require("../web/library.js");
const load=require("../../../build/cadence/cadence.node");
const files=["../web/costs.js","../../foundry/web/cell.js","../../continuity/web/scalar.js","../web/library.js"];
const source=Library.binding(),stats={stale:0,images:0,rows:0,bindingRejections:0};
function rejected(fn,input,message){
  const old=Buffer.from(input);
  assert.throws(()=>fn(input),{code:"CADENCE",message});
  assert.deepEqual(input,old);
  stats.bindingRejections++;
}
function stale(buf){
  rejected(load,buf,"rebuild stale guest tables");
  stats.stale++;
}
let pos=0;
for(const file of files){
  const raw=fs.readFileSync(require.resolve(file)),end=pos+4+raw.length;
  assert.equal(source.readUInt32LE(pos),raw.length);
  assert.deepEqual(source.subarray(pos+4,end),raw);
  for(const i of [pos,pos+4,pos+4+(raw.length>>1),end-1]){
    const altered=Buffer.from(source);
    altered[i]^=1;
    stale(altered);
  }
  pos=end;
}
assert.equal(pos,source.length);
stale(source.subarray(1));
stale(source.subarray(0,-1));
stale(Buffer.concat([source,Buffer.alloc(1)]));
const bytes=Buffer.from(source),kernel=load(bytes),{cost}=Library.load();
stale(bytes);
assert(Object.isFrozen(cost)&&Object.isFrozen(cost.summary)&&cost.summary.every(Object.isFrozen));
const Cadence=require("../web/cadence.js");
const spec=[{period:1,lanes:[{period:2,capacity:1},{period:1000000000,capacity:1}]}];
const plan=Cadence.create(spec,{projection:false}),s=plan.initial(),prior=structuredClone(s);
const edge=2000000n;
const at=plan.advance(s,edge);
assert.equal(at.work.blocks,Number(edge));
assert.equal(at.state.cells[0].shipped[0],edge/2n-1n);
assert.equal(at.state.cells[0].idle,edge/2n+1n);
assert.throws(()=>plan.advance(s,edge+1n),{name:"RangeError",message:"event budget exhausted"});
assert.deepEqual(s,prior);
assert.deepEqual(plan.advance(s,edge),at);
const pair=Cadence.create([...spec,...spec],{projection:false});
assert.equal(pair.advance(pair.initial(),edge/2n).work.blocks,Number(edge));
assert.throws(()=>pair.advance(pair.initial(),edge/2n+1n),{name:"RangeError",message:"event budget exhausted"});
const lazy=["../../foundry/web/factory.js",...files.slice(0,3)];
for(const name of lazy)assert.equal(require.cache[require.resolve(name)],undefined);
const literal=plan.direct(s,57n);
assert(require.cache[require.resolve(lazy[0])]);
const Foundry=require("../../foundry/web/factory.js"),reference=Foundry.create(spec);
assert.deepEqual(literal,reference.direct(s,57n));
assert.deepEqual(plan.images,reference.images);
assert.equal(plan.images,plan.images);
for(const {name,radices} of plan.images){
  const args=radices.map(r=>r-1);
  assert.deepEqual(plan.trace(name,args),reference.trace(name,args));
  assert.throws(()=>plan.trace(name,radices),RangeError);
}
assert.throws(()=>plan.trace("absent",[]),RangeError);
assert.throws(()=>plan.direct(s,1n,{event:"absent",cell:0}),RangeError);
const {library,encode}=require("../web/costs.js");
const bank=library();
assert.deepEqual(cost,bank.cost);
assert.equal(Object.keys(bank.units).length,3+3*16);
const image=encode(bank.cost);
assert.equal(image.length,7+16*16);
assert.deepEqual(bytes.subarray(0,image.length),image);
assert.deepEqual(bytes.subarray(image.length),source.subarray(image.length));
for(const invalid of [-1,0.5,256,NaN])assert.throws(()=>encode({...cost,signal:invalid}),RangeError);
const price={
  signal:()=>cost.signal,
  edge:()=>cost.edge,
  admit:()=>cost.admit,
  dispatch:(_,a)=>cost.dispatch+cost.selected*Number(a[0]&&!a[1]&&a[2]),
  adjust:(_,a)=>cost.adjust+cost.flux*(Number(a[0]+a[1]<a[2])-Number(a[0]+a[1]-a[2]>=16)),
  summary:(k,a)=>cost.summary[k][a[0]]
};
for(const [name,unit] of Object.entries(bank.units)){
  const {kind,value,radices,rows,rom,outputs}=unit.image;
  assert.equal(unit.image,bank.images[name]);
  const start=stats.rows;
  function visit(args){
    if(args.length<radices.length){
      for(let j=0;j<radices[args.length];j++)visit([...args,j]);
      return;
    }
    const trace=unit.trace(args),last=trace.at(-1),clocks=price[kind](value,args);
    assert.equal(trace.length-1,clocks);
    assert.equal(last.pc,rom.length-1);
    assert.deepEqual(unit.lookup(args),{cost:clocks,result:last.ram.slice(8,8+outputs.length)});
    stats.rows++;
  }
  visit([]);
  assert.equal(stats.rows-start,rows);
  stats.images++;
}
assert.equal(stats.rows,8+4+64+16*(16+128+64));
const packet=budget=>{
  const f=new Float64Array(16+16*8);
  f.set([1,1,1,2,0,0,1,0,budget]);
  f.set([1,1,1,0,1],16);
  return Buffer.from(f.buffer);
};
rejected(kernel,packet(1),"event budget exhausted");
rejected(kernel,packet(2).subarray(1),"packet size");
rejected(kernel,packet(2000001),"invalid packet");
const p=packet(2),whole=Cadence.create([{period:1,lanes:[{period:1,capacity:1}]}]);
const two=whole.direct(whole.initial(),2n);
bytes.fill(0);
assert.equal(kernel(p),p);
const result=new Float64Array(p.buffer,p.byteOffset,p.length/8);
assert.deepEqual([...result.slice(8,16)],[1,2,0,Number(two.work.calls),two.work.steps,2,2,2]);
assert.deepEqual([...result.slice(19,23)],[1,1,1,0]);
const limit=BigInt(Foundry.limits.directCalls),ticks=limit*2n/two.work.calls;
const reached=whole.direct(whole.initial(),ticks);
assert.equal(reached.work.calls,limit);
assert.equal(BigInt(reached.work.steps),reached.work.clocks);
assert.throws(()=>whole.direct(whole.initial(),ticks+1n),{name:"RangeError",message:"factory routine budget exhausted"});
console.log(JSON.stringify({...stats,abiBytes:image.length,blockLimit:Number(edge),directCalls:Number(limit)}));
