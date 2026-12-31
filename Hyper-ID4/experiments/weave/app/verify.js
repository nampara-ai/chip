"use strict";
const assert=require("node:assert/strict");
const Scope=require("./model.js");
const sample=(p,mode,drive,turns,pulse)=>p.step({mode,drive,turns,pulse});
const modes=["flat","triangle","ramp","square"];
function checkInput(){
  for(const [mode,points] of [
    ["flat",[8,8,8,8]],["triangle",[-8,0,8,0]],["square",[8,8,-8,-8]],["ramp",[-8,-4,0,4]]
  ])for(let k=0;k<4;k++)
    assert.equal(Scope.input(k*12,mode,8,9).applied,points[k]);
  for(const args of [[-1,"ramp",5,5],[0,"saw",5,5],[1,"flat",16,6],[2,"flat",3,0],
    [1,"ramp",6,513],[1,"ramp",2,2.5],[2,"square",0,4,0]])assert.throws(()=>Scope.input(...args),/Invalid sample/);
}
function evaluate(){
  const p=Scope.create(),fresh=Scope.create();
  let a=0,b=0,shared=0,clocks=0,pulses=0,interior=0,evictions=0,restores=0,inside=0;
  const plans=new Set();
  const windows=[1,2,3,7,14,15,16,17,31,55,79,128,135,136,137,282,511,512];
  for(let i=0;i<Scope.capacity;i++){
    const mode=modes[i%4],drive=(i*7)%31-15,pulse=i%11===0;
    const turns=windows[Math.floor(i/124)%windows.length];
    const v=sample(p,mode,drive,turns,pulse);
    plans.add([mode,drive,turns].join("/"));
    assert.equal(v.old,a);
    a=Math.max(0,Math.min(a+v.event.applied,15));
    if(pulse)b=(b+8)%16;
    assert.equal(v.driven,a);
    let count=0;
    for(let j=0;j<turns;j++){
      a++;
      if(a===16){b=(b+1)%16;a=b;count++}
    }
    const flags=(a===0?3:0)+(a>=8?4:0)+(a===8?8:0);
    assert.deepEqual(v.ram,[a,b,...Array(14).fill(0)]);
    assert.equal(v.flags,flags);
    assert.equal(v.regs,0x110+a);
    assert.equal(v.pulses,count);
    assert.equal(v.elapsed,5*(turns+count));
    assert.equal(!!v.links,!!v.reused);
    assert(v.roots<=Scope.roots&&v.retained<=Scope.slots&&v.roots<=v.retained);
    clocks+=v.elapsed;pulses+=count;shared+=Number(v.reused>0);
    interior+=Number(v.interior&&v.joined);evictions+=v.evicted;restores+=Number(v.restored);
    inside+=Number(v.interior);
  }
  assert.equal(plans.size,4*31*windows.length);
  assert.throws(()=>sample(p,"flat",0,1,false),/full/);
  for(const v of p.tape)Scope.verify(fresh.step(v.event),v);
  for(const [field,value] of Object.entries({shared,clocks,pulses,interior,evicted:evictions,restored:restores})){
    assert.equal(p.totals[field],value,field);
    assert.equal(fresh.totals[field],value);
    assert(value>0);
  }
  assert(inside>interior);
  for(const k of ["host","setup","first","engine","oracle"])assert(Number.isFinite(p.totals[k])&&p.totals[k]>=0);
  let replayFaults=0;
  for(const k of ["pulses","t","elapsed","old","driven","flags","regs","retained","built","evicted","links","reused","roots"]){
    const ref=p.tape.at(-1),row=structuredClone(ref);
    row[k]++;
    assert.throws(()=>Scope.verify(row,ref),/diverged/);replayFaults++;
  }
  for(let i=0;i<16;i++){
    const ref=p.tape.at(-1),row=structuredClone(ref);
    row.ram[i]^=1;
    assert.throws(()=>Scope.verify(row,ref),/diverged/);replayFaults++;
  }
  return {settings:plans.size,samples:p.tape.length,replayed:fresh.tape.length,clocks,pulses,shared,interior,evictions,restores,replayFaults};
}
function mutations(){
  const {devices,wires}=Scope.board(),turns=123;
  const s=[{pc:0,regs:0x110,flags:0,ram:Array(16).fill(0)}];
  const q=require("../web/weave.js").compile(devices,wires,"weave").measure(s,turns);
  const r=require("../../dispatch/web/compiler.js").compile(devices,wires,"dense").run(s,q.elapsed);
  Scope.check(q,r,turns);
  const changes=[x=>x.elapsed--,x=>x.states[0].pc^=1,x=>x.states[0].regs^=1,x=>x.states[0].flags^=1,x=>x.states[0].ram[9]^=1,
    x=>x.counts[0]++,x=>x.counts[1]++,x=>x.hits[0]=1n,x=>x.work.steps++];
  for(const f of changes)for(const i of [0,1]){
    const v=structuredClone([q,r]);
    f(v[i]);
    assert.throws(()=>Scope.check(...v,turns),/mismatch/);
  }
  return changes.length*2;
}
checkInput();
console.log(JSON.stringify({...evaluate(),scalarFaults:mutations()}));
