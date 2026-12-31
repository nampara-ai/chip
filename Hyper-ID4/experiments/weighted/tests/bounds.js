"use strict";
const assert=require("node:assert/strict");
const engines=[require("../web/weighted.js"),require("../challenger/selector.js")];
const device={rom:[0],watches:[],publish:0n};
const s={pc:251,regs:0xfedc,flags:13,ram:Array.from({length:16},(_,i)=>i)};
let checks=0,rejected=0;
function bad(fn){
  assert.throws(fn);
  rejected++;
}
for(const {compile} of engines){
  for(const size of [1,2,7,16,17,31,256]){
    const n=Math.min(2**48,Math.floor(Number.MAX_SAFE_INTEGER/(2*size)));
    const states=Array(size).fill(s),board=Array(size).fill(device);
    const p=compile(board,[],"auto",{uses:3});
    const m=Math.floor(n/256);
    for(const rounds of [false,true]){
      const count=rounds?m:n;
      const run=rounds?p.measure:p.run;
      const q=run(states,count);
      assert.equal(q.elapsed,count);
      assert.equal(q.work.compiled+q.work.folded+q.work.steps,size*count);
      for(const state of q.states)assert.deepEqual(state,{...s,pc:(s.pc+count%256)&255});
      checks++;
      for(const x of [count+1,-1,NaN,1.25,Infinity,Number.MAX_SAFE_INTEGER+1])bad(()=>run(states,x));
    }
    for(const input of [{pc:256},{regs:65536},{flags:16},{ram:[]},{ram:Array(16).fill(-1)}]){
      bad(()=>p.run([{...s,...input},...states.slice(1)],1));
    }
  }
  for(const u of [-1,0.5,2**53])bad(()=>compile([device],[],"auto",{uses:u}));
  for(const d of [{rom:[]},{rom:[-1]},{rom:[256]},{watches:[{junk:1}]},{publish:-1n}]){
    bad(()=>compile([{...device,...d}],[]));
  }
  bad(()=>compile([device,device],[]).certificate([s,s],2));
  bad(()=>compile([{...device,publish:1n,watches:[{}]}],[]).certificate([s],1));
  bad(()=>compile([{...device,rom:[0,240]}],[]).certificate([{...s,pc:0}],1));
  const r=compile([device],[]).certificate([s],2**40);
  assert.equal(r.nodes.at(-1).rule.clocks,2**40);
  assert.equal(r.result.work.periodClocks,0);
  assert.equal(r.result.states[0].pc,s.pc);
}
console.log({checks,rejected});
