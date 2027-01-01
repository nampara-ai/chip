"use strict";
const assert=require("node:assert/strict");
const api=require("../web/steward.js");
const {program,clean,oracle}=require("../../weave/tests/span.js");
const {chain}=require("../../weave/tests/graph.js");
const {example}=require("../../context/train/fit.js");
const {same}=require("../../weighted/tests/deep.js");
const far=(1n<<768n)+17n;
function checkGraph(p){
  const v=p.info(),nodes=new Map(v.graph.map(x=>[x.id,x]));
  assert.equal(v.graph.length,nodes.size);
  assert.equal(v.graph.length,v.roots);
  assert(v.roots<=v.limits.roots&&v.live<=v.limits.slots*2);
  assert(v.keys<=4*v.limits.roots&&v.retained<=v.capacity);
  assert.equal(v.retained,v.graph.reduce((s,x)=>s+x.slots,0));
  for(const x of v.graph){
    assert.equal(x.pins,v.graph.filter(y=>y.parent===x.id).length);
    assert.equal(x.depth,x.parent===null?0:nodes.get(x.parent).depth+1);
  }
  return v;
}
function play(engine){
  const b=program(2),p=opts=>engine.compile(b.devices,b.wires,"steward",opts);
  const tape=[];
  function feed(q,s,t=far){
    const r=q.measureBig([s],t),v=checkGraph(q);
    tape.push([clean(r),r.work.admission,r.work.evicted,r.work.projected,r.work.search,v.graph,v.wait]);
    return r;
  }
  const zero=b.seed(0,0),x=p({slots:2});
  assert.equal(feed(x,zero,1n).work.retained,2);
  const discard=feed(x,zero);
  assert.equal(discard.work.admission,"bypass");
  assert.equal(discard.work.evicted,1);
  assert.equal(x.info().dropped,1);
  assert.equal(x.info().retained,0);
  const y=p({roots:2,project:false});
  const start=i=>{const s=b.seed(0,0);s.ram[15]=i;return s};
  for(const i of [0,1,0,1])feed(y,start(i));
  assert.equal(feed(y,start(2)).work.admission,"bypass");
  assert.deepEqual(y.info().graph.map(x=>x.id),[1,2]);
  for(let i=0;i<6;i++)feed(y,start(0));
  assert.equal(feed(y,start(3)).work.admission,"admit");
  assert.deepEqual(y.info().graph.map(x=>x.id),[1,4]);
  const z=p({roots:4,project:false});
  for(let i=0;i<16;i++)feed(z,start(i));
  assert(z.info().disabled>0&&z.info().scans>=3);
  const a=p({roots:1});
  for(let i=0;i<16;i++){
    const s=start(i),r=feed(a,s);
    assert.equal(r.states[0].ram[15],i);
    assert.equal(r.work.admission,i?"resident":"admit");
    assert.equal(r.work.built>0,i===0);
    if(i)assert.equal(r.work.evicted,0);
  }
  const c=chain(true),u=engine.compile(c.devices,c.wires,"steward",{roots:8,slots:16});
  for(let i=0;i<20;i++){
    const s=c.seed(255-i)[0],q=feed(u,s);
    same(q,engine.compile(c.devices,c.wires,"scalar").measureBig([s],BigInt(i+1)));
  }
  const pins=p({roots:2,project:false,adaptive:false});
  feed(pins,zero);
  feed(pins,b.seed(1,0));
  assert.equal(pins.info().graph[0].pins,1);
  feed(pins,start(5));
  assert.equal(pins.info().graph[0].pins,0);
  const pub=program(2);
  pub.devices[0].publish=1n<<4n;
  const w=engine.compile(pub.devices,pub.wires,"steward",{roots:3});
  const f=feed(w,pub.seed(0,0)),g=feed(w,pub.seed(1,0));
  assert(g.work.shared&&g.work.interior);
  assert.equal(g.work.search,"interior");
  assert.equal(f.elapsed,g.elapsed);
  assert.notDeepEqual(g.counts,f.counts);
  assert.deepEqual(f.states,g.states);
  const stop=Number(g.elapsed);
  for(const n of [stop-1,stop,stop+1]){
    const s=[pub.seed(1,0)];
    same(w.run(s,n),engine.compile(pub.devices,pub.wires,"scalar").run(s,n));
  }
  return tape;
}
function limits(){
  const b=program(1),p=(opt,mode="auto")=>api.compile(b.devices,b.wires,mode,opt);
  for(const cfg of [{roots:0},{roots:65},{roots:1.5},{slots:0},{slots:8193},{slots:null},
    {uses:-1},{uses:1n},{share:0},{interior:1},{project:"no"},{adaptive:null}])assert.throws(()=>p(cfg));
  for(const n of [-1,2**48+1,NaN,1n])assert.throws(()=>p().run([b.seed(0,0)],n),RangeError);
  for(const n of [-1n,1,undefined])assert.throws(()=>p().measureBig([b.seed(0,0)],n),RangeError);
  const s=[b.seed(1,3)];
  assert.throws(()=>p({},"scalar").runBig(s,far),api.Refusal);
  const plan=p(),c=plan.certificate(s);
  assert.deepEqual(c.passive,[4,5,6,7,8,9,10,11,12,13,14,15]);
  c.passive.push(0);
  b.devices[0].rom.fill(0);
  const q=plan.measureBig(s,far),x=structuredClone(q);
  q.states[0].ram[1]^=1;q.counts.fill(0n);
  const v=plan.info();
  v.passive.push(0);v.graph[0].frequency=500;
  assert.deepEqual(clean(plan.measureBig(s,far)),clean(x));
  assert.equal(plan.info().graph[0].frequency,2);
  const bad=program(2);
  bad.devices[0].watches[0].ram=[[15,15,0]];
  assert.throws(()=>api.compile(bad.devices,bad.wires,"steward").certificate(s),/unowned/);
  const fallback=api.compile(bad.devices,bad.wires,"compiled").run(s,3);
  same(fallback,api.compile(bad.devices,bad.wires,"scalar").run(s,3));
  assert.match(fallback.work.stewardRefusal,/unowned/);
  const cut=api.compile([{rom:[0,240],watches:[],publish:0n}],[]).measure(s,1);
  assert.equal(cut.work.cuts,1);
  assert.equal(cut.work.rounds,0);
  assert.equal(cut.elapsed,256);
}
function decision(){
  const b=example(7,7),s=[b.start];
  const make=opts=>api.compile(b.devices,b.wires,"auto",opts);
  const a=make(),v=make({uses:100});
  assert.equal(a.measure(s,1).work.mode,"dense");
  assert.equal(a.info().builds,0);
  const n=2048;
  const r=a.run(s,n),q=v.run(s,n);
  assert.equal(r.work.mode,"dense");
  assert.equal(q.work.mode,"steward");
  same(r,q);
  const {rent,price}=r.work.selection;
  const expected=Math.ceil(price/rent);
  for(let i=2;i<=expected;i++){
    const x=a.run(s,n);
    assert.equal(x.work.mode,i===expected?"steward":"dense");
    same(r,x);
  }
  assert.equal(a.run(s,n).work.selection.reason,"ready");
  assert.equal(a.measureBig(s,1n).work.steps,a.measureBig(s,1n).elapsed);
  const d=program(13),k=api.compile(d.devices,d.wires,"steward",{adaptive:false});
  k.measureBig([d.seed(0,0)],far);
  const y=d.seed(1,0);
  const t=k.measureBig([y],far);
  assert.equal(k.info().join.source.rounds,1n<<54n);
  assert.deepEqual(clean(t),oracle(d,y).evaluate(far,0n));
  return {expected,comparisons:t.work.searches};
}
if(require.main===module){
  const records=play(api).length;
  limits();
  console.log(JSON.stringify({records,...decision()}));
}
module.exports={play,checkGraph};
