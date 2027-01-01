"use strict";
const assert=require("node:assert/strict");
const M=require("../../mosaic/web/mosaic.js");
const S=require("../web/strata.js");
const {factory,grid}=require("../../mosaic/app/scenarios.js");
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const unit=(delay,emit=true,delta=0)=>({kind:"machine",width:1,rows:[{next:0,delay,emit,matrix:[[1,delta]]}]});
const sorter=(period,lanes,phase=0)=>({kind:"cell",config:{period,phase,lanes}});
const lane=(period,capacity,phase=0)=>({period,capacity,phase});
const edge=(from,to,action,every=1,phase=0,event="pulse")=>({from,to,action,every,phase,event});
const digit=(op,value)=>({op,value,digit:0});
const jump=value=>({op:"goto",value});
const pulse=node=>({node,event:"pulse"});
const wide=(1n<<4093n)+41127n;
const stats={cases:0,checks:0,steps:0,jumps:0,misses:0,hit:0,refusals:0};
function same(r,want){
  assert.deepEqual(r.state,want.state);
  assert.deepEqual(r.hit,want.hit);
  stats.checks++;
}
function trial(spec){
  const p=S.compile(spec),ref=M.compile(spec),s=p.initial();
  assert.deepEqual(s,ref.initial());
  const a=p.session({uses:8});
  stats.cases++;
  function query(x,dt,w=null){
    const snap=structuredClone([x,w]),r=ref.direct(x,dt,w);
    assert.equal(BigInt(r.work.steps),r.state.clocks-x.clocks);
    stats.steps+=r.work.steps;
    if(r.hit)stats.hit++;
    else if(w)stats.misses++;
    same(p.native(x,dt,w),r);
    const z=p.orbit(x,dt,w);
    same(z,r);
    if(z.work.skipped>0n)stats.jumps++;
    same(p.advance(x,dt,w),r);
    same(a.advance(x,dt,w),r);
    assert.deepEqual([x,w],snap);
    return r;
  }
  return {p,s,query,a};
}
function composite(){
  const spec={nodes:[unit(1,true,1),sorter(1,[lane(1,1)])],
    wires:[edge(0,1,{op:"deliver",lane:0},3,2),edge(1,0,digit("add",1),1,0,"shipped")]};
  const {p,s,query}=trial(spec);
  s.t=wide;s.calls=wide+1n;s.clocks=wide+3n;s.counts=[2n*wide,0n];
  const u=s.parts[0],v=s.parts[1];
  u.pulses=wide;u.rounds=2n*wide;u.x=[5];
  v.q[0]=1;v.bus=3;v.shipped[0]=wide;v.blocked[0]=wide;
  for(const event of ["full","blocked","shipped"]){
    const w={node:1,event};
    const r=query(s,712n,w);
    if(event==="shipped")assert.equal(r.hit.t,s.t+1n);
    else assert.equal(r.hit,null);
  }
  const part=query(s,1n).state,dt=1000000000n;
  function goal(span){
    const expected=structuredClone(s);
    const rejected=(u.pulses+span+2n)/3n-(u.pulses+2n)/3n;
    expected.t+=span;
    expected.calls+=span*(part.calls-s.calls);expected.clocks+=span*(part.clocks-s.clocks);
    expected.counts[0]+=rejected;expected.counts[1]+=span;
    const [a,b]=expected.parts;
    a.rounds+=span;a.pulses+=span;
    a.x[0]=Number((BigInt(u.x[0])+span*2n)%16n);
    b.bus=Number((BigInt(v.bus)+9n*span)%16n);
    b.shipped[0]+=span;b.blocked[0]+=rejected;
    return {state:expected,hit:null};
  }
  const expected=goal(dt).state;
  for(const w of [null,{node:1,event:"blocked"},{node:1,event:"full"}]){
    const r=p.orbit(s,dt,w);
    assert(r.work.skipped>0n&&r.work.skipped<=dt);
    same(r,{state:expected,hit:null});
    stats.jumps++;
  }
  const session=p.session({uses:9,profiles:2});
  for(const t of [1n,60n,1500n,18000n,dt,dt+1n,(1n<<4000n)+113n]){
    const r=goal(t);
    same(session.advance(s,t),r);
    same(p.orbit(s,t),r);
    same(p.advance(s,t,{node:1,event:"blocked"}),r);
  }
  const info=session.info();
  assert.equal(info.requests,7);
  assert.equal(Object.values(info.routes).reduce((n,v)=>n+v,0),info.requests);
  assert(info.profiles<=2);
  assert.throws(()=>p.native(s,dt+1n),/native time limit/);
  stats.refusals++;
  const z=p.orbit(s,dt,pulse(0));
  assert.equal(z.work.skipped,0n);
  assert.equal(z.hit.t,s.t+1n);
  assert.deepEqual(z.state,part);
  stats.bulkTicks=String(dt);stats.bulkCalls=String(expected.calls-s.calls);stats.bulkClocks=String(expected.clocks-s.clocks);
}
function masked(){
  const dormant={kind:"machine",width:0,rows:[
    {delay:1,next:0,emit:false,matrix:[]},{delay:17,next:0,emit:true,matrix:[]}]};
  const spec={nodes:[unit(1),dormant,unit(113,true,3),sorter(37,[lane(109,1)])],
    wires:[edge(0,1,jump(1),257,0),edge(0,2,digit("xor",13),19,5),edge(0,2,digit("add",5),47,13),
      edge(0,2,digit("add",9),1000000000,999999997),edge(0,2,digit("set",3),999999937,71234)]};
  const {p,s,query}=trial(spec);
  s.parts[0].pulses=257n*wide;s.parts[0].rounds=257n*wide;
  const g=p.hierarchy(s);
  for(const k of [0n,1n,18n,94n,256n]){
    const x=structuredClone(s);
    x.parts[0].pulses+=k;x.parts[0].rounds+=k;
    const hit=257n-k+17n,w=pulse(1);
    const r=query(x,1333n,w);
    assert.equal(r.hit.t,hit);
    assert.equal(query(x,hit-1n,w).hit,null);
    same(g.advance(x,1333n,w),r);
    query(x,1201n);
  }
  const hidden=trial({nodes:[unit(1),unit(257)],wires:[]});
  assert.equal(hidden.query(hidden.s,3000n,pulse(1)).hit.t,257n);
  const arrival=trial({nodes:[unit(1),sorter(2,[lane(4093,1)])],wires:[]});
  const w={node:1,event:"full"};
  assert.equal(arrival.query(arrival.s,5000n,w).hit.t,4093n);
  const residue=trial({nodes:[unit(1),dormant],wires:[edge(0,1,jump(1),257)]});
  assert.equal(residue.query(residue.s,3000n,pulse(1)).hit.t,274n);
  const payload=trial({nodes:[unit(1,true,1)],wires:[]});
  assert.equal(payload.query(payload.s,3917n).state.parts[0].x[0],13);
}
function sizes(){
  for(const n of [16,17,63,65,255,512]){
    const nodes=seq(n,i=>unit(1+i%7,true,i%16));
    const wires=seq(n,i=>edge(i,(i+1)%n,i%3?digit("add",(i+1)%16):jump(0),2+i%3,i%2));
    const {s,query}=trial({nodes,wires});
    const t=BigInt(Math.min(167,Math.floor(99999/n)));
    query(s,t);query(s,t,pulse(n-1));
  }
  const nodes=[unit(1),unit(1),unit(11,false),unit(8,false)];
  const wires=seq(4096,i=>edge(i%2,2+i%2,digit(i%4<2?"set":"add",i%13)));
  for(const order of [wires,wires.slice().reverse()]){
    const {s,query}=trial({nodes,wires:order});
    const v=query(s,2n).state;
    assert(v.counts.every(c=>c===2n));
    const x=[0,0];
    for(const w of order){
      const i=w.to-2;
      x[i]=w.action.op==="set"?w.action.value:(x[i]+w.action.value)%16;
    }
    assert.deepEqual(x,v.parts.slice(2).map(p=>p.x[0]));
  }
  const ties=trial({nodes:[sorter(37,seq(16,()=>lane(1,65535)))],wires:[]});
  ties.s.parts[0].q.fill(65534);
  for(const [event,t] of [["full",1n],["blocked",2n]]){
    const r=ties.query(ties.s,49n,{node:0,event});
    assert.equal(r.hit.t,t);
    assert.deepEqual(r.hit.lanes,seq(16,i=>i));
  }
}
function overflows(){
  const wires=seq(4096,()=>edge(0,1,{op:"deliver",lane:0}));
  const {p,s,query}=trial({nodes:[unit(1),sorter(1,[lane(1,1)])],wires});
  const v=s.parts[1],watch={node:1,event:"blocked"};
  v.packing=false;v.enabled[0]=false;v.q[0]=1;v.blocked[0]=wide;
  const tick=query(s,1n,watch).state;
  const t=1000000000n,expected=structuredClone(s);
  expected.t=t;
  expected.counts.fill(t);
  expected.parts[0].rounds=t;expected.parts[0].pulses=t;
  expected.parts[1].blocked[0]+=BigInt(wires.length)*t;
  expected.calls=t*tick.calls;expected.clocks=t*tick.clocks;
  const r=p.orbit(s,t,watch);
  same(r,{state:expected,hit:null});
  assert(r.work.skipped>0n);
  stats.jumps++;stats.rejectedDeposits=String(BigInt(wires.length)*t);
}
function limits(){
  const {p,s,query,a}=trial({nodes:[unit(9),sorter(4,[lane(1,1)])],wires:[]});
  const end=1n<<4096n;
  const x=structuredClone(s);x.t=end-3n;
  query(x,2n);
  const y=structuredClone(s);y.parts[1].q[0]=1;y.parts[1].blocked[0]=end-1n;
  query(y,0n);
  const invalid=structuredClone(s);invalid.parts[0].age=9;
  const changed=structuredClone(s);changed.parts[0].pulses=1n;
  for(const f of [p.native,p.orbit,p.advance,a.advance]){
    for(const args of [[s,-1n],[s,1],[s,1n,{node:1,event:"pulse"}],[x,3n],[y,1n],[changed,1n],[invalid,1n]]){
      const snap=structuredClone(args);
      assert.throws(()=>f(...args));
      assert.deepEqual(args,snap);
      stats.refusals++;
    }
  }
  query(s,21n);
}
function apps(){
  for(const [spec,watch] of [[factory().spec,{node:2,event:"blocked"}],[grid().spec,{node:2,event:"blocked"}]]){
    const {s,query,p}=trial(spec);
    const a=query(s,730n),b=query(s,730n,watch);
    if(b.hit){
      const x=query(s,b.hit.t-1n,watch);
      assert.equal(x.hit,null);
      same(query(x.state,1n,watch),b);
    }
    const w=p.edit(query(s,120n).state,2,{op:"pack",value:false});
    const c=query(w,610n,watch);
    assert(c.hit);
    assert.notDeepEqual(c.state,a.state);
    query(w,610n);
  }
}
composite();masked();sizes();overflows();limits();apps();
console.log(JSON.stringify(stats));
