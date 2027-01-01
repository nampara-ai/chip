"use strict";
const assert=require("node:assert/strict");
const {compile,Refusal}=require("../web/continuity.js");
const old=require("../../prism/web/prism.js");
const dispatch=require("../../dispatch/web/compiler.js");
const stages=require("../../confluence/web/stages.js");
const scalar=require("../web/scalar.js");
const {cycle}=require("../web/search.js");
const {same}=require("../../weighted/tests/deep.js");
const state=(regs=16)=>[{pc:0,regs,flags:0,ram:Array(16).fill(0)}];
const devices=(rom,watches=[],publish=0n)=>[{rom,watches,publish}];
const twin=[0,17,210,254],slow=devices(twin),s=state();
const prefix=old.compile(slow,[]).measure(s,1);
assert.equal(prefix.elapsed,256);assert.equal(prefix.work.rounds,0);assert.equal(prefix.work.cuts,1);
for(const m of ["auto","compiled","scalar"]){
  const p=compile(slow,[],m);
  const q=p.measure(s,1),r=p.measureBig(s,1n);
  assert.deepEqual(q.states,r.states);
  assert.equal(q.elapsed,300);assert.equal(r.elapsed,300n);
  assert.equal(q.work.rounds,1);assert.equal(r.work.rounds,1n);
  assert.equal(q.work.partial,0);assert.equal(q.complete,true);assert.equal(q.status,"deadline");
  same(q,dispatch.compile(slow,[],"dense").run(s,300));
}
const huge=(1n<<110n)+103n;
const a=compile(slow,[]).measureBig(s,huge);
assert.equal(a.elapsed,huge*300n);
assert.equal(a.work.rounds,huge);
const blocked=devices([0,240]);
assert.throws(()=>compile(blocked,[]).measure(s,1),Refusal);
const counter=devices([176,17,192,253],[{}]);
const once=devices([176,17,192,253],[{}],1n);
const never=compile(counter,[],"prism"),now=compile(once,[],"prism",{limit:1});
assert.equal(never.certificate(s).halt,false);
assert.equal(now.certificate(s).halt,true);
const n=now.runBig(s,huge);
assert.equal(n.elapsed,1n);assert.equal(now.info().retained,0);assert.equal(n.status,"published");
assert.equal(compile(counter,[],"prism",{limit:1}).runBig(s,0n).elapsed,0n);
assert.throws(()=>compile(once,[],"segments").run(s,55),Refusal);
for(const code of [[22,255],[22,161,192,253]]){
  const u=state(256),d=devices(code),p=compile(d,[]);
  const ref=dispatch.compile(d,[],"dense").run(u,300000);
  for(const v of [p.run(u,300000),p.measure(u,300000/code.length)]){
    assert.equal(v.work.steps+v.work.folded,v.elapsed);
    same(v,ref);
  }
  const pair=compile(d.concat(d),[]).run(u.concat(u),1);
  assert.equal(pair.work.deviceTicks,2);
  assert.deepEqual(pair.states,dispatch.compile(d.concat(d),[],"dense").run(u.concat(u),1).states);
}
const quiet=devices([176,172,144,172,252]),init=state(0);
init[0].ram.fill(3);
const p=compile(quiet,[]),r=p.runBig(init,huge);
for(let j=1n;j<5n;j++){
  const cut=p.runBig(init,j);
  const cont=compile(quiet,[]).runBig(cut.states,huge-j);
  assert.deepEqual(cont.states,r.states);
}
let orbits=0;
for(const d of [slow,devices([0,176,17,192,253],[{op:[255,192]}]),counter,devices([0,0,240])]){
  const wires=d[0].watches.length?[{source:0,target:0,mode:"add",trigger:1n,digit:0,field:"ram",index:0,scale:0,bias:0}]:[];
  const board=stages.prepare(d,wires),r=scalar.create(board);
  for(const ticks of [0,1,2,3,4,5,10,16,32,63,127,128,256,510,10000,10001,123456]){
    const q=cycle(board,r,s[0],BigInt(ticks),false,4096);
    const v=r(structuredClone(s[0]),ticks,false,BigInt,0);
    same(q,v);
    assert.equal(q.work.rounds,v.work.rounds);assert.equal(q.work.partial,v.work.partial);
    orbits++;
  }
}
const q=compile(devices([0,0,240]),[],"segments");
assert.equal(q.runBig(s,huge).states[0].pc,2);
assert.throws(()=>q.measure(s,1),Refusal);
assert.throws(()=>p.run(s,1n),RangeError);assert.throws(()=>p.runBig(s,1),RangeError);
console.log(JSON.stringify({directOrbitChecks:orbits,untruncated:true}));
let precision=0;
for(let extra=0;extra<=6;extra++){
  const rom=[145,172,144,19,210,254,23,210,251,27,210,248,...Array(extra).fill(0),255-extra];
  const d=devices(rom,[{}]),initial=state(4096);
  initial[0].pc=12;initial[0].flags=3;
  const wires=[{source:0,target:0,mode:"add",trigger:1n,digit:0,field:"ram",index:0,scale:0,bias:0}];
  const plan=compile(d,wires),dense=dispatch.compile(d,wires,"dense");
  const period=3*16**3+2*16**2+2*16+1+extra;
  const lap=dense.run(initial,period);
  assert.deepEqual(lap.states,initial);
  assert.deepEqual(lap.counts,[period]);
  assert.notEqual(dense.run(initial,period-1).states[0].pc,12);
  const last=BigInt(Number.MAX_SAFE_INTEGER)/BigInt(period);
  for(const n of [last,last+1n,...Array.from({length:8},(_,i)=>(1n<<40n)-BigInt(i))]){
    const t=n*BigInt(period),wide=plan.measureBig(initial,n);
    assert.equal(wide.elapsed,t);
    assert.equal(wide.work.rounds,n);
    assert.equal(wide.work.steps+wide.work.folded,t);
    assert.deepEqual(wide.counts,[t]);
    assert.deepEqual(wide.states,initial);
    if(n===last){
      const result=plan.measure(initial,Number(n));
      assert.equal(BigInt(result.elapsed),t);
      assert.deepEqual(result.counts,[Number(t)]);
    }else assert.throws(()=>plan.measure(initial,Number(n)),e=>e instanceof Refusal&&/measureBig/.test(e.message));
    precision++;
  }
}
console.log(JSON.stringify({precision}));
