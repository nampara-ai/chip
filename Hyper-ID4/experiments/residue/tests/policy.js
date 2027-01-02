"use strict";
const A=require("../web/residue.js");
const {session}=require("../web/policy.js");
const assert=require("node:assert/strict");
const stats={comparisons:0,floors:0,blocked:0,rejections:0,escalations:0};
const range=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const row=(next,delay,emit=true,matrix=[[1,0]])=>({next,delay,emit,matrix});
const machine=rows=>({kind:"machine",rows,width:rows[0].matrix.length});
const link=(from,to,every,action,phase=0)=>({from,to,every,action,phase,event:"pulse"});
const add=value=>({op:"add",digit:0,value});
const jump={op:"goto",value:0};
const single=(rows,every,command)=>A.compile({nodes:[machine(rows)],wires:[link(0,0,every,command)]});
function same(actual,expected){
  assert.deepEqual(actual.state,expected.state);
  assert.deepEqual(actual.hit,expected.hit);
  stats.comparisons++;
  return actual.work;
}
function refuse(f){
  assert.throws(f,RangeError);
  stats.rejections++;
}
function literal(rows,d,s){
  const seen=new Map();
  let {q,age,pulses}=s;
  for(let t=0;;t++){
    const key=[q,age,pulses%BigInt(d)].join(",");
    if(seen.has(key))return BigInt(t-seen.get(key));
    seen.set(key,t);
    const r=rows[q];
    if(++age===r.delay){
      age=0;
      q=r.next;
      if(r.emit)pulses++;
    }
  }
}
for(let mask=0;mask<8;mask++)for(let next=0;next<3;next++){
  const rows=[row(1,1,!!(mask&1)),row(2,3,!!(mask&2)),row(next,4,!!(mask&4))];
  for(const d of [1,2,3,4,7,13,83,131]){
    const p=single(rows,d,add(0));
    for(let start=0;start<3;start++){
      const z=p.initial(),u=z.parts[0],t=435n;
      u.q=start;u.age=rows[start].delay-1;
      u.pulses=56n;u.rounds=57n;
      const floor=literal(rows,d,u),q=p.session();
      const b=p.orbit(z,t),a=same(q.advance(z,t),b);
      const h=q.info().history[0];
      assert.equal(BigInt(h.floor),floor);
      assert.equal(q.info().noSkip,Number(2n*floor>t));
      if(2n*floor>t){
        assert.equal(b.work.skipped,0n);
        assert.equal(a.route,"native");
        stats.blocked++;
      }
      stats.floors++;
    }
  }
}
{
  const p=single([row(0,1)],512,add(0)),s=p.initial();
  for(const t of [1023n,1024n,1025n]){
    const q=p.session();
    same(q.advance(s,t),p.native(s,t));
    assert.equal(q.info().noSkip,Number(t<1024n));
  }
  const spec={nodes:[machine([row(0,2)]),machine([row(0,3)])],
    wires:[link(0,1,7,add(2),6),link(1,0,5,add(5)),link(0,1,4,add(7))]};
  const q=A.compile(spec),v=q.initial(),u=q.session();
  same(u.advance(v,1900n),q.native(v,1900n));
  assert.equal(u.info().history[0].floor,"840");
}
{
  const p=single([row(0,1,true,[[1,1]])],193,jump),s=p.initial(),charges=[];
  const meter=(v,cap)=>{
    const g=p.feedback(v,cap);
    const spent=g.cost();
    for(const k of ["steps","work","tape","lifts","space"])assert(spent[k]>=0&&spent[k]<=cap[k]);
    charges.push({cap,spent});
    return g;
  };
  const q=session(p,meter,true,{reuse:false}),t=1500n;
  const answer=p.native(s,t);
  for(let j=0;j<4;j++)same(q.advance(s,t),answer);
  const before=q.info();
  assert.equal(before.sampledCuts,6000);
  assert.equal(before.history[0].direct,1500);
  assert.equal(before.trials,1);
  assert.equal(before.interrupted,1);
  assert.equal(before.deferred,2);
  assert.equal(charges[0].spent.reason,"steps limit");
  assert(charges[0].cap.steps<193);
  assert.equal(before.history[0].spent,before.units);
  const far=(1n<<4095n)+73n;
  const r=q.advance(s,far);
  same(r,p.orbit(s,far));
  assert.equal(r.work.route,"feedback");
  const after=q.info();
  assert.equal(after.trials,2);
  assert.equal(after.raised,1);
  assert.equal(after.capped,1);
  assert(after.estimate>before.estimate);
  assert.equal(charges[1].spent.steps,193);
  assert.equal(charges[1].spent.accepted,true);
  assert(after.history[0].attempt>=2*before.history[0].attempt);
  same(q.advance(s,far+1n),p.orbit(s,far+1n));
  assert.equal(q.info().trials,2);
  stats.escalations++;
}
{
  const p=single([row(0,1)],5,{op:"xor",digit:0,value:5});
  const s=p.initial(),q=p.session({profiles:1}),t=30000n;
  const run=(z,d,w)=>same(q.advance(z,d,w),p.native(z,d,w));
  const r=q.advance(s,t);
  assert.equal(r.work.route,"orbit");
  r.state.parts[0].x[0]=7;
  r.state.counts[0]++;
  const z=structuredClone(s);
  z.parts[0].pulses=75n;z.parts[0].rounds=81n;
  z.t=1n<<2048n;z.counts=[94n];z.calls=123n;z.clocks=19n;
  assert.equal(run(z,t).route,"cached");
  assert.equal(run(z,t+5n).route,"prefix");
  assert.equal(run(z,t+5n).route,"cached");
  run(z,t+5n,{node:0,event:"pulse"});
  for(const adjust of [v=>v.x[0]^=4,v=>v.x[0]^=1,v=>v.pulses++]){
    const y=structuredClone(z);
    adjust(y.parts[0]);
    run(y,t+5n);
  }
  const counters=q.info();
  assert.equal(counters.profiles,1);
  counters.history[0].attempt=23;
  counters.routes.prefix=40;
  assert.notEqual(q.info().history[0].attempt,23);
  assert.equal(q.info().routes.prefix,1);
  const bad=structuredClone(z);bad.parts[0].age=1;
  refuse(()=>q.advance(bad,t));
  refuse(()=>q.advance(z,t,{node:0,event:"blocked"}));
  refuse(()=>q.advance(z,1n<<4096n));
  refuse(()=>p.session({profiles:65}));
  refuse(()=>p.session({reuse:"yes"}));
  assert.equal(q.info().requests,counters.requests);
  const u=p.session({reuse:false});
  for(let j=0;j<6;j++)same(u.advance(z,t),p.native(z,t));
  assert.equal(u.info().routes.cached+u.info().routes.prefix,0);
}
{
  const matrix=range(11,i=>range(12,j=>+(i===j)));
  const p=single([row(0,1,true,matrix)],512,add(0)),z=p.initial(),t=511n+512n*100n;
  const q=p.session({uses:6,reuse:false});
  assert.equal(same(q.advance(z,t),p.native(z,t)).route,"orbit");
  const a=same(q.advance(z,t),p.native(z,t));
  assert.equal(a.route,"anchor");
  assert.equal(q.info().anchors,1);
  assert.equal(q.info().anchorChecks,1023);
  assert.equal(a.skipped,51200n);
  const far=1n<<3193n;
  same(q.advance(z,far),p.orbit(z,far));
  same(q.advance(z,far,{node:0,event:"pulse"}),p.native(z,1n,{node:0,event:"pulse"}));
  for(let i=0;i<11;i++){
    const y=structuredClone(z);y.parts[0].x[i]=4;
    same(q.advance(y,t+1n),p.native(y,t+1n));
  }
}
{
  const p=single([row(0,1,true,[[1,1]])],9973,jump),s=p.initial();
  const q=p.session({uses:80,reuse:false});
  for(let j=0;j<18;j++){
    const t=BigInt(420+200*j);
    same(q.advance(s,t),p.native(s,t));
  }
  assert(q.info().raised>=1);
  assert(q.info().deferred>=1);
  assert(q.info().interrupted>=1);
  assert(q.info().history[0].growth===4);
}

{
  const p=single([row(0,1)],5,{op:"xor",digit:0,value:5});
  const q=p.session({meter:true}),s=p.initial(),t=12000n;
  refuse(()=>p.session({meter:7}));
  q.advance(s,t);
  same(q.advance(s,t),p.native(s,t));
  same(q.advance(s,t+1n),p.native(s,t+1n));
  const far=(1n<<4096n)-1n;
  same(q.advance(s,far),p.orbit(s,far));
  const r=q.info().avoided;
  assert.equal(r.measured,3);
  assert.equal(r.paid,"1");
  assert.equal(BigInt(r.lower),far+2n*t);
  assert.equal(r.lower,r.upper);
  JSON.stringify(q.info());
}
{
  const p=A.compile({nodes:[machine([row(0,3)]),machine([row(0,4)])],
    wires:[link(0,1,5,{op:"xor",digit:0,value:5}),link(1,0,7,add(2))]});
  const q=p.session({meter:true}),s=p.initial(),w={node:1,event:"pulse"};
  same(q.advance(s,1n<<4070n,w),p.native(s,4n,w));
  let exact=1n;
  for(let i=0;i<24;i++){
    const u=structuredClone(s),d=BigInt(17000+i);
    u.parts[0].x[0]=4*(i%4);
    u.parts[1].x[0]=4*(i%3);
    const b=p.native(u,d),a=same(q.advance(u,d),b);
    assert.equal(a.route,"feedback");
    exact+=BigInt(b.work.cuts);
  }
  const info=q.info();
  assert.equal(info.avoided.measured,25);
  assert(BigInt(info.avoided.lower)<exact&&exact<BigInt(info.avoided.upper));
  assert.equal(info.trials,1);
}

{
  const p=single([row(1,2,true,[[3,5]]),row(0,1,true,[[7,1]])],263,{op:"xor",digit:0,value:3});
  const s=p.initial(),q=p.session({profiles:2,meter:true});
  for(let i=0;i<600;i++){
    const z=structuredClone(s),u=z.parts[0];
    u.q=i&1;
    u.age=u.q?0:i>>1&1;
    u.pulses=u.rounds=BigInt(i);
    u.x[0]=i%16;
    const t=BigInt(430+i%17);
    const old=structuredClone(z);
    const a=q.advance(z,t);
    same(a,p.native(z,t));
    assert.deepEqual(z,old);
    assert.equal(q.info().history.length,Math.min(i+1,2));
    assert(!["cached","prefix"].includes(a.work.route));
    if(i%10===0){
      const v=q.advance(z,t);
      assert.equal(same(v,a).route,"cached");
      v.state.parts[0].x.fill(0);
    }
  }
  assert.equal(q.info().avoided.measured,60);
}
function assembly(linked=false,stride=1,delay=1,base=3){
  const w=4*stride,rows=range(w,i=>range(w+1,j=>j===w?i+4:j===i?base:linked&&j===(i+1)%w?1:0));
  const wires=[59,61,67,71].map((d,i)=>link(0,0,d,{op:"xor",digit:i*stride,value:3},i));
  return A.compile({nodes:[machine([row(0,delay,true,rows),row(1,delay,true,rows)])],wires});
}
{
  const p=assembly(),s=p.initial(),duration=48000n;
  const on=p.session({uses:4,reuse:false,meter:true});
  const off=p.session({uses:4,reuse:false,probe:false});
  refuse(()=>p.session({probe:0}));
  const test=(q,x,t)=>same(q.advance(x,t),p.native(x,t));
  assert.equal(test(off,s,duration).route,"native");
  assert.equal(off.info().probeTrials,0);
  assert.equal(test(on,s,duration).route,"feedback");
  const a=on.info();
  assert.equal(a.probeTrials,1);
  assert.equal(a.probeBuilds,1);
  assert(a.probeUnits>0);
  assert.equal(a.probeReuses,0);
  assert.equal(a.plans[0].spent,a.probeUnits);
  const v=structuredClone(s);
  v.t=1n<<113n;v.calls=9n;
  v.parts[0].pulses=v.parts[0].rounds=59n*61n*67n*71n;
  v.parts[0].x[2]^=4;
  v.counts.fill(11n);
  assert.equal(test(on,v,duration+1n).route,"feedback");
  assert.equal(on.info().probeReuses,0);
  const z=structuredClone(v);
  z.parts[0].x[2]^=1;
  assert.equal(test(on,z,duration+2n).route,"feedback");
  const b=on.info();
  assert.equal(b.probeReuses,1);
  assert.equal(b.probeTrials,1);
  assert.equal(b.probeBuilds,2);
  b.plans[0].model.setup=0;
  b.traffic.fill(0);
  assert(on.info().plans[0].model.setup>0);
  assert.deepEqual(on.info().traffic,[1,0]);
  const y=structuredClone(z);y.parts[0].pulses++;y.parts[0].rounds++;
  test(on,y,3n*duration);
  assert.equal(on.info().probeTrials,2);
  assert.equal(on.info().plans.length,2);
  assert.equal(on.info().probeReuses,1);
  const checkout=p.session({profiles:1,reuse:false});
  for(const x of [s,y,s])test(checkout,x,duration);
  assert.equal(checkout.info().plans.length,1);
  assert.equal(checkout.info().probeTrials,3);
  stats.discovery=b.probeBuilds;
}
{
  const p=assembly(),s=p.initial(),offers=[];
  function staged(origin,cap){
    offers.push(cap);
    if(offers.length===1)return {cost:()=>({accepted:false,reason:"steps limit",steps:cap.steps,space:0,lifts:0,tape:0,work:0})};
    return p.probe(origin,cap);
  }
  const q=session(p,()=>assert.fail("uncached construction"),true,{reuse:false},staged);
  for(const t of [20000n,20000n,25000n,180000n])same(q.advance(s,t),p.native(s,t));
  const a=q.info();
  assert.equal(offers.length,2);
  assert(offers[1].steps>2*offers[0].steps-1);
  assert.equal(a.probeDeclined,1);
  assert.equal(a.probeBuilds,1);
  assert.equal(a.probeUnits,a.plans[0].spent);
  assert.equal(a.trials,1);
  assert.equal(a.routes.feedback,1);
  assert.deepEqual(a.traffic,[1,1,1]);
}
{
  const rows=range(110,i=>row((i+1)%110,1,true,[[1,1]]));
  const p=A.compile({nodes:[machine(rows)],wires:[link(0,0,67,add(1)),link(0,0,71,add(7))]});
  const s=p.initial(),offers=[];
  function staged(v,cap){
    const g=p.probe(v,cap),record=g.cost();
    for(const k in cap)assert(record[k]>=0&&record[k]<=cap[k]);
    offers.push({cap,record});
    return g;
  }
  const q=session(p,p.feedback,true,{reuse:false},staged);
  for(const t of [4000n,4000n,250000n,250001n])same(q.advance(s,t),p.native(s,t));
  assert.equal(offers.length,2);
  const [a,b]=offers;
  assert.equal(a.record.reason,"steps limit");
  assert.equal(a.record.steps,a.cap.steps);
  assert.equal(b.record.steps,rows.length);
  assert(b.record.accepted);
  assert.equal(q.info().trials,1);
  assert.equal(q.info().probeBuilds,1);
  assert.equal(q.info().routes.feedback,2);
}
{
  const periods=[37,41,47];
  stats.graphs=0;
  for(let mask=0;mask<64;mask++){
    let k=0;
    const m=range(3,i=>range(4,j=>i===j?1:j===3?0:mask>>k++&1));
    const connected=(a,b)=>m[a][b]||m[a][3-a-b]&&m[3-a-b][b];
    const edges=[];
    for(let i=0;i<3;i++)for(let j=0;j<i;j++){
      if(connected(i,j)&&connected(j,i))edges.push(periods[i]*periods[j]);
    }
    const wires=periods.map((d,i)=>link(0,0,d,{op:"xor",digit:i,value:1}));
    const p=A.compile({nodes:[machine([row(0,1,true,m)])],wires}),s=p.initial(),q=p.session();
    same(q.advance(s,4300n),p.native(s,4300n));
    const period=edges.length>1?2048:edges[0]??0;
    assert.equal(q.info().surcharge,2*4**3*period);
    assert.equal(q.info().probeTrials,Number(period===0));
    stats.graphs++;
  }
}
{
  const p=assembly(true,1,1,2),s=p.initial();
  const q=p.session({reuse:false,uses:2});
  for(const t of [100000n,100001n,100002n])same(q.advance(s,t),p.native(s,t));
  const a=q.info();
  assert.equal(a.probeTrials,0);
  assert.equal(a.trials,0);
  assert.equal(a.surcharge,2*2048*5**3);
}
{
  const p=assembly(true,2,1,2),s=p.initial();
  const q=p.session({reuse:false,uses:2});
  for(const t of [100000n,100001n,100002n])same(q.advance(s,t),p.native(s,t));
  const a=q.info();
  assert.equal(a.probeTrials,1);
  assert.equal(a.probeReuses,2);
  assert.equal(a.probeDeferred,3);
  assert.equal(a.probeBuilds,0);
  assert.equal(a.surcharge,0);
  const last=q.info();
  last.plans[0].spent=0;
  assert(q.info().plans[0].spent>0);
}
{
  const p=assembly(false,1,2),s=p.initial();
  const q=p.session({uses:5,reuse:false});
  for(const [index,age] of [[0,0],[1,0],[1,1],[0,1],[0,0]]){
    s.parts[0].q=index;
    s.parts[0].age=age;
    same(q.advance(s,160000n),p.native(s,160000n));
  }
  const a=q.info();
  assert.equal(a.probeTrials,4);
  assert.equal(a.probeBuilds,4);
  assert.equal(a.probeReuses,0);
}
{
  const p=assembly(),s=p.initial();
  for(const churn of [false,true]){
    const q=p.session({uses:3,reuse:false});
    s.parts[0].x[0]=0;
    same(q.advance(s,2600n),p.native(s,2600n));
    if(churn)s.parts[0].x[0]++;
    same(q.advance(s,5500n),p.native(s,5500n));
    assert.equal(q.info().probeTrials,churn?0:1);
  }
}
{
  const p=A.compile({nodes:[machine([row(0,1,true,[[1,3]])]),machine([row(0,2,true,[[3,7]])]),
    machine([row(0,3,true,[[1,3]])])],wires:[link(0,2,11,add(5)),link(1,2,13,add(7))]});
  const s=p.initial(),q=p.session({uses:1});
  const far=(1n<<230n)+13n;
  const f=q.advance(s,far);
  assert.equal(f.work.route,"feedback");
  const near=p.native(s,13n);
  const resumed=p.feedback(near.state);
  assert(resumed.info().accepted);
  same(f,resumed.advance(near.state,far-13n));
  same(q.advance(s,far,{node:2,event:"pulse"}),p.native(s,3n,{node:2,event:"pulse"}));
  assert.equal(q.info().trials,1);
}
function loop(coupled){
  const spec=structuredClone(assembly(coupled,2).program);
  spec.nodes[0].rows.pop();
  return A.compile(spec);
}
{
  const p=loop(false),q=p.session({uses:5,reuse:false});
  const sequence=[[6200n,0,"native"],[29000n,0,"feedback"],[55000n,1,"native"],[42000n,2,"native"],
    [63000n,3,"native"],[90000n,4,"feedback"],[5200n,4,"feedback"]];
  for(const [t,k,method] of sequence){
    const s=p.initial(),u=s.parts[0];
    u.pulses=u.rounds=BigInt(k);
    u.x[3]=k;
    assert.equal(same(q.advance(s,t),p.native(s,t)).route,method);
    if(t===6200n)assert.equal(q.info().profiles,0);
  }
  const h=q.info();
  assert.equal(h.cold,1);
  assert.equal(h.repriced,2);
  assert.equal(h.probeTrials,2);
  assert.equal(h.trials,2);
  assert(!h.memory);
  assert.equal(h.noSkip,h.cold+h.priced);
  assert(h.priorQuote>0);
  stats.cold=h.cold;
  stats.repriced=h.repriced;
  const invalid=p.initial();
  invalid.parts[0].x[0]=16;
  const once=p.session({reuse:false});
  refuse(()=>once.advance(invalid,7000n));
  assert.equal(once.info().requests,0);
}
{
  stats.memory=0;
  for(const p of [assembly(true),assembly(true,2),loop(true)]){
    const s=p.initial();
    const f=p.feedback(s);
    assert.equal(f.info().local[0].type,"Memory");
    for(const reuse of [true,false]){
      const q=p.session({uses:5,reuse});
      for(let v=0;v<4;v++){
        const x=structuredClone(s),d=100000n+BigInt(v);
        x.parts[0].x[1]=v;
        x.counts.fill(BigInt(v));
        x.t=1n<<BigInt(200+v);
        const r=same(q.advance(x,d),p.native(x,d));
        assert.equal(r.route,"feedback");
        stats.memory++;
      }
      const h=q.info();
      assert.equal(h.shared,3);
      assert.equal(h.probeTrials,1);
      assert.equal(h.trials,1);
      assert(h.memory);
      assert.equal(h.surcharge,0);
      const y=p.initial();
      y.parts[0].pulses=y.parts[0].rounds=1n;
      same(q.advance(y,100001n),p.native(y,100001n));
      assert.equal(q.info().trials,2);
    }
  }
  const p=loop(true),s=p.initial(),q=p.session({uses:8,reuse:false}),off=p.session({uses:8,reuse:false,probe:false});
  for(const t of [3700n,3200n,4100n]){
    const native=p.native(s,t);
    const a=same(q.advance(s,t),native);
    same(off.advance(s,t),native);
    assert.equal(a.route,"feedback");
  }
  assert.equal(q.info().probeBuilds,1);
  assert.equal(off.info().probeTrials,0);
}
{
  const spec=structuredClone(loop(true).program);
  spec.nodes[0].rows[0].matrix=range(8,i=>range(9,j=>+(i===1&&(j===1||j===2))));
  const p=A.compile(spec),s=p.initial(),q=p.session({uses:6,reuse:false});
  s.parts[0].x[1]=1;
  const g=p.probe(s);
  assert(g.cost().accepted);
  assert.equal(g.info().groups[0].memory,undefined);
  for(const t of [22000n,27000n])same(q.advance(s,t),p.native(s,t));
  assert(q.info().memory);
  stats.falseHint=1;
}
if(process.argv[2]!=="--faults")console.log(JSON.stringify(stats));
if(process.argv[2]==="--faults"){
  const fs=require("node:fs"),path=require("node:path");
  const {spawnSync}=require("node:child_process");
  const root=path.resolve(__dirname,"..");
  const tmp=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"residue-"));
  const dir=path.join(tmp,"residue");
  const target=path.join(dir,"web","policy.js");
  const mutants=[
    ["payload guard","if(!compatible(digits,input))return;","if(false)return;"],
    ["cap escalation","row.attempt*2","0"],
    ["disabled reuse","if(reuse)row.saved=checkpoint(s,result,t);","row.saved=checkpoint(s,result,t);"],
    ["wire offsets","input.counts[j]+c","c"],
    ["probe build","if(slot)stats.probeBuilds++;","if(slot)stats.probeBuilds+=0;"],
    ["probe escalation","2*slot.attempt","0"],
    ["wrong probe key","const control=key;",'const control="";'],
    ["probe bypass","slot.plan.feedback(s,cap)","feedback(s,cap)"],
    ["coupling","surcharge??=memory?0:pressure(nodes,wires);","surcharge=0;"],
    ["unstable horizon","threshold?survival(horizon):horizon","horizon"],
    ["period boundary","const noSkip=2n*row.floor>t;","const noSkip=2n*row.floor>=t;"],
    ["ignore observed price","offer<price+priorQuote","offer<price"],
    ["memory price","if(g.memory){","if(false){"],
    ["unconditional hint","Boolean(plan.memoryHint?.())","true"],
    ["cold grant","Math.min(threshold,estimate)","0"],
    ["low profile sharing","if(row!==resident)stats.shared++;","if(row!==resident)stats.shared+=0;"],
    ["recent law guard","resident?.law?.matches(s)","resident?.law"]
  ];
  function run(){
    const r=spawnSync(process.execPath,["tests/policy.js"],{cwd:dir,encoding:"utf8",timeout:60000});
    if(r.error)throw r.error;
    return r;
  }
  try{
    fs.mkdirSync(path.join(dir,"tests"),{recursive:true});
    fs.copyFileSync(__filename,path.join(dir,"tests","policy.js"));
    fs.cpSync(path.join(root,"web"),path.join(dir,"web"),{recursive:true});
    for(const name of ["mosaic","strata","helix","lattice","axis","spectrum"]){
      fs.symlinkSync(path.resolve(root,"..",name),path.join(tmp,name),"dir");
    }
    const original=fs.readFileSync(target,"utf8");
    const plain=run();
    assert.equal(plain.status,0,plain.stderr);
    assert.deepEqual(JSON.parse(plain.stdout),stats);
    for(const [label,source,broken] of mutants){
      assert.equal(original.split(source).length,2,label);
      fs.writeFileSync(target,original.replace(source,broken));
      const trial=run();
      assert.equal(trial.status,1,label);
      assert(trial.stderr.includes("AssertionError [ERR_ASSERTION]")&&trial.stderr.includes("tests/policy.js:"),label+" "+trial.stderr.slice(0,240));
    }
    fs.writeFileSync(target,original);
    const after=run();
    assert.equal(after.status,0,after.stderr);
    assert.equal(after.stdout,plain.stdout);
    console.log(JSON.stringify({...stats,faults:mutants.map(([name])=>name)}));
  }finally{
    fs.rmSync(tmp,{recursive:true,force:true});
  }
}
