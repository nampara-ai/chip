"use strict";
const assert=require("node:assert/strict");
const S=require("../../strata/web/strata.js");
const H=require("../web/helix.js");
const {factory,grid}=require("../../mosaic/app/scenarios.js");
const {draw,oracle}=require("../../strata/lab/depth.js");
const row=(delay,emit=true,matrix=[[5,3]])=>({delay,emit,next:0,matrix});
const unit=(delay,matrix)=>({kind:"machine",width:1,rows:[row(delay,true,matrix)]});
const link=(from,to,every,action={op:"goto",value:0})=>({from,to,event:"pulse",every,action});
const stats={comparisons:0,refusals:0};
function same(u,v){
  assert.deepEqual(u.state,v.state);assert.deepEqual(u.hit,v.hit);stats.comparisons++;
}
function reject(f){assert.throws(f);stats.refusals++}
function parity(){
  for(const spec of [factory().spec,grid().spec]){
    const p=H.compile(spec),s=p.initial();
    const g=p.feedback(s);
    assert(!g.info().accepted);assert.equal(g.info().reason,"cell");
    const ref=S.compile(spec);
    for(const w of [null,{event:"shipped",node:2}])for(const dt of [0n,11n,144n]){
      same(p.advance(s,dt,w),ref.direct(s,dt,w));
      same(g.advance(s,dt,w),ref.direct(s,dt,w));
    }
  }
  const left=H.compile({nodes:[unit(2)],wires:[]}),right=H.compile({nodes:[unit(3)],wires:[]});
  const p=H.compose([left,right],[link([0,0],[1,0],3),link([1,0],[0,0],4)]);
  const s=p.initial(),spec=structuredClone(p.program);
  assert.deepEqual(s,S.compile(spec).initial());
  const q=H.compile(spec,{proof:p.proof()});
  const a=p.feedback(s);
  assert(a.info().accepted);
  assert.deepEqual(p.verifyFeedback(s,a.proof()).proof(),a.proof());
  for(const t of [1n,141n,904n])same(q.advance(s,t),p.direct(s,t));
  const bad=p.proof();
  bad.links=[];
  reject(()=>H.compile(spec,{proof:bad}));
  spec.nodes[0].rows[0].delay=0;
  reject(()=>H.compile(spec));
  same(p.advance(s,47n),p.direct(s,47n));
  for(const k of ["uses","profiles","attempts","fake"])reject(()=>p.session({[k]:0}));
  for(const x of [-1n,1n<<4096n,3,NaN])reject(()=>p.advance(s,x));
  reject(()=>a.advance(s,123n,{event:"blocked",node:1}));
  reject(()=>a.advance(s,123n,{event:"pulse",node:5}));
  reject(()=>p.anchor(s,1n<<35n));
}
function dispatch(){
  const spec={nodes:[unit(1,[[1,1]])],wires:[link(0,0,187,{op:"add",digit:0,value:2})]};
  const p=H.compile(spec),s=p.initial(),t=177777n;
  const policy=p.session({profiles:1,uses:2});
  for(const d of [t,t+1n,t+15n,t+11n])same(policy.advance(s,d),p.native(s,d));
  assert(policy.info().routes.feedback+policy.info().routes.anchor>0);
  const edited=structuredClone(s);
  edited.parts[0].x[0]=3;
  same(policy.advance(edited,t),p.native(edited,t));
  for(const w of [{node:0,event:"pulse"},null]){
    same(policy.advance(s,t,w),p.native(s,t,w));
    same(policy.advance(s,77n,w),p.direct(s,77n,w));
  }
  edited.parts[0].pulses=edited.parts[0].rounds=51n;
  same(policy.advance(edited,t),p.native(edited,t));
  assert.equal(policy.info().profiles,1);
  const q=H.compile({nodes:[unit(1)],wires:[link(0,0,1000000000)]});
  const u=q.initial(),r=q.session();
  const v=q.native(u,30000n);
  for(let i=0;i<3;i++)same(r.advance(u,30000n),v);
  assert.equal(r.info().trials,1);assert.equal(r.info().declined,1);
  const session=p.session(),far=(1n<<4015n)+667n;
  const z=session.advance(s,far);
  assert.equal(z.work.route,"feedback");
  same(z,p.orbit(s,far));
  same(session.advance(s,far,{event:"pulse",node:0}),p.direct(s,4n,{event:"pulse",node:0}));
  const b=structuredClone(s);
  b.parts[0].age=1;
  reject(()=>session.advance(b,far));
  same(session.advance(s,t),p.native(s,t));
  assert.equal(session.info().trials,1);
  const y=session.info();y.routes.feedback=999;
  assert(session.info().routes.feedback<999);
}
function deep(){
  const g=draw("development",3),p=H.compile(g.spec),s=p.initial();
  for(let i=0;i<g.payload.length;i++)s.parts[i].x[0]=g.payload[i];
  const t=g.first+g.period*(1n<<1024n)+113n;
  const z=p.advance(s,t);
  assert.equal(z.work.route,"hierarchy");
  assert.deepEqual(z.state,oracle(g,s,t));
}
parity();dispatch();deep();
console.log(JSON.stringify(stats));
