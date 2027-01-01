"use strict";
const assert=require("node:assert/strict");
const C=require("../web/chronicle.js");
const dense=require("../../dispatch/web/compiler.js");
const {random,sample}=require("../lab/generate.js");
function campaign(seed,n,held){
  const rand=random(seed);
  let ticks=0,stops=0,replies=0;
  for(let k=0;k<n;k++){
    const programs=[0,1].map(i=>{
      const {source,ram}=sample(rand,i+1,held);
      source.double=false;
      const a=C.build(source);
      a.start[0].ram=ram;
      return a;
    });
    const spec={size:2,wires:[
      {process:0,digit:0,mode:"add",value:1+rand(15)},
      {process:1,digit:0,mode:"xor",value:1+rand(15),every:3n,phase:1n},
      {process:1,digit:1,mode:"set",source:0,pattern:[1,0,1],publish:k%2===0}
    ],reads:[{process:0,digit:1,every:7n}]};
    const system=C.connect(programs,spec);
    const engines=programs.map(a=>dense.compile(a.devices,[],"dense"));
    const states=programs.map(a=>structuredClone(a.start));
    const totals=[0,0];
    let ram=[rand(16),rand(16)],at=0;
    for(let j=0;j<8;j++){
      const end=at+1+rand(480),prior=ram.slice(),from=at;
      const edits=[{at:BigInt(from+1),digit:0,value:rand(16)}];
      const counts=[0n,0n,0n];
      let first=false,read=false,snapshot,observed;
      while(at<end&&!first&&!read){
        at++;ticks++;
        const pulses=states.map((s,i)=>{
          states[i]=engines[i].run(s,1).states;
          const hit=states[i][0].pc===programs[i].start[0].pc;
          if(hit)totals[i]++;
          return hit;
        });
        snapshot=ram.slice();
        if(pulses[1]&&totals[1]%3!==2){
          ram[1]=snapshot[0];counts[2]++;
          if(spec.wires[2].publish)first=true;
        }
        if(pulses[1]&&totals[1]%3===2){ram[0]^=spec.wires[1].value;counts[1]++}
        if(pulses[0]){
          ram[0]=(ram[0]+spec.wires[0].value)&15;counts[0]++;
          if(totals[0]%7===0)read=true;
        }
        observed=ram.slice();
        if(at===from+1)ram[0]=edits[0].value;
      }
      const r=system.run(prior,from,end,edits);
      assert.equal(r.at,BigInt(at));
      assert.deepEqual(r.outputs.map(x=>x.states),states);
      assert.deepEqual(r.counts,counts);assert.deepEqual(r.observed,observed);assert.deepEqual(r.ram,ram);
      assert.deepEqual(r.hits,first?[2]:[]);
      assert.deepEqual(r.reads.map(x=>x.value),read?[snapshot[1]]:[]);
      if(first||read)stops++;
      replies++;
    }
  }
  return {seed,n,held,ticks,replies,stops};
}
if(require.main===module)console.log(JSON.stringify(campaign(18543,8,false)));
module.exports={campaign};
