"use strict";
const assert=require("node:assert/strict");
const L=require("../web/lattice.js");
const H=require("../../helix/web/helix.js");
const {draw,oracle}=require("../../strata/lab/depth.js");
const unit=(delay,m=1,b=1)=>({kind:"machine",width:1,rows:[{delay,next:0,emit:true,matrix:[[m,b]]}]});
const link=(from,to,every,op,value)=>({from,to,event:"pulse",every,action:{op,value,digit:0}});
const stats={comparisons:0,rejected:0,nonlinear:0,verified:0};
function same(a,b){
  assert.deepEqual(a.state,b.state);
  assert.deepEqual(a.hit,b.hit);
  stats.comparisons++;
}
function reject(f){
  assert.throws(f,RangeError);stats.rejected++;
}
for(let xor=0;xor<16;xor++)for(let m=0;m<16;m++){
  const spec={nodes:[unit(1,m,7)],wires:[link(0,0,3,"xor",xor)]};
  const p=L.compile(spec),s=p.initial();
  s.parts[0].x[0]=(m+xor)%16;
  const a=p.anchor(s,12345n),v=p.verifyAnchor(s,a.proof());
  if(![0,7,8,15].includes(xor)){
    reject(()=>H.compile(spec).anchor(s,12345n));stats.nonlinear++;
  }
  const q=a.info();
  assert.equal(q.bound,q.controlLead+q.controlPeriod*4n);
  for(const t of [q.lead+q.period-1n,q.lead+q.period,12345n]){
    same(v.advance(s,t),p.native(s,t));
  }
  const t=1n<<3024n;
  same(a.advance(s,t),p.orbit(s,t));
  const claim=a.proof();claim.lead++;
  reject(()=>p.verifyAnchor(s,claim));
  stats.verified++;
}
{
  const p=L.compile({nodes:[unit(2,5),unit(3,3)],wires:[link(0,1,11,"xor",5),link(1,0,5,"add",4)]});
  const s=p.initial(),t=70000n,q=p.session({profiles:1});
  const test=(source,d,w)=>{
    const r=q.advance(source,d,w);
    same(r,p.native(source,d,w));
    return r;
  };
  const a=test(s,t);
  assert.equal(a.work.route,"orbit");
  a.state.parts[0].x[0]^=1;a.state.counts[0]++;
  const z=structuredClone(s);
  z.parts[0].rounds=130n;z.parts[0].pulses=110n;
  z.parts[1].rounds=100n;z.parts[1].pulses=5n;
  z.t=1n<<1000n;z.calls=49n;z.clocks=99n;z.counts=[12n,36n];
  const b=test(z,t);
  assert.equal(b.work.route,"cached");
  b.state.parts[0].x[0]^=4;b.state.counts[0]++;
  assert.equal(test(z,t+9n).work.route,"prefix");
  assert.equal(test(z,t+9n).work.route,"cached");
  test(z,t+9n,{node:0,event:"pulse"});
  for(const mutate of [x=>x.parts[1].x[0]^=4,x=>x.parts[1].pulses++,x=>x.parts[1].age++,
    x=>x.parts[1].x[0]^=1,x=>x.parts[1].rounds++]){
    const u=structuredClone(z);mutate(u);test(u,t+9n);
  }
  assert.equal(q.info().profiles,1);
  const snapshot=q.info().requests;
  const invalid=structuredClone(z);invalid.parts[0].age=2;
  reject(()=>q.advance(invalid,t+9n));
  reject(()=>q.advance(s,t,{node:1,event:"full"}));
  reject(()=>q.advance(z,(1n<<4096n)-1n));
  reject(()=>p.session({reuse:"true"}));
  assert.equal(snapshot,q.info().requests);
  const nc=p.session({reuse:false});
  for(let i=0;i<4;i++){
    const r=nc.advance(z,t);
    same(r,p.native(z,t));
    assert(!["cached","prefix"].includes(r.work.route));
  }
  const last=p.session({uses:2});
  last.advance(z,t);last.advance(z,t*2n);
  assert.equal(last.info().trials+last.info().anchors,0);
  const session=p.session();
  const w={node:1,event:"pulse"},far=1n<<3444n;
  same(session.advance(z,far),p.orbit(z,far));
  same(session.advance(z,far,w),p.native(z,12n,w));
  assert.equal(session.info().trials,1);
}
{
  const {spec,first,period,payload,...other}=draw("development",5);
  const p=L.compile(spec),s=p.initial();
  payload.forEach((v,i)=>s.parts[i].x[0]=v);
  const t=first+period*(1n<<2030n)+45n;
  const a=p.advance(s,t);
  assert.equal(a.work.route,"hierarchy");
  assert.deepEqual(a.state,oracle({spec,first,period,payload,...other},s,t));
}
{
  const spec={nodes:[unit(1)],wires:[link(0,0,500003,"xor",3),link(0,0,500004,"xor",2)]};
  const p=L.compile(spec),s=p.initial(),q=p.session({reuse:false});
  const expected=p.native(s,30000n);
  for(let i=0;i<4;i++)same(q.advance(s,30000n),expected);
  assert.equal(q.info().trials,1);assert.equal(q.info().declined,1);
}
{
  const ds=[5,7,11,13,17];
  const p=L.compile({nodes:ds.map(d=>unit(1)),wires:ds.map((d,i)=>link(i,(i+1)%ds.length,d,"add",2))});
  const q=p.session({uses:6}),s=p.initial();
  const a=q.advance(s,60000n);
  assert.equal(a.work.route,"feedback");
  same(a,p.native(s,60000n));
}
console.log(JSON.stringify(stats));
