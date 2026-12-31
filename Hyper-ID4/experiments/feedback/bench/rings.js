"use strict";
const {isDeepStrictEqual:same}=require("node:util");
const {createHash}=require("node:crypto");
const assert=require("node:assert/strict");
const {ring,closed}=require("./fixtures.js");
const {compile}=require("../web/feedback.js");
const hash=createHash("sha256");
const string=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v):v);
let configs=0,queries=0,peak=0,prefixMax=0;
const samples=[];
for(let width=4;width<=16;width++){
  const b=ring(width),plan=compile(b.devices,b.wires);
  for(let k=1;k<16;k+=2)for(const low of [15,0]){
    const start=structuredClone(b.start);
    start.regs=(start.regs&~240)|(k<<4);
    for(const d of b.order.slice(0,-1))start.ram[d]=low;
    const calc=closed(b,start),cycle=plan.orbit([start]);
    assert.equal(cycle.method,"renewal");
    assert.equal(cycle.ramPeriod,calc.period);
    assert.equal(cycle.period,calc.period);
    let prefix=0n,a,z;
    for(;;prefix++){
      assert.ok(prefix<=16n);
      a=calc.ask("measure",prefix,true);
      z=calc.ask("measure",prefix+calc.period,true);
      if(same(a.states,z.states))break;
    }
    assert.equal(cycle.prefix,prefix);
    assert.equal(cycle.prefixClocks,a.elapsed);
    assert.equal(cycle.clocks,z.elapsed-a.elapsed);
    assert.deepEqual(cycle.counts,z.counts.map((n,j)=>n-a.counts[j]));
    prefixMax=Math.max(prefixMax,Number(prefix));
    if((width===8||width===16)&&k===1&&low===15)samples.push({width,cycle});
    hash.update(string([width,k,low,cycle]));
    configs++;
    function check(kind,budget){
      const truth=calc.ask(kind,budget,true),got=plan[kind+"Big"]([start],budget);
      for(const field of ["states","counts","elapsed","hits"])assert.deepEqual(got[field],truth[field]);
      const w=got.work;
      assert.equal(w.method,"renewal");
      assert.equal(w.rounds,truth.rounds);
      assert.equal(w.partial,truth.partial);
      assert.equal(w.folded+w.steps,got.elapsed);
      assert.equal(w.probes,0);
      if(kind==="measure")assert.equal(w.steps,0n);
      peak=Math.max(peak,w.inspected);
      hash.update(string([kind,budget,truth]));
      queries++;
    }
    const far=(1n<<128n)+BigInt(k+width);
    const visits=new Set([0n,1n,calc.first-1n,calc.first,calc.first+1n,calc.period-1n,calc.period,calc.period+1n,far]);
    for(const n of visits)check("measure",n);
    for(const n of [calc.first,calc.period,far]){
      const {clocks}=calc.boundary(n);
      for(const offset of [-1n,0n,1n])check("run",clocks+offset);
    }
  }
}
console.log(string({configs,queries,prefixMax,peak,samples,digest:hash.digest("hex")}));
