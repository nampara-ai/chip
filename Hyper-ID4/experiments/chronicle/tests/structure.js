"use strict";
const assert=require("node:assert/strict");
const Dense=require("../../dispatch/web/compiler.js");
const {compile}=require("../web/engine.js");
const {discover}=require("../web/check.js");
const {build}=require("../web/source.js");
const hex="bf11cf90d291f2f9acb01cb11cc0f2f8b2c1b3c2b4c3f2f8b5c4b6c5b7c6f2f8b8c7b9c8bac9f2f8bbcabccbbdccf2f8becda3ce90acf2f811000000000000f8";
const devices=[{rom:Array.from(Buffer.from(hex,"hex")),watches:[],publish:0n}];
const reset=[{pc:0,regs:17,flags:0,ram:Array(16).fill(0)}];
const d=Dense.compile(devices,[],"dense"),law=discover(devices,[],reset);
assert.equal(law.control,15);
const p=compile(devices,[],law),clock=p.describe(reset).clock;
assert.deepEqual([clock.p,clock.d,clock.width,clock.direct],[1023n,16n,15n,true]);
let entries=0,damage=0,wide=0,published=0;
for(let q=0;q<16;q++){
  const s=structuredClone(reset);
  s[0].ram=s[0].ram.map((_,i)=>i===15?q:(i*q+7*i+3*q+3)&15);
  let x=s,n=0;
  for(let t=0;t<=1023;t++){
    if(t){
      x=d.run(x,1).states;
      if(x[0].pc===0)n++;
    }
    const z=p.run(s,t);
    assert.deepEqual(z.states,x);
    assert.equal(z.work.rounds,n);
    if(t)assert.equal(z.work.probes,0);
    assert.equal(Math.floor((16*t+q)/1023),n);
    damage+=Number(Math.floor(16*t/1023)!==n);
    entries++;
  }
}
assert.equal(damage,120);
const period=33520641;
assert.deepEqual(d.run(reset,period).states,reset);
let u=period;
for(let i=2;i<=u;i++)if(u%i===0){
  assert.notDeepEqual(d.run(reset,period/i).states,reset);
  while(u%i===0)u/=i;
}
for(const bits of [65n,128n,512n,1024n]){
  const target=(BigInt(period)<<bits)+BigInt(1023*71);
  for(let i=0;i<64;i++){
    assert.deepEqual(p.runBig(reset,target+BigInt(i)).states,d.run(reset,1023*71+i).states);wide++;
  }
}
for(const cutoff of [1,9,13]){
  const a=build({control:2,entry:253,body:[["copy",3,2],["add",4,3]]},
    {watches:[{ram:[[2,15,cutoff]]},{op:[255,194]}],publish:1n});
  const m=compile(a.devices,[],a.proof),v=Dense.compile(a.devices,[],"dense");
  const at=m.describe(a.start).first;
  for(let i=0;i<=Number(at)+1;i++){
    const x=m.run(a.start,i),y=v.run(a.start,i);
    assert.deepEqual(x.states,y.states);assert.equal(x.elapsed,y.elapsed);
    assert.deepEqual(x.hits,y.hits);published++;
  }
  assert.equal(m.measureBig(a.start,1n<<95n).elapsed,at);
  assert.equal(m.runBig(a.start,at).status,"published");
}
const store=(rom,publish)=>Dense.compile([{rom,publish,watches:[{op:[255,192]}]}],[],"dense");
const s=[{...reset[0],regs:1}];
for(const t of [1,2]){
  const a=store([192,193],0n).run(s,t),b=store([193,192],0n).run(s,t);
  if(t===1)assert.notDeepEqual(a.states,b.states);else assert.deepEqual(a.states,b.states);
}
assert.equal(store([192,193],1n).run(s,2).elapsed,1);
assert.equal(store([193,192],1n).run(s,2).elapsed,2);
console.log(JSON.stringify({entries,damage,period,wide,published}));
