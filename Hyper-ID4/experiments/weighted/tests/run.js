"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {chain,initial,oracle,same}=require("./deep.js");
const {draw}=require("./stream.js");
const {compile}=require("../web/weighted.js");
const seed=process.argv[2]||fs.readFileSync(__dirname+"/SEED","utf8").trim();
const race=process.argv[3]==="time";
const cases=draw(seed),t=2**48,rounds=2**40,mask=(1n<<64n)-1n;
const records=[];
let calls=0,events=0,splits=0,depths=0,edits=0;
function check(x,y){
  same(x,y);
  const w=x.work;
  assert.equal(w.compiled+w.folded+w.steps,x.elapsed);
  if(y.rounds!==undefined){
    assert.equal(w.rounds,y.rounds);
    assert.equal(w.partial,y.partial);
  }
  calls++;
}
for(const [i,{spec:a,value}] of cases.entries()){
  const start=initial(a,value),o=oracle(a,value);
  const now=process.hrtime.bigint;
  const t0=now(),plan=compile(a.devices,a.wires,"weighted"),t1=now(),result=plan.run([start],t),t2=now();
  const expected=o.byClock(t);
  check(result,expected);
  const {work:w}=result;
  assert.equal(w.periodRounds,0);
  assert.ok(w.folded>0&&w.top>0&&w.steps===0);
  const record={i,down:a.down,offset:a.offset,order:a.order,value:value.toString(16),
    rounds:w.rounds,partial:w.partial,compiled:w.compiled,folded:w.folded,top:w.top,
    builds:w.builds,compositions:w.compositions,reuses:w.reuses,counts:result.counts,
    final:result.states[0],periodRounds:w.periodRounds};
  records.push(record);
  const warm=[];
  for(let j=1;j<=5;j++){
    const v=value^(BigInt(j)<<60n),s=initial(a,v);
    const begin=now(),r=plan.run([s],t),end=now();
    check(r,oracle(a,v).byClock(t));
    assert.notDeepEqual(result.states,r.states);
    edits++;
    warm.push(Number(end-begin));
  }
  if(race){
    record.compile=Number(t1-t0);
    record.first=Number(t2-t1);
    record.warm=warm;
    continue;
  }
  const auto=compile(a.devices,a.wires);
  check(auto.run([start],t),expected);
  const measured=plan.measure([start],rounds);
  check(measured,o.at(BigInt(rounds)));
  assert.equal(measured.work.rounds,rounds);
  for(const n of [0,1,2**16-1,2**32-1,2**32,2**32+1,rounds-1,rounds]){
    const at=o.cost(BigInt(n));
    for(const dt of [-1,0,1])if(at+dt>=0)check(plan.run([start],at+dt),o.byClock(at+dt));
  }
  for(let j=0;j<16;j++){
    const prefix=(1n<<BigInt(j*4))-1n;
    const v=a.down?mask-prefix:prefix;
    const ref=oracle(a,v),s=initial(a,v);
    const cost=ref.cost(1n);
    for(const dt of [-1,0,1])check(plan.run([s],cost+dt),ref.byClock(cost+dt));
    depths++;
  }
  const edge=a.down?0n:mask;
  for(const clocks of [1,5,98,131,512,100000])check(plan.run([initial(a,edge)],clocks),oracle(a,edge).byClock(clocks));
  for(const clocks of [1,4,1672,2**24-1]){
    const x=plan.run([start],clocks);
    const y=plan.run(x.states,131073);
    same({...y,elapsed:x.elapsed+y.elapsed,counts:y.counts.map((v,j)=>v+x.counts[j])},o.byClock(clocks+131073));
    splits++;
  }
  const stop=10;
  const b=chain(16,a.down,a.offset,a.order,stop),v=a.down?mask:0n;
  const publicPlan=compile(b.devices,b.wires,"weighted"),ref=oracle(b,v);
  const base=ref.at((1n<<BigInt(stop*4))-1n),extra=stop*(a.down?7:6)+3;
  const hit=base.elapsed+extra;
  for(const dt of [-1,0,1,t-hit]){
    const tail=ref.dense.run(base.states,Math.min(extra,extra+dt));
    const want={...tail,elapsed:tail.elapsed+base.elapsed,counts:tail.counts.map((x,k)=>x+base.counts[k])};
    const q=publicPlan.run([initial(b,v)],hit+dt);
    check(q,want);
    assert.equal(q.hits[0],dt<0?0n:1n<<BigInt(stop));
    assert.equal(q.elapsed,Math.min(hit,hit+dt));
    events++;
  }
}
console.log(JSON.stringify({seed,calls,edits,events,splits,depths,records},null,2));
