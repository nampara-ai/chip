"use strict";
const assert=require("node:assert/strict");
const engine=require("../web/weave.js");
const direct=require("../../dispatch/web/compiler.js");
function program(w){
  const rom=[],watches=[],wires=[];
  for(let i=0;i<w+3;i++){
    rom.push(176+i,i===w?112:17,192+i,i===w?245:i===w+2?0:229,i?248:252,0,0,0);
    watches.push({op:[255,192+i]});
    wires.push({source:0,target:0,digit:0,trigger:1n<<BigInt(i),field:"reg",index:0,
      scale:0,bias:0,mode:i===w+2?"set":"add"});
  }
  watches.push({op:[255,192+w],ram:[[w,15,8]]});
  wires.push({...wires[0],trigger:1n<<BigInt(w+3)});
  const seed=(lag,delta)=>({pc:0,regs:16,flags:0,ram:Array.from({length:16},(_,i)=>i===w?lag:i===0?delta:0)});
  return {devices:[{rom,watches,publish:0n}],wires,seed,w,L:16n**BigInt(w)};
}
function oracle(board,s){
  const {devices,wires,w,L}=board;
  const dense=direct.compile(devices,wires,"dense");
  const delta=BigInt(s.ram[0]),lag=s.ram[w],depth=lag?4-Math.log2(lag):0;
  function charge(n){
    let a=n+delta;
    const counts=[n];
    for(let i=1;i<=w;i++){a/=16n;counts.push(a)}
    counts.push(a,a/16n);
    const clocks=counts.reduce((v,x)=>v+5n*x,0n);
    counts.push(lag&&a>=BigInt(depth-1)?1n:0n);
    return {clocks,counts,rounds:n};
  }
  function evaluate(n,extra){
    const prev=n?n-1n:0n,a=charge(prev),b=charge(n);
    const state=structuredClone(s);
    let digits=prev+delta;
    for(let i=0;i<w;i++){state.ram[i]=Number(digits%16n);digits/=16n}
    state.ram[w]=digits>=4n?0:(lag<<Number(digits))&15;
    state.ram[w+1]=Number(digits%16n);
    state.ram[w+2]=Number(digits/16n%16n);
    const ticks=b.clocks+extra-a.clocks;
    assert(ticks>=0n&&ticks<=160n);
    const q=dense.run([state],Number(ticks));
    return {states:q.states,elapsed:b.clocks+extra,rounds:n,partial:extra,
      counts:q.counts.map((v,i)=>BigInt(v)+a.counts[i]),hits:q.hits};
  }
  return {charge,evaluate,L};
}
const clean=q=>({states:q.states,elapsed:q.elapsed,rounds:q.work.rounds,partial:q.work.partial,counts:q.counts,hits:q.hits});
function run(){
  const stats={programs:0,matched:0,answers:0,scalar:0,peakProbes:0,examples:[]};
  for(const w of [1,2,3,5,8,10,12,13]){
    stats.programs++;
    const b=program(w),a=b.seed(0,0),r=oracle(b,a),huge=10n**130n+7n;
    const p=engine.compile(b.devices,b.wires,"weave",{roots:8,slots:64});
    const plain=engine.compile(b.devices,b.wires,"weave",{interior:false});
    for(const plan of [p,plain]){
      assert.deepEqual(clean(plan.measureBig([a],huge)),r.evaluate(huge,0n));
      stats.answers++;
    }
    for(const [lag,delta] of [[1,0],[2,3],[4,15]]){
      const s=b.seed(lag,delta),ref=oracle(b,s);
      const target=BigInt(4-Math.log2(lag))*b.L;
      const start=target-BigInt(delta),cost=ref.charge(start);
      const out=p.measureBig([s],huge),cut=p.info().join;
      assert.equal(cut.kind,"interior");
      assert.equal(cut.id,1);
      assert.deepEqual(cut.source,cost);
      assert.deepEqual(cut.donor,r.charge(target));
      assert.deepEqual([cut.state],ref.evaluate(start,0n).states);
      assert.notDeepEqual(ref.evaluate(start-1n,0n).states,r.evaluate(target-1n,0n).states);
      assert(out.work.searches<=4*(w+1)+1);
      stats.peakProbes=Math.max(stats.peakProbes,out.work.searches);
      const q=plain.measureBig([s],huge);
      assert.deepEqual(clean(q),clean(out));
      const boundary=plain.info().join;
      assert.equal(boundary.source.rounds,16n*b.L-BigInt(delta));
      if(lag===1)stats.examples.push({w,rounds:start,clocks:cut.source.clocks,probes:out.work.searches,
        anchor:boundary.source.clocks,earlier:boundary.source.clocks-cut.source.clocks});
      stats.matched++;
      for(const n of [0n,1n,start-1n,start,start+1n,16n*b.L-BigInt(delta),huge,256n*b.L*huge+start]){
        const e=ref.evaluate(n,0n);
        assert.deepEqual(clean(p.measureBig([s],n)),e);
        for(const extra of [0n,1n,4n]){
          const x=p.runBig([s],e.elapsed+extra);
          assert.deepEqual(clean(x),ref.evaluate(n,extra));
          assert.equal(x.work.shared,e.elapsed+extra>cost.clocks);
          assert.equal(x.work.reusedClocks,x.work.shared?e.elapsed+extra-cost.clocks:0n);
        }
        stats.answers+=4;
      }
      if(w<=2){
        const d=direct.compile(b.devices,b.wires,"dense");
        for(let i=0n;i<=start+1n;i++){
          const e=ref.evaluate(i,0n);
          const full=d.run([s],Number(e.elapsed));
          assert.deepEqual(full.states,e.states);
          assert.deepEqual(full.counts.map(BigInt),e.counts);
          stats.scalar++;
        }
      }
    }
  }
  return stats;
}
if(require.main===module)console.log(JSON.stringify(run(),(_,v)=>typeof v==="bigint"?String(v):v,2));
module.exports={program,oracle,clean};
