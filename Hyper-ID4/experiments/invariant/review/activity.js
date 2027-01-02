"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {compile}=require("../web/invariant.js");
const speed=require("../evidence/speed1.json");
const hash=x=>createHash("sha256").update(JSON.stringify(x,(_,v)=>typeof v==="bigint"?v+"n":v)).digest("hex");
const dt=10n**18n;
function counts(node,s){
  let q=s.q,t=dt+BigInt(s.age),rounds=0n,pulses=0n;
  const seen=new Map();
  while(t>=BigInt(node.rows[q].delay)){
    if(seen.has(q)){
      const [last,r,p]=seen.get(q),span=last-t,copies=t/span;
      t%=span;
      rounds+=copies*(rounds-r);
      pulses+=copies*(pulses-p);
      seen.clear();
      if(t<BigInt(node.rows[q].delay))break;
    }
    seen.set(q,[t,rounds,pulses]);
    const row=node.rows[q];
    t-=BigInt(row.delay);
    rounds++;
    if(row.emit)pulses++;
    q=row.next;
  }
  return {q,age:Number(t),rounds,pulses};
}
function span(x){
  const values=x.slice().sort((a,b)=>a<b?-1:a>b?1:0);
  return [values[0],values.at(-1)];
}
console.log("# Activity at one quintillion ticks\n");
console.log("This diagnostic followed the timed study. It matches each declaration and start to the first speed ledger, recomputes every full answer and counts completed rows and selected deliveries since entry. It uses each autonomous row path through its first repeated controller and counts full periods by division. Delivery totals follow from quotient differences for each pulse selector. The eight long-order cases also show the common return interval of the receiver row clock and all four delivery schedules, calculated by least common multiple.\n");
console.log("Counts are logical activity. Multiple machines can complete rows at one tick. Repeated or idempotent writes count as deliveries. Host work, useful changes in payload and the minimum period of a payload require separate measurements.\n");
console.log("| Panel | Graphs | Fewest rows | Most rows | Fewest deliveries | Most deliveries |");
console.log("| --- | ---: | ---: | ---: | ---: | ---: |");
const lines=[],gcd=(a,b)=>b?gcd(b,a%b):a;
for(const name of ["observers","clocks","long"]){
  const {generate,oracle}=require("../lab/"+name+".js"),rows=[],deliveries=[];
  for(const rec of speed.groups[name]){
    const g=generate(speed.seed,rec.id),{spec,start}=g;
    assert.equal(hash([spec,start]),rec.input);
    assert(spec.wires.every(w=>w.action.op!=="goto"));
    const p=compile(spec),{state,hit,work}=p.session({uses:speed.times.length,reuse:false}).advance(start,dt);
    assert.equal(work.route,rec.routes[0]);
    assert.deepEqual({state,hit},oracle(g,dt));
    const paths=spec.nodes.map((n,j)=>counts(n,start.parts[j]));
    let starts=0n,events=0n,cycle;
    for(const [j,{q,age,rounds,pulses}] of paths.entries()){
      const a=state.parts[j],b=start.parts[j];
      assert.deepEqual([a.q,a.age,a.rounds-b.rounds,a.pulses-b.pulses],[q,age,rounds,pulses]);
      starts+=rounds;
    }
    if(name==="long")cycle=BigInt(spec.nodes[0].rows[0].delay);
    for(const [j,w] of p.program.wires.entries()){
      const d=BigInt(w.every),h=BigInt(w.phase)+start.parts[w.from].pulses;
      const n=(h+paths[w.from].pulses)/d-h/d;
      assert.equal(n,state.counts[j]-start.counts[j]);
      events+=n;
      if(cycle){
        const stride=d*BigInt(spec.nodes[w.from].rows[0].delay);
        cycle=cycle/gcd(cycle,stride)*stride;
      }
    }
    if(cycle)assert.equal(String(cycle),require("../evidence/long.json").trials[rec.id].period);
    rows.push(starts);
    deliveries.push(events);
    lines.push([name,rec.id,starts,events,cycle??""]);
  }
  console.log("| "+[name,rows.length,...span(rows),...span(deliveries)].join(" | ")+" |");
}
console.log("\n| Panel | Index | Completed rows | Deliveries | Long-order clock interval |");
console.log("| --- | ---: | ---: | ---: | ---: |");
for(const row of lines)console.log("| "+row.join(" | ")+" |");
