"use strict";
const A=require("../web/axis.js");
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
console.log(JSON.stringify(stats));
