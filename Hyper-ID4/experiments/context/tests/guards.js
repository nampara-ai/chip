"use strict";
const assert=require("node:assert/strict");
const {compile,Refusal}=require("../web/context.js");
const {example,grid}=require("../train/fit.js");
const {same}=require("../../weighted/tests/deep.js");
const prior=require("../../feedback/web/feedback.js");
const stats={equivalent:0,snapshots:0,public:0,guards:0,decisions:0};
const plan=(b,k,options)=>compile(b.devices,b.wires,k,options);
function check(got,want){
  same(got,want);
  assert.equal(got.elapsed,got.work.steps+got.work.folded+got.work.compiled);
  stats.equivalent++;
}
for(const args of grid()){
  const b=example(...args),s=[b.start];
  const p=plan(b,"auto"),d=plan(b,"dense"),q=plan(b,"compiled");
  for(const n of [0,1,11,256,4097,25317]){
    const r=d.run(s,n);
    check(p.run(s,n),r);
    check(q.run(s,n),r);
  }
  for(const n of [0,1,13,513]){
    const r=d.measure(s,n);
    check(p.measure(s,n),r);
    check(q.measure(s,n),r);
  }
  if(args.length>2)continue;
  const s2=structuredClone(s);
  s2[0].ram.reverse();
  const x=plan(b,"context");
  for(const y of [s,s2,s])for(const kind of ["runBig","measureBig"]){
    const n=10n**130n+83n;
    const r=x[kind](y,n);
    check(q[kind](y,n),r);
    check(p[kind](y,n),r);
    if(args[1]===1)assert.equal(q.info().method,"rank");
    else assert.throws(()=>plan(b,"rank")[kind](y,n),Refusal);
  }
}
const b=example(8,7),s=[b.start],power=10n**82n;
const expected=plan(b,"context"),known=expected.runBig(s,power);
assert.throws(()=>prior.compile(b.devices,b.wires).certificate(s),prior.Refusal);
for(const inherited of [false,true]){
  const hide=o=>inherited?Object.create(o):Object.defineProperties({},Object.fromEntries(
    Object.entries(o).map(([k,value])=>[k,{value,enumerable:false}])));
  const t=structuredClone(b);
  t.devices[0].watches=t.devices[0].watches.map(hide);
  const p=compile(t.devices.map(hide),t.wires.map(hide));
  t.devices[0].rom.fill(0);
  t.wires.at(-1).bias=11;
  for(let j=0;j<4;j++){
    const c=p.certificate(s);
    c.stages.at(-1).rows[0].out.fill(13);
    c.stages[1].contexts[0].fill(6);
    c.stages[0].rows[0].counts.fill(123);
    c.stages[0].digits[0]=99;
    const q=p.runBig(s.map(hide),power);
    check(q,known);
    q.states[0].ram.fill(1);q.counts.fill(1n);
    stats.snapshots++;
  }
}
for(let j=0;j<6;j++){
  const z=structuredClone(s);
  z[0].regs^=(j*2)<<4;
  check(expected.run(z,4017),plan(b,"dense").run(z,4017));
}
assert.equal(expected.info().banks,2);
check(expected.runBig(s,power),known);
const [d]=b.devices;
for(const f of [()=>compile([{...d,publish:0}],b.wires),()=>compile([{...d,watches:[{op:[1]}]}],b.wires),
  ()=>compile(b.devices,[{...b.wires[0],digit:16}]),()=>expected.run(s,2**48+1),()=>expected.measure(s,2**40+1),
  ()=>expected.runBig(s,-1n),()=>expected.runBig(s,1),()=>expected.measureBig(s,0),
  ()=>expected.run([{...b.start,ram:new Array(16)}],99),()=>expected.run([{...b.start,regs:65536}],0),
  ()=>plan(b,"auto",{uses:-1}),()=>plan(b,"auto",{uses:0.01})]){
  assert.throws(f,e=>e instanceof TypeError||e instanceof RangeError);
  stats.guards++;
}
const reasons=["ambiguous first access","ambiguous first access","no local input","incoming flag dependency",
  "untraced RAM dependency","untraced RAM dependency","handoff budget"];
for(const [id,change] of [
  b=>b.devices[0].rom[b.start.pc]=0xe2,
  b=>b.devices[0].rom[b.start.pc]=0xa4,
  b=>b.devices[0].rom[b.start.pc]=0xf0,
  b=>b.devices[0].rom[b.start.pc+1]=0xb0+((b.wires[0].digit+2)&15),
  b=>b.devices[0].watches[0].ram=[[b.wires[1].digit,1,1]],
  b=>b.wires[0]={...b.wires[0],field:"ram",index:b.wires[1].digit,scale:3},
  b=>{b.devices[0].rom[b.start.pc+9]=17;b.devices[0].rom[b.start.pc+12]=0xe3}].entries()){
  const t=example(8,7);
  assert.equal(plan(t,"context").certificate([t.start]).peak,7);
  change(t);
  assert.throws(()=>plan(t,"context").certificate([t.start]),e=>e instanceof Refusal&&e.message===reasons[id]);
  const p=plan(t,"compiled"),z=plan(t,"dense");
  for(const n of [0,19,341,4192]){
    check(p.run([t.start],n),z.run([t.start],n));
    check(p.measure([t.start],n),z.measure([t.start],n));
  }
  stats.guards++;
}
const visible=structuredClone(b);
visible.devices[0].publish=128n;
const input=structuredClone(s);
input[0].ram.fill(15);
const pc=plan(visible,"context"),pd=plan(visible,"dense"),pa=plan(visible);
const hit=pd.run(input,256);
assert.equal(hit.hits[0],128n);
for(let t=0;t<=hit.elapsed+1;t++){
  check(pc.run(input,t),pd.run(input,t));
  stats.public++;
}
const peek=pa.run(input,2**48);
assert.equal(peek.work.selection.reason,"preview");
assert.equal(pa.info().builds,0);
check(peek,hit);
input[0].ram.fill(1);
const long=pa.run(input,2**48);
assert.equal(long.work.selection.probeSteps,256);
check(long,pc.run(input,2**48));
const a=plan(b);
const {price,marginal}=a.run(s,1).work.selection;
const n=Math.floor(price/4)+marginal;
assert(n>marginal);
const rent=n-marginal;
const amount=Math.ceil(price/rent);
const z=plan(b,"dense").run(s,n);
for(let i=1;i<=amount+2;i++){
  const q=a.run(s,n);
  check(q,z);
  assert.equal(q.work.selection.decision,i<amount?"dense":"compiled");
  assert.equal(a.info().builds,Number(i>=amount));
  stats.decisions++;
}
assert.equal(a.run(s,1).work.selection.decision,"dense");
const prepaid=plan(b,"auto",{uses:amount});
assert.equal(prepaid.run(s,n).work.selection.decision,"compiled");
for(const hint of [0,1,Number.MAX_SAFE_INTEGER]){
  const p=plan(b,"auto",{uses:hint});
  for(const k of [0,1,marginal-1,marginal]){
    assert.equal(p.run(s,k).work.selection.decision,"dense");
    stats.decisions++;
  }
}
console.log(JSON.stringify(stats));
