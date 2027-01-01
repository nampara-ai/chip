"use strict";
const assert=require("node:assert/strict");
const M=require("../web/mosaic.js");
const {factory,grid}=require("../app/scenarios.js");
const leaf=period=>({kind:"machine",width:1,rows:[{next:0,emit:true,delay:period,matrix:[[1,1]]}]});
const edge=(from,to,action)=>({from,to,action,event:"pulse"});
function ring(a,b){
  const part=d=>({...leaf(d),rows:[{next:1,delay:d,emit:true,matrix:[[3,1]]},{next:0,delay:a+b,emit:false,matrix:[[7,4]]}]});
  const go={op:"goto",value:0};
  return M.compile({nodes:[part(a),part(b)],wires:[edge(1,0,go),edge(0,1,go)]});
}
const stats={snapshots:0,queries:0,products:0,edits:0};
const equal=(a,b)=>{
  assert.deepEqual(a.state,b.state);
  assert.deepEqual(a.hit,b.hit);
  stats.queries++;
};
function autonomy(){
  const a=ring(3,5),b=ring(4,7),c=M.compile({nodes:[leaf(13)],wires:[]});
  const p=M.compose([M.compose([a,b]),c]);
  const joint=p.relations.tensor(p.relations.independent([0,1],[4]),p.relations.independent([2,3],[4]));
  assert.equal(p.relations.unaffected(joint,1,4),true);
  const s=p.initial(),product=p.product(s);
  assert.deepEqual(product.info().groups.map(g=>g.period),[8n,11n,13n]);
  const t=(1n<<300n)+7n;
  const long=product.advance(s,t);
  assert(long.work.groups.every(g=>g.copies>0n));
  for(let k=0;k<5;k++){
    const hit={node:k,event:"pulse"};
    equal(product.advance(s,t,hit),p.direct(s,500n,hit));
    const z=structuredClone(s);
    z.parts[k].x[0]=k+6;
    for(const delta of [1n,8n,99n,1139n]){
      equal(product.advance(z,delta),p.direct(z,delta));stats.products++;
    }
  }
  const one=p.advance(s,214n);
  assert(one.work.cuts>30);assert.equal(one.work.spans[4],1);
  assert.equal(one.state.parts[4].pulses,214n/13n);
  assert.equal(long.state.parts[4].pulses,t/13n);
  const fork=p.edit(s,0,{op:"goto",value:1});
  equal(product.advance(fork,341n),p.direct(fork,341n));
  const bad=M.compose([a,c],[{from:[0,0],to:[1,0],event:"pulse",action:{op:"goto",value:0}}]);
  assert.throws(()=>bad.relations.independent([0],[2]));
  const timer=M.compile({nodes:[leaf(9),leaf(7)],wires:[{...edge(0,1,{op:"xor",digit:0,value:8}),every:15,phase:7}]});
  const w=timer.advance(timer.initial(),t),n=t/9n,h=(n+7n)/15n;
  assert.equal(w.work.commuted,h);
  assert.equal(w.state.parts[1].x[0],Number(t/7n%16n)^Number(h%2n)*8);
  assert.equal(w.work.cuts,0);
  const auto=p.adaptive({uses:12});
  for(const dt of [50n,400n,721n,1500n,3900n,6400n])equal(auto.advance(s,dt),p.direct(s,dt));
  assert(auto.info().trials>0&&auto.info().compiled>0);
  const invalid=structuredClone(s);
  invalid.parts[0].age=3;
  assert.throws(()=>p.advance(invalid,9n));
  assert.throws(()=>p.advance(s,1n<<4096n));
  assert.throws(()=>p.edit(s,1,{op:"add",digit:1,value:1}));
  assert.throws(()=>p.advance(s,1n,{event:"blocked",node:0}));
  const capped=M.compile(a.program,{budget:1});
  assert.throws(()=>capped.advance(capped.initial(),100n),/budget/);
  equal(capped.adaptive().advance(capped.initial(),100n),a.direct(a.initial(),100n));
}
function histories(){
  const p=M.compose([M.compile(factory().spec),M.compile(grid().spec)]),h=p.history();
  const a=h.local(7,201n);
  const branch=h.fork(11n);
  branch.edit(73n,2,{op:"pack",value:false});
  assert.deepEqual(branch.local(7,201n),a);
  assert.equal(branch.info().reused,1);
  a.x[0]^=1;
  assert.notDeepEqual(branch.local(7,201n),a);
  const point=branch.at(114n);
  equal({state:point,hit:null},p.direct(branch.at(73n),41n));
  assert.notDeepEqual(h.at(114n),point);
  let s=p.initial();
  const edits=[];
  for(let i=1;i<=48;i++){
    const t=BigInt(i*5),node=i%2?2:6,act={op:"pack",value:!!(i&2)};
    const before=p.direct(s,t-s.t);
    s=p.edit(before.state,node,act);
    edits.push([t,node,act]);stats.edits++;
    assert.deepEqual(h.edit(t,node,act),s);
    for(let j=0;j<8;j++){assert.deepEqual(h.local(j,t),s.parts[j]);stats.snapshots++}
    if(i%8===0)assert.deepEqual(h.checkpoint(t),s);
  }
  assert.equal(h.occurrences().length,54);
  for(const t of [0n,2n,77n,155n,313n]){
    for(const watch of [{node:1,event:"shipped"},{node:2,event:"blocked"},{node:5,event:"pulse"}]){
      let v=h.at(t),r=null;
      for(const [at,j,cmd] of edits)if(at>t){
        r=p.direct(v,at-v.t,watch);
        if(r.hit)break;
        v=p.edit(r.state,j,cmd);
      }
      if(!r?.hit)r=p.direct(v,400n-v.t,watch);
      equal(h.observe(t,400n,watch),r);
    }
  }
  const sample=h.fork(78n);
  assert.deepEqual(sample.at(78n),h.at(78n));
  assert.throws(()=>h.edit(12n,0,{op:"pack",value:true}));
  const first=h.at(87n);first.parts[3].x[0]^=1;
  assert.notDeepEqual(h.at(87n),first);
}
function limits(){
  const row=emit=>({next:1,delay:1,emit,matrix:[[1,0]]});
  const nodes=[{kind:"machine",width:1,rows:[row(false),row(true)]},leaf(1)];
  const p=M.compile({nodes,wires:[edge(1,1,{op:"goto",value:0})]},{budget:1});
  const s=p.initial(),law=p.certify(s,p.discover(s)),w={node:0,event:"pulse"};
  const answer=law.advance(s,5n,w);
  assert.equal(answer.hit.t,2n);
  assert.equal(answer.work.prelude.cuts+answer.work.cuts,2);
  equal(answer,p.direct(s,5n,w));
  const ceiling=1n<<4096n;
  const q=M.compile({nodes:[leaf(6)],wires:[]});
  const x=q.initial();x.t=ceiling-5n;
  assert.equal(q.discover(x),null);
  equal(q.product(x).advance(x,4n),q.direct(x,4n));
  const z=M.compile({nodes:[{kind:"cell",config:{period:1,lanes:[{period:1,capacity:1}]}}],wires:[]});
  const y=z.initial();y.parts[0].shipped[0]=ceiling-1n;
  const g=z.product(y);
  equal(g.advance(y,1n),z.direct(y,1n));
  assert.throws(()=>g.advance(y,3n),RangeError);
}
autonomy();histories();limits();
console.log(JSON.stringify(stats));
