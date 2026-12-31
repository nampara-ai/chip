"use strict";
const assert=require("node:assert/strict");
const {cases,build}=require("../../weighted/nonlinear/cases.js");
const {oracle}=require("../../weighted/nonlinear/oracle.js");
const {same}=require("../../weighted/tests/deep.js");
const {compile}=require("../web/cascade.js");
const period=1n<<64n;
let checks=0,edges=0,proofs=0,wide=0;
const records=[];
function reference(board,o,n){
  const {visits,clocks}=o.schedule(n),s=structuredClone(board.start);
  const old=n?o.schedule(n-1n).visits:visits;
  for(const [j,stage] of board.stages.entries()){
    const {digit,operand,mask,subtract}=stage;
    const k=Number(visits[j]%16n);
    let v=s.ram[digit];
    for(let i=0;i<k;i++)v=((v^mask)+(subtract?-operand:operand))&15;
    s.ram[digit]=v;
    if(old[j]!==visits[j]){
      const lhs=(v+(subtract?operand:-operand))&15,rhs=subtract?15^operand:operand;
      const carry=lhs+rhs+Number(subtract)>=16;
      s.regs=(s.regs&65520)|v;
      s.flags=(v===0?1:0)|(carry?2:0)|((v&8)>>1)|(~(lhs^rhs)&(lhs^v)&8);
    }
  }
  return {states:[s],elapsed:clocks,counts:visits,hits:[0n]};
}
function invert(b,o,t){
  let l=0n,h=t+1n;
  while(l+1n<h){
    const k=(h+l)>>1n;
    if(o.schedule(k).clocks<=t)l=k;else h=k;
  }
  const s=reference(b,o,l),rem=t-s.elapsed;
  assert(rem>=0n&&rem<112n);
  const r=o.scalar(s.states[0],Number(rem));
  return {states:r.states,elapsed:t,hits:r.hits,counts:s.counts.map((x,i)=>x+BigInt(r.counts[i])),rounds:l,partial:rem};
}
for(const [index,config] of cases.entries()){
  const b=build(config,index),s=[b.start],p=compile(b.devices,b.wires);
  const res=p.orbit(s),bounds=p.bounds(s),o=oracle(b,b.start);
  const visits=[period];
  for(let i=0;i<15;i++)visits.push((visits[i]/16n)*BigInt(config.gates.includes(i)?config.add:1));
  const clocks=6n*period+7n*visits.slice(1).reduce((a,b)=>a+b,0n);
  assert.equal(res.ramPeriod,period);
  assert.equal(res.period,period);
  assert.equal(res.clocks,clocks);
  assert.equal(bounds.rate*period,bounds.degree*clocks);
  assert.deepEqual(res.counts,visits);
  const boundary=reference(b,o,period);
  assert.equal(res.prefix,BigInt(JSON.stringify(boundary.states)!==JSON.stringify(s)));
  assert.deepEqual(reference(b,o,period+1n).states,reference(b,o,1n).states);
  assert.notDeepEqual(reference(b,o,period/2n).states[0].ram,s[0].ram);
  proofs++;
  let peak=0,observed=0n,example;
  for(const n of [0n,1n,2n,(1n<<24n),(1n<<40n),period-1n,period,period+1n,period*period+3n,10n**100n+13n]){
    const u=p.measureBig(s,n),a=reference(b,o,n);
    same(u,a);checks++;
    const residue=u.elapsed*bounds.degree-n*bounds.rate;
    assert(residue>=bounds.low&&residue<=bounds.high);
    for(const dt of [-1n,0n,1n]){
      const t=a.elapsed+dt;
      if(t<0n)continue;
      const q=p.runBig(s,t),expected=invert(b,o,t);
      same(q,expected);
      assert.equal(q.work.rounds,expected.rounds);
      assert.equal(q.work.partial,expected.partial);
      assert.equal(q.elapsed,q.work.steps+q.work.folded);
      assert(q.work.bracket<=bounds.width);
      assert(q.work.probes<=Math.ceil(Math.log2(Number(bounds.width+1n))));
      if(q.work.bracket>observed)observed=q.work.bracket;
      peak=Math.max(q.work.probes,peak);
      checks++;edges++;
      if(t>1n<<100n)wide++;
    }
  }
  for(const t of [1n<<48n,10n**100n,10n**100n+7654321n]){
    const q=p.runBig(s,t),expected=invert(b,o,t);
    same(q,expected);checks++;
    assert.equal(q.work.rounds,expected.rounds);
    assert.equal(q.work.partial,expected.partial);
    if(t===10n**100n)example=q;
    if(t>1n<<100n)wide++;
  }
  const exact=p.measure(s,2**40),deadline=p.run(s,2**48);
  same(exact,o.at(1n<<40n));same(deadline,o.clock(2**48));
  records.push({index,bounds,orbit:res,maxObservedWidth:observed,peak,exact,deadline,example});
}
console.log(JSON.stringify({checks,edges,proofs,wide,records},(k,v)=>typeof v==="bigint"?String(v):v,2));
