"use strict";
const assert=require("node:assert/strict");
const {compile}=require("../../dispatch/web/compiler.js");
const {cases,build,force}=require("./cases.js");
const {oracle}=require("./oracle.js");
const pilot=require("./pilot.json"),extension=require("./results.json");
assert.equal(pilot.records.length,cases.length);
assert.equal(extension.records.length,cases.length);
let transitions=0;
for(const [i,spec] of cases.entries()){
  const a=pilot.records[i],b=extension.records[i];
  for(const [n,base] of a.trials.entries()){
    const trial=structuredClone(b.trials[n]);
    if("state" in trial&&!("state" in base)){
      assert(base.builds+base.reuses>pilot.limit);
      assert.equal(n,a.trials.length-1);
      assert.equal(a.status,"work limit");
      const ref=oracle(build(spec,i),a.start);
      const expected=trial.kind==="round"?ref.at(BigInt(base.target)):ref.clock(base.target);
      assert.deepEqual(trial.state,expected.states[0]);
      assert.deepEqual(trial.counts,expected.counts);
      delete trial.state;
      delete trial.counts;
    }
    assert.deepEqual(base,trial);
  }
  const board=build(spec,i),{stages,devices,wires}=board;
  const dense=compile(devices,wires,"dense");
  const {tables}=oracle(board,board.start);
  for(let j=0;j<16;j++){
    const {digit}=stages[j],{digits,flags,prefix}=tables[j];
    for(let k=0;k<16;k++){
      const entry=force(board,j+1);
      entry.ram[digit]=digits[k];
      const stop=j*6+5;
      const q=dense.run([entry],stop),s=q.states[0],expected=digits[k+1];
      assert.equal(q.elapsed,stop);
      assert.equal(s.ram[digit],expected);
      assert.equal(s.regs,(entry.regs&65520)+expected);
      assert.equal(s.flags,flags[k+1]);
      const onward=j<15&&prefix[k+1]>prefix[k];
      assert.equal(s.pc,(entry.pc+8*j+(onward?7:5))%256);
      for(let p=0;p<16;p++){
        assert.equal(q.counts[p],Number(p<=j));
        if(p>j)assert.equal(s.ram[stages[p].digit],entry.ram[stages[p].digit]);
      }
      transitions++;
    }
  }
}
console.log("Dense stage checks",transitions,"with identical pilot prefixes");
