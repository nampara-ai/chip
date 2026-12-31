"use strict";
const assert=require("node:assert/strict");
const {compile,Refusal}=require("../web/weave.js");
const dense=require("../../dispatch/web/compiler.js");
const {example,reference}=require("../../context/tests/orbits.js");
const {answer,compare}=require("../../confluence/tests/edits.js");
const {program,clean}=require("./span.js");
function audit(p){
  const v=p.info(),nodes=v.graph;
  const map=new Map(nodes.map(a=>[a.id,a]));
  assert.equal(map.size,v.roots);
  assert(v.roots<=v.limits.roots);
  assert(v.retained<=v.capacity&&v.live<=v.capacity*2);
  assert.equal(v.retained,nodes.reduce((s,a)=>s+a.slots,0));
  assert.equal(v.id,nodes.at(-1).id);
  for(const a of nodes){
    assert(a.slots>=1);
    assert.equal(a.pins,nodes.filter(x=>x.parent===a.id).length);
    let count=0,x=a;
    while(x.parent!==null){
      x=map.get(x.parent);
      assert(x&&x.tail&&x.tail===a.tail&&++count<map.size);
    }
    assert.equal(count,a.depth);
  }
  return v;
}
function chain(publish=false){
  const watches=[[],[[0,15,15]],[[0,15,15],[1,15,15]]].map(ram=>({op:[255,177],ram}));
  const devices=[{rom:[176,177,254],watches,publish:publish?4n:0n}];
  const wires=[[1n,0,1],[2n,1,1],[4n,0,-1],[4n,1,-1]].map(([trigger,digit,bias])=>({
    source:0,target:0,digit,trigger,mode:"add",field:"ram",index:1,scale:0,bias}));
  const base={pc:0,regs:0,flags:0,ram:Array(16).fill(0)};
  const d=dense.compile(devices,wires,"dense");
  const seed=i=>d.run([base],3*i).states;
  return {devices,wires,seed,d};
}
function deep(api,stats){
  const far=10n**144n+555n;
  for(const pub of [false,true]){
    const {devices,wires,seed,d}=chain(pub);
    const p=api.compile(devices,wires,"weave",{roots:64,slots:128});
    for(let i=0;i<64;i++){
      const s=seed(255-i),q=p.runBig(s,far),v=audit(p);
      assert.equal(v.retained,2*(1+i));
      assert.equal(v.roots,i+1);
      assert.equal(q.work.built,1);
      assert.equal(q.work.hops,i);
      assert.equal(q.work.depth,i);
      assert.equal(q.work.reusedClocks,i?q.elapsed-3n:0n);
      assert.equal(q.work.joined,i>0);
      assert.equal(v.join?.id??0,i);
      stats.maxDepth=Math.max(stats.maxDepth,i);
      const long=3*i+2,final=d.run(s,long);
      assert.equal(q.elapsed,pub?BigInt(long):far);
      assert.equal(q.hits[0],pub?4n:0n);
      if(pub)assert.deepEqual(q.states,final.states);
      else{
        const last=d.run(s,3*i+Number(far%3n));
        assert.deepEqual(q.states,last.states);
        assert.equal(q.work.rounds,far/3n);
        assert.equal(q.work.partial,far%3n);
      }
      const ticks=q.elapsed;
      const after=(ticks+1n)/3n-BigInt(i);
      assert.deepEqual(q.counts,[(ticks+1n)/3n,after+BigInt(Math.floor(i/16)),after,after]);
      stats.far++;
      for(let t=3*i+3;t>=0;t--){
        const a=p.run(s,t),z=d.run(s,t);
        for(const k of ["elapsed","states","hits","counts"])assert.deepEqual(a[k],z[k]);
        assert.equal(a.work.hops,Math.min(i,Math.floor(Math.max(0,t-1)/3)));
        assert.equal(a.work.reusedClocks,i?Math.max(0,z.elapsed-3):0);
        stats.chains++;
      }
      for(const n of [0,1,i,i+1,i+3]){
        const a=p.measure(s,n),z=d.run(s,3*n);
        for(const k of ["elapsed","states","hits","counts"])assert.deepEqual(a[k],z[k]);
        assert.equal(a.work.hops,Math.min(i,Math.max(0,n-1)));
        stats.chains++;
      }
      if(v.join){
        v.join.state.ram.fill(2);v.join.source.counts.fill(0n);
        v.graph[0].pins=300;
        if(v.cycle)v.cycle.start=-12n;
        assert.deepEqual(clean(p.runBig(s,far)),clean(q));
      }
    }
    const v=p.runBig(seed(191),far);
    assert.equal(v.work.evicted,2);
    assert.equal(v.work.hops,62);
    assert.equal(v.work.built,3);
    assert.equal(audit(p).roots,63);
  }
}
function sequence(stats){
  for(let id=0;id<768;id++){
    const b=example(id),s=b.state;
    const options={roots:3+id%6,slots:400,interior:id%5!==0,share:id%11!==0};
    const p=compile(b.devices,b.wires,"weave",options);
    const states=[s];
    for(let j=0;j<5;j++){
      const m=structuredClone(s);
      if(j===4)m.flags^=1;
      else m.ram[(id+3*j)&15]^=1<<((id+j)%4);
      states.push(m);
    }
    const records=states.map(state=>reference({...b,state}));
    const big=(1n<<401n)+BigInt(id);
    for(const x of [0,1,2,3,1,4,5,1,0]){
      const st=states[x],o=records[x];
      const q=compare(p,st,o,(id+x)%2===1,big);
      const v=audit(p);
      stats.calls++;
      stats.joins+=Number(q.work.joined);
      stats.inside+=Number(q.work.joined&&q.work.interior);
      stats.evictions+=q.work.evicted;
      stats.hops+=Number(q.work.hops>1);
      if(v.join){
        const t=v.join.source.clocks,k=v.join.source.rounds;
        const a=answer(o,true,k);
        assert.deepEqual(a.states,[v.join.state]);
        assert.equal(a.elapsed,t);
        assert.deepEqual(a.counts,v.join.source.counts);
        for(const round of [false,true]){
          const center=round?k:t;
          for(const n of [center+1n,center,center?center-1n:0n,big+1n]){
            const r=compare(p,st,o,round,n);
            assert.equal(r.work.shared,n>center);
            assert.equal(r.work.reusedClocks,n>center?r.elapsed-t:0n);
            stats.calls++;
          }
        }
      }
    }
    stats.images++;
  }
}
function limits(stats){
  const b=program(2),build=cfg=>compile(b.devices,b.wires,"weave",cfg);
  for(const cfg of [{roots:0},{roots:65},{roots:Infinity},{slots:-1},{slots:8193},{slots:1.5},
    {slots:1n},{roots:null},{share:0},{interior:"yes"}]){
    assert.throws(()=>build(cfg),/range|graph/);
    stats.invalid++;
  }
  for(const slots of [1,2,5,15]){
    const p=build({slots}),s=[b.seed(1,0)];
    assert.throws(()=>p.runBig(s,1n<<140n),e=>e instanceof Refusal&&e.message==="graph slot budget");
    assert.equal(audit(p).retained,slots);
    assert.equal(p.run(s,0).elapsed,0);
    const r=compile(b.devices,b.wires,"compiled",{slots}).run(s,20);
    const d=dense.compile(b.devices,b.wires,"dense").run(s,20);
    for(const k of ["states","hits","counts","elapsed"])assert.deepEqual(r[k],d[k]);
    if(slots===1)assert.equal(r.work.weaveRefusal,"graph slot budget");
    stats.guards++;
  }
  const p=build({roots:1,slots:32});
  for(let i=0;i<5;i++){
    const y=b.seed(1,i);y.regs+=0x100*(i%3);
    const q=p.runBig([y],10n**90n);
    assert(!q.work.joined&&!q.work.shared);
    assert.equal(audit(p).live,Math.min(i+1,2)*18);
  }
}
if(require.main===module){
  const stats={images:0,calls:0,joins:0,inside:0,hops:0,evictions:0,maxDepth:0,chains:0,far:0,invalid:0,guards:0};
  deep(require("../web/weave.js"),stats);limits(stats);sequence(stats);
  for(const [k,v] of Object.entries(stats))assert(v>0,k);
  console.log(JSON.stringify(stats));
}
module.exports={chain,audit};
