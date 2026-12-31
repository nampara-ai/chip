"use strict";
const assert=require("node:assert/strict");
const {compile,Refusal}=require("../web/feedback.js");
const cascade=require("../../cascade/web/cascade.js");
const dense=require("../../dispatch/web/compiler.js");
const {same}=require("../../weighted/tests/deep.js");
const {build,cases}=require("../../weighted/nonlinear/cases.js");
const stats={legacy:0,refusals:0,corruptions:0,snapshots:0,control:0,public:0};
function deny(b,s){
  const p=compile(b.devices,b.wires),x=dense.compile(b.devices,b.wires,"dense");
  assert.throws(()=>p.runBig([s],1000000000000n),Refusal);
  assert.throws(()=>p.measureBig([s],0n),Refusal);
  assert.throws(()=>p.certificate([s]),Refusal);
  for(const n of [0,1,20,987,2048]){
    const q=p.run([s],n);
    same(q,x.run([s],n));
    assert(q.work.feedbackRefusal);
    stats.refusals++;
  }
}
for(const [i,spec] of cases.entries()){
  const b=build(spec,i),s=[b.start];
  const p=compile(b.devices,b.wires),base=cascade.compile(b.devices,b.wires);
  for(const n of [0n,1n,1n<<48n,1n<<64n,10n**90n]){
    for(const k of ["runBig","measureBig"]){
      const q=p[k](s,n);
      assert.deepEqual(q,base[k](s,n));stats.legacy++;
    }
  }
  const bad=structuredClone(b);
  bad.wires.push({...bad.wires[15],scale:1,digit:b.order[0]});
  if(i===4)deny(bad,b.start);
  for(let j=0;j<2;j++){
    const m=structuredClone(bad);
    m.devices[0].rom[b.start.pc]=j?0xe1:0xa4;
    deny(m,b.start);
  }
}
const b=build(cases[5],5),s=[b.start],d=b.devices[0];
b.wires.push({...b.wires[15],scale:1,digit:b.order[0]});
const expected=compile(b.devices,b.wires);
const power=10n**70n,known=expected.runBig(s,power);
assert.equal(expected.orbit(s).ramPeriod,(1n<<64n)-120n);
assert.equal(known.work.method,"renewal");
for(const inherited of [false,true]){
  const hide=o=>inherited?Object.create(o):Object.defineProperties({},Object.fromEntries(
    Object.entries(o).map(([k,value])=>[k,{value,enumerable:false}])));
  const t=structuredClone(b);
  t.devices[0].watches=t.devices[0].watches.map(hide);
  const plan=compile(t.devices.map(hide),t.wires.map(hide));
  t.devices[0].rom.fill(0);
  t.wires.at(-1).bias=11;
  for(let j=0;j<4;j++){
    const cert=plan.certificate(s);
    cert.stages.at(-1).rows[0].out.fill(13);
    cert.stages[0].rows[0].counts.fill(123);
    cert.stages[0].digits[0]=99;
    const q=plan.runBig(s.map(hide),power);
    same(q,known);
    q.states[0].ram.fill(1);q.counts.fill(1n);
    stats.snapshots++;
  }
}
for(let j=0;j<6;j++){
  const z=structuredClone(s);
  z[0].regs^=(j*2)<<4;
  const q=expected.run(z,4017);
  same(q,dense.compile(b.devices,b.wires,"dense").run(z,4017));stats.control++;
}
assert.equal(expected.info().banks,2);
same(expected.runBig(s,power),known);
let reads=0;
const old=structuredClone(d);
old.watches[0]={get op(){reads++;return d.watches[0].op}};
const snap=compile([old],b.wires);
same(snap.runBig(s,power),known);
assert.equal(reads,1);
for(const f of [()=>compile([{...d,publish:0}],b.wires),()=>compile([{...d,watches:[{op:[1]}]}],b.wires),
  ()=>compile(b.devices,[{...b.wires[0],digit:16}]),()=>expected.run(s,2**48+1),()=>expected.measure(s,2**40+1),
  ()=>expected.runBig(s,-1n),()=>expected.runBig(s,1),()=>expected.measureBig(s,0),
  ()=>expected.run([{...b.start,ram:new Array(16)}],99),()=>expected.run([{...b.start,regs:65536}],0)]){
  assert.throws(f,e=>e instanceof TypeError||e instanceof RangeError);
  stats.corruptions++;
}
const trigger=structuredClone(b);
const start=structuredClone(s);
for(let j=0;j<15;j++){
  const a=b.stages[j];
  start[0].ram[a.digit]=a.mask^(a.subtract?a.operand:16-a.operand);
}
const top=b.order[15],root=b.order[0];
trigger.devices[0].watches.push({op:[255,192+top]});
trigger.devices[0].publish=(1n<<16n)|(1n<<15n);
for(const [mode,scale,bias] of [["add",7,3],["set",5,-1],["xor",-1,4],["set",-8,5]]){
  trigger.wires.push({...b.wires[15],digit:root,mode,field:"ram",index:root,scale,bias});
}
const pp=compile(trigger.devices,trigger.wires),dp=dense.compile(trigger.devices,trigger.wires,"dense");
const stop=dp.run(start,256);
assert.equal(stop.hits[0],trigger.devices[0].publish);
for(let t=0;t<=stop.elapsed+2;t++){
  same(pp.run(start,t),dp.run(start,t));stats.public++;
}
same(pp.measure(start,1),stop);
console.log(JSON.stringify(stats));
