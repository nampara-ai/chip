"use strict";
const assert=require("node:assert/strict");
const F=require("../web/fiber.js");
const {compile}=require("../web/helix.js");
const range=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const stats={orbits:0,points:0,laws:0,fibers:0,sharp:0,thresholds:0,mutations:0};
function source(width,rows,wires){
  return {nodes:[{kind:"machine",width,rows}],wires:wires.map(action=>({from:0,to:0,event:"pulse",action}))};
}
const base=(matrix,next=0,delay=1,emit=true)=>({matrix,next,delay,emit});
const change=(op,value,digit=0)=>({op,value,digit});
function reference(step,x){
  const keys=new Map(),states=[];
  while(!keys.has(x.join())){
    keys.set(x.join(),states.length);
    states.push(x);
    x=step(x);
  }
  stats.orbits++;
  const lead=BigInt(keys.get(x.join())),period=BigInt(states.length)-lead;
  return {lead,at:n=>states[Number(n<lead?n:lead+(n-lead)%period)]};
}
for(let b=0;b<16;b++)for(let m=0;m<16;m++){
  const p=compile(source(1,[base([[m,9]])],[change("xor",b)]));
  const s=p.initial();
  for(let j=0;j<4;j++){
    s.parts[0].x=[j];
    const g=p.feedback(s),v=g.info();
    assert(v.accepted);
    stats.fibers+=v.fibers;stats.laws++;
    for(let x=j;x<16;x+=4){
      const u=structuredClone(s);u.parts[0].x=[x];
      const r=reference(([z])=>[((m*z+9)%16)^b],[x]);
      assert(v.transient>=r.lead);
      for(const t of [0n,1n,3n,15n,1n<<32n,(1n<<4011n)+19n]){
        const y=g.advance(u,t);
        assert.equal(y.work.route,"feedback");
        assert.deepEqual(y.state.parts[0],{x:r.at(t),age:0,q:0,pulses:t,rounds:t});
        assert.equal(y.state.counts[0],t);stats.points++;
      }
    }
  }
}
for(let w=1;w<=16;w++){
  const matrix=range(w,i=>range(w+1,j=>j===(i+1)%w?(i+1===w?2:1):0));
  const p=compile(source(w,[base(matrix)],[])),s=p.initial(),n=4n*BigInt(w);
  s.parts[0].x[w-1]=1;
  const g=p.feedback(s);
  assert.equal(g.info().transient,n);
  assert.equal(g.advance(s,n-1n).state.parts[0].x[0],8);
  assert(g.advance(s,n).state.parts[0].x.every(d=>!d));
  stats.sharp++;
  for(const seed of [0,1,2,3,4]){
    const a=range(w,i=>range(w+1,j=>(seed+3*i+7*j+i*j+(i===j?1:0))%16));
    const f=F.powers(a),x=range(w,j=>j%16);
    function independent(n){
      let vectors=range(w+1,i=>range(w+1,j=>i===w?Number(i===j):a[i][j])),z=x.concat(1);
      const image=y=>vectors.map(row=>row.reduce((s,v,j)=>s+v*y[j],0)%16);
      while(n){
        if(n%2n)z=image(z);
        const columns=range(w+1,i=>image(vectors.map(r=>r[i])));
        vectors=range(w+1,i=>columns.map(c=>c[i]));
        n/=2n;
      }
      return z.slice(0,w);
    }
    for(const t of [(1n<<32n)-1n,1n<<32n,(1n<<173n)+BigInt(w)]){
      assert.deepEqual(f(x,t),independent(t));stats.thresholds++;
    }
  }
}
const spec=source(2,[base([[1,5,2],[3,4,5]],1,7),base([[2,2,0],[8,1,7]],0,4)],
  [change("xor",1),change("add",3,1)]);
spec.wires[1].every=3;
const p=compile(spec),s=p.initial(),law=p.feedback(s);
assert(law.info().accepted&&law.info().fibers);
const certificate=law.proof(),checked=p.verifyFeedback(s,certificate);
for(const t of [3n,7n,44n,78n,111n,733n,30000n]){
  assert.deepEqual(checked.advance(s,t).state,p.native(s,t).state);
}
const changeProof=[
  z=>z.type="unknown",z=>z.entry.control[0][0]++,z=>z.entry.phases[1]++,z=>z.entry.low[0][1][0]++,
  z=>z.program.nodes[0].rows[0].matrix[0][0]^=1,z=>z.program.wires[0].action.value^=1,
  z=>z.groups[0].clock.lead++,z=>z.groups[0].clock.end--,z=>z.groups[0].clock.trace[0].t++,
  z=>z.groups[0].clock.trace[0].rows.pop(),z=>z.groups[0].clock.trace[0].sent.pop(),
  z=>z.groups[0].ports.reverse(),z=>z.groups[0].effects[0].matrix[0][0]^=1,
  z=>z.groups[0].effects[0].cycle[0][2]^=1,z=>z.groups[0].effects[0].entry[0]++,
  z=>z.groups[0].effects[0].exit[1]++,z=>z.groups[0].effects[0].lead++,
  z=>z.groups[0].effects[0].span++,z=>z.groups[0].effects[0].settle++
];
for(const damage of changeProof){
  const clone=structuredClone(certificate);damage(clone);
  assert.throws(()=>p.verifyFeedback(s,clone));stats.mutations++;
}
for(const key of ["steps","work","lifts","space"]){
  const g=p.feedback(s,{[key]:1});
  assert(!g.info().accepted);assert.equal(g.info().reason,key+" limit");assert.equal(g.proof(),null);
  assert.deepEqual(g.advance(s,101n).state,p.direct(s,101n).state);
}
for(let h=0;h<8;h++){
  const graph=source(1,[base([[1,1]])],[change("add",5)]);
  graph.wires[0].every=8;
  graph.wires[0].phase=h;
  const plan=compile(graph),seed=plan.initial();
  seed.parts[0].pulses=seed.parts[0].rounds=13n;
  const clock=plan.feedback(seed);
  assert(clock.info().accepted);
  const first=8n-(13n+BigInt(h))%8n;
  for(const dt of [first-1n,first,first+1n,first+8n,first+36n]){
    const z=clock.advance(seed,dt);
    const delivered=(dt+(13n+BigInt(h))%8n)/8n;
    assert.equal(z.state.counts[0],delivered);
    assert.equal(z.state.parts[0].x[0],Number((dt+5n*delivered)%16n));
    assert.deepEqual(z.state,plan.direct(seed,dt).state);
    stats.phases=(stats.phases??0)+1;
  }
}
console.log(JSON.stringify(stats));
