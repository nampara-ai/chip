"use strict";
const assert=require("node:assert/strict");
const {compile}=require("../web/steward.js");
const Scope=require("../../weave/app/model.js");
const {same}=require("../../weighted/tests/deep.js");
const reference=require("../../dispatch/web/compiler.js");
const {devices,wires}=Scope.board(),direct=reference.compile(devices,wires,"dense");
const plans=[0,1].map(()=>compile(devices,wires,"auto",{roots:Scope.roots,slots:Scope.slots}));
const stats={samples:0,clocks:0,pulses:0,steward:0,dense:0};
const tape=[];
function play(plan,i,prior){
  const windows=[1,2,3,7,14,15,16,17,31,55,79,128,135,136,137,282,511,512];
  const n=windows[Math.floor(i/124)%windows.length];
  const e=Scope.input(i,["flat","triangle","ramp","square"][i%4],(i*7)%31-15,n,i%11===0);
  const s=structuredClone(prior);
  s.ram[0]=Math.max(0,Math.min(15,s.ram[0]+e.applied));
  if(e.pulse)s.ram[1]^=8;
  const q=plan.measure([s],n);
  assert.equal(q.work.rounds,n);
  assert.equal(q.counts[0],n);
  assert.equal(q.elapsed,5*(n+q.counts[1]));
  assert.equal(q.work.steps+q.work.folded,q.elapsed);
  same(q,direct.run([s],q.elapsed));
  return q;
}
for(const [pass,p] of plans.entries()){
  let state={pc:0,regs:0x110,flags:0,ram:Array(16).fill(0)};
  for(let i=0;i<Scope.capacity;i++){
    const q=play(p,i,state);
    if(pass)assert.deepEqual(q,tape[i]);
    else{
      tape.push(q);
      stats.samples++;stats.clocks+=q.elapsed;stats.pulses+=q.counts[1];stats[q.work.mode]++;
    }
    state=q.states[0];
  }
}
assert(stats.steward&&stats.dense);
console.log(JSON.stringify(stats));
