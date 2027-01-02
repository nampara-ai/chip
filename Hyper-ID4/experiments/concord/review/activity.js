"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {compile}=require("../web/concord.js");
const speed=require("../evidence/price1.json");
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
const gcd=(a,b)=>b?gcd(b,a%b):a;
const lcm=(a,b)=>a/gcd(a,b)*b;
function clock(node,part,outgoing){
  const seen=new Map();
  let q=part.q,t=0n,p=0n;
  while(!seen.has(q)){
    seen.set(q,[t,p]);
    const row=node.rows[q];
    t+=BigInt(row.delay);
    p+=BigInt(row.emit);
    q=row.next;
  }
  const [start,base]=seen.get(q);
  let multiplier=1n;
  for(const w of outgoing){
    const d=BigInt(w.every);
    multiplier=lcm(multiplier,d/gcd(d,p-base));
  }
  return (t-start)*multiplier;
}
console.log("# Activity at one quintillion ticks\n");
console.log("This supplementary audit uses the first price ledger and the autonomous clock graph of each program. It checks every full answer with its family oracle, separately reconstructs the clock paths and selector totals, then crosses the last tick with the direct native worker from an independently supplied predecessor. The native check covers that single tick.\n");
console.log("One row can finish on several machines at the same tick. Repeated and idempotent actions count as deliveries. Each machine eventually cycles through distinct control rows. From the same row and age, a return takes a multiple of the cycle duration. For p pulses per cycle and selector divisor d, restoration of its pulse residue requires a multiple of d divided by gcd(d,p) cycles. Take the least common multiple of these multipliers, multiply by the local duration and take the least common multiple across machines. This is the least period of the recurring joint controller, age and selector vector. Earlier transient states cannot repeat because a repeated state lies on a cycle. A period above the horizon rules out a repeated joint vector in the interval. The counts exclude monotone counters from the period test. Payloads or observable outputs can have shorter periods.\n");
console.log("| Panel | Graphs | Fewest rows | Most rows | Fewest deliveries | Most deliveries | Period above horizon |");
console.log("| --- | ---: | ---: | ---: | ---: | ---: | ---: |");
const lines=[];
for(const name of Object.keys(speed.groups)){
  const {generate,oracle}=require((["grid","signal"].includes(name)?"../lab/":"../../invariant/lab/")+name+".js");
  const rows=[],deliveries=[];
  let above=0;
  for(const rec of speed.groups[name]){
    const g=generate(speed.seed,rec.id),{spec,start}=g;
    assert.equal(hash([spec,start]),rec.input);
    assert(spec.wires.every(w=>w.action.op!=="goto"));
    const p=compile(spec),{state,hit,work}=p.session({uses:speed.times.length,reuse:false}).advance(start,dt);
    assert.equal(work.route,rec.routes[0]);
    assert.deepEqual({state,hit},oracle(g,dt));
    const prev=oracle(g,dt-1n);
    const last=p.native(prev.state,1n);
    assert.equal(last.work.skipped,0n);
    assert.deepEqual(last.state,state);
    const paths=spec.nodes.map((n,j)=>counts(n,start.parts[j]));
    let starts=0n,events=0n;
    for(const [j,{q,age,rounds,pulses}] of paths.entries()){
      const a=state.parts[j],b=start.parts[j];
      assert.deepEqual([a.q,a.age,a.rounds-b.rounds,a.pulses-b.pulses],[q,age,rounds,pulses]);
      starts+=rounds;
    }
    const cycle=spec.nodes.map((node,i)=>clock(node,start.parts[i],p.program.wires.filter(w=>w.from===i))).reduce(lcm,1n);
    if(cycle>dt)above++;
    for(const [j,w] of p.program.wires.entries()){
      const d=BigInt(w.every),h=BigInt(w.phase)+start.parts[w.from].pulses;
      const n=(h+paths[w.from].pulses)/d-h/d;
      assert.equal(n,state.counts[j]-start.counts[j]);
      events+=n;
    }
    rows.push(starts);
    deliveries.push(events);
    lines.push([name,rec.id,starts,events,cycle]);
  }
  console.log("| "+[name,rows.length,...span(rows),...span(deliveries),above].join(" | ")+" |");
}
console.log("\n| Panel | Index | Completed rows | Deliveries | Joint clock period |");
console.log("| --- | ---: | ---: | ---: | ---: |");
for(const row of lines)console.log("| "+row.join(" | ")+" |");
