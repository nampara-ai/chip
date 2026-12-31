"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {fixtures}=require("./fixtures.js");
const dense=require("../../dispatch/web/compiler.js");
const engine=require("../web/feedback.js");
const stringify=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v):v);
const gcd=(a,b)=>b?gcd(b,a%b):a;
function derive(b,periods){
  const digit=new Set();
  let x=0,carries=0;
  for(let j=0;j<16;j++){
    digit.add(x);
    x=(x^b.mask)+b.k;
    carries+=Number(x>=16);
    x%=16;
  }
  assert.equal(digit.size,16);
  assert.equal(x,0);
  assert.equal(carries,b.k);
  let period=1n,flow=1n;
  for(const p of periods){
    assert.equal(gcd(flow,BigInt(p.length)),1n);
    period*=BigInt(p.length);
    flow*=BigInt(p.feeds);
  }
  let n=period;
  const visits=Array(b.order.length).fill(0n),counts=visits.slice();
  for(const [i,{a,b:last}] of b.blocks.entries()){
    const {length,feeds}=periods[i];
    assert.equal(n%BigInt(length),0n);
    visits[a]=n;
    n=n/BigInt(length)*BigInt(feeds);
    let next=n;
    for(let j=last;j>a;j--){
      assert.equal(next*16n%BigInt(carries),0n);
      next=next*16n/BigInt(carries);
      assert.equal(next%16n,0n);
      visits[j]=next;
    }
    for(let j=a;j<=last;j++)counts[j]=visits[j];
    if(b.mode==="store")counts[a]+=visits[last];
  }
  assert.equal(n,flow);
  const clocks=visits.reduce((s,v,j)=>s+v*(j?7n:6n),0n);
  return {period,clocks,counts};
}
function entry(b,periods,scalar){
  const pending=periods.map(p=>p.prefix);
  const ram=b.start.ram.slice();
  let rounds=0,clocks=0;
  assert.ok(!ram.includes(b.start.regs&15));
  do{
    assert.ok(rounds<1e6);
    rounds++;
    let carry=true;
    for(let i=0;i<b.blocks.length&&carry;i++){
      pending[i]--;
      const {a,b:last}=b.blocks[i];
      for(let j=a;j<=last&&carry;j++){
        clocks+=j?7:6;
        const d=b.order[j],prev=b.order[a];
        const v=(ram[d]^b.mask)+b.k;
        ram[d]=v%16;
        carry=v>=16;
        if(j===last){
          const z=(ram[d]*b.scale+b.bias)%16;
          if(b.mode==="store")ram[prev]=z;
          else if(b.mode==="add")ram[prev]=(ram[prev]+z)%16;
          else ram[prev]^=z;
        }
      }
    }
  }while(pending.some(n=>n>0));
  const check=scalar.run([b.start],clocks);
  assert.equal(check.states[0].pc,b.start.pc);
  assert.deepEqual(check.states[0].ram,ram);
  return {rounds:BigInt(rounds),clocks:BigInt(clocks),check};
}
const records=[],hash=createHash("sha256");
let queries=0;
for(const {b,periods} of fixtures()){
  if(b.mode==="ring"||b.pause!==undefined)continue;
  const direct=dense.compile(b.devices,b.wires,"dense");
  const plan=engine.compile(b.devices,b.wires);
  const expected=derive(b,periods),start=entry(b,periods,direct);
  const actual=plan.orbit([b.start]);
  assert.equal(actual.method,"groups");
  assert.equal(actual.ramPeriod,expected.period);
  assert.equal(actual.prefix,start.rounds);
  assert.equal(actual.prefixClocks,start.clocks);
  for(const key of ["period","clocks","counts"])assert.deepEqual(actual[key],expected[key]);
  for(const copies of [1n,10n**100n+3n]){
    const target=start.clocks+copies*expected.clocks;
    const rounds=start.rounds+copies*expected.period;
    function compare(q,tail){
      assert.equal(q.work.method,"groups");
      assert.deepEqual(q.states,tail.states);
      assert.deepEqual(q.hits,tail.hits);
      assert.deepEqual(q.counts,tail.counts.map((c,j)=>BigInt(c+start.check.counts[j])+expected.counts[j]*copies));
      assert.equal(q.elapsed,target+BigInt(tail.elapsed));
      hash.update(stringify([q.states,q.counts,q.hits,q.elapsed]));
      queries++;
    }
    compare(plan.measureBig([b.start],rounds),direct.run(start.check.states,0));
    for(let offset=0;offset<=111;offset++){
      compare(plan.runBig([b.start],target+BigInt(offset)),direct.run(start.check.states,offset));
    }
  }
  records.push({name:b.name,first:start.rounds,prefixClocks:start.clocks,...expected});
}
assert.equal(records.length,4);
console.log(stringify({queries,digest:hash.digest("hex"),records}));
