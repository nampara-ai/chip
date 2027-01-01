"use strict";
const assert=require("node:assert/strict");
const {create}=require("../../continuity/web/scalar.js");
const {prepare}=require("../../confluence/web/stages.js");
const F=require("../web/foundry.js");
const {pack,write}=require("../web/packet.js");
const C=require("../../chronicle/web/chronicle.js");
const Dense=require("../../dispatch/web/compiler.js");
const {sample,generator}=require("../lab/discovery.js");
const {reference}=require("./oracle.js");
const load=require("../../../build/foundry/foundry.node");
function check(r,y,guard=true){
  assert.deepEqual(r.states,y.states);
  assert.deepEqual(r.hits,y.hits);
  assert.deepEqual(r.counts,y.counts);
  assert.equal(r.elapsed,y.elapsed);
  assert.equal(r.complete,true);
  assert.equal(r.status,y.hits[0]?"published":"deadline");
  assert.equal(r.work.folded+r.work.steps,r.elapsed);
  if(guard){
    assert.equal(r.work.mode,"native-law");
    assert.equal(r.work.rounds,y.work.rounds);
    assert.equal(r.work.partial,y.work.partial);
  }
}
function campaign(seed,n){
  const totals={seed,roms:n,dense:0,splits:0,edits:0,bridges:0,publications:0,wide:0,
    silent:0,transient:0,evictions:0,wideMax:0,maxPeriod:0};
  for(let i=0;i<n;i++){
    const {source,ram,observation}=sample(seed,i),r=generator(seed+"n",i);
    const a=F.build(source,observation),s=[{...a.start[0],ram}],saved=structuredClone(s);
    const p=F.infer(a.devices,[],s,{profiles:2}),d=Dense.compile(a.devices,[],"dense");
    const scalar=create(prepare(a.devices,[]));
    const run=(state,n)=>{
      const ref=d.run(state,n),y=scalar(structuredClone(state[0]),n,false,Number,0);
      assert.deepEqual(ref.states,y.states);
      assert.deepEqual(ref.hits,y.hits);
      assert.equal(ref.elapsed,y.elapsed);
      return y;
    };
    const base=p.run(s,65536);
    check(base,run(s,65536));totals.dense++;
    totals.transient+=Number(base.work.lead>0);
    totals.maxPeriod=Math.max(totals.maxPeriod,base.work.period);
    if(!base.hits[0])totals.silent++;
    const budgets=new Set([0,1,255,256,257,base.elapsed-1,base.elapsed,base.elapsed+1,65536+r(65536)]);
    for(const k of [0,1,2,17,255,257,555]){
      const x=p.measure(s,k);
      check(x,run(s,x.elapsed));totals.dense++;
      if(!x.hits[0])assert.equal(x.work.rounds,k);
      for(const z of [-1,0,1])if(x.elapsed+z>=0)budgets.add(x.elapsed+z);
    }
    for(const t of budgets){
      const v=p.run(s,t);
      check(v,run(s,t));totals.dense++;
      if(v.hits[0])totals.publications++;
    }
    const k=r(80),first=p.run(s,k);
    if(!first.hits[0]){
      const tail=p.run(first.states,2109);
      check(tail,d.run(first.states,2109),false);
      const full=p.run(s,k+2109);
      assert.deepEqual(tail.states,full.states);
      assert.equal(tail.elapsed+k,full.elapsed);
      assert.deepEqual(tail.hits,full.hits);
      totals.splits++;
      const edit=structuredClone(first.states);
      edit[0].ram[r(16)]^=1+r(15);
      check(p.run(edit,802),d.run(edit,802),false);totals.edits++;
    }
    if(!base.hits[0]){
      const bits=65+r(320),t=(1n<<BigInt(bits))+BigInt(r(65536));
      totals.wideMax=Math.max(bits+1,totals.wideMax);
      for(const mode of [false,true]){
        const y=reference(a,s,t,source.controls,mode),out=mode?p.measureBig(s,t):p.runBig(s,t);
        assert.deepEqual(out.states,y.states);
        assert.equal(out.elapsed,y.elapsed);assert.equal(out.work.rounds,y.rounds);
        assert.equal(out.work.partial,BigInt(y.partial));
        assert.equal(out.work.steps+out.work.folded,out.elapsed);
        totals.wide++;
      }
    }else{
      const y=p.runBig(s,1n<<4095n);
      assert.deepEqual(y.states,base.states);assert.deepEqual(y.hits,base.hits);
      assert.equal(y.elapsed,BigInt(base.elapsed));
    }
    for(let k=0;k<6;k++){
      const x=structuredClone(s);
      x[0].ram[source.controls[0]]^=k;
      const t=1459+r(1000);
      check(p.run(x,t),run(x,t));totals.dense++;
    }
    const again=p.run(s,65536);
    check(again,run(s,65536));totals.dense++;
    assert.deepEqual(s,saved);
    totals.bridges+=p.info().bridges;totals.evictions+=p.info().evictions;
  }
  return totals;
}
function test(){
  const d=require("../../chronicle/evidence/period.json"),a=C.build(d.source),p=F.compile(a.devices,[],a.proof);
  const old=C.compile(a.devices,[],a.proof);
  assert.deepEqual(p.run(d.s,d.deadline).states,d.state);
  for(let i=0;i<16;i++){
    const s=structuredClone(d.s);s[0].ram[d.source.control]=i;
    for(const t of [1,256,65536,2**48])check(p.run(s,t),old.run(s,t));
    check(p.measure(s,2**40),old.measure(s,2**40));
    check(p.runBig(s,(1n<<88n)-1n),old.runBig(s,(1n<<88n)-1n));
  }
  const source={entry:253,controls:[4,13],body:[["xor",4,13],["bias",4,1],["add",13,4],["add",2,3]]};
  const mask=(1n<<63n)+1n;
  const withHits=F.build(source,{watches:Array.from({length:64},()=>({pc:[255,253]})),publish:mask});
  const v=F.compile(withHits.devices,[],withHits.proof),s=withHits.start;
  const hit=v.measureBig(s,1n);
  assert.equal(hit.hits[0],mask);
  assert.equal(hit.work.partial,0n);assert.equal(hit.work.rounds,1n);
  assert.deepEqual(hit.states,Dense.compile(withHits.devices,[],"dense").run(s,Number(hit.elapsed)).states);
  const u=F.build({controls:[1],body:[["wait",1],["bias",9,7]]});
  const x=F.compile(u.devices,[],u.proof),max=(1n<<4096n)-1n;
  const big=x.measureBig(u.start,max);
  assert.equal(big.elapsed,max*BigInt(u.proof.rows[0].cost));assert.equal(big.states[0].ram[9],9);
  for(const k of [31,32,33,63,64,65,127,128,129,256,4095]){
    const t=(1n<<BigInt(k))-1n;
    const w=x.runBig(u.start,t),cost=BigInt(u.proof.rows[0].cost);
    assert.equal(w.work.rounds,t/cost);
    assert.deepEqual(w.states,Dense.compile(u.devices,[],"dense").run(u.start,Number(t%(cost*16n))).states);
  }
  assert.throws(()=>x.runBig(u.start,max+1n),RangeError);
  assert.throws(()=>x.runBig(u.start,-1n),RangeError);
  assert.throws(()=>x.run(u.start,2**48+1),RangeError);
  assert.throws(()=>x.measure(u.start,2**40+1),RangeError);
  assert.throws(()=>F.compile(a.devices,[],a.proof,{powerBits:1}).run(d.s,d.deadline),F.Refusal);
  assert.throws(()=>F.compile(a.devices,[],a.proof,{profiles:0}),RangeError);
  const bad=structuredClone(d.s);bad[0].regs++;
  check(p.run(bad,1234),Dense.compile(a.devices,[],"dense").run(bad,1234),false);
  assert.equal(p.info().guardMisses,1);
  const cold=F.compile(a.devices,[],a.proof,{profiles:1,powerBits:0});
  cold.run(d.s,1);
  const changed=structuredClone(d.s);
  changed[0].ram[d.source.control]^=1;
  assert.throws(()=>cold.measure(changed,17),F.Refusal);
  assert.equal(cold.run(d.s,1).work.built,0);
  assert.equal(cold.info().evictions,0);
  assert.throws(()=>p.runBig(cold.run(d.s,1).states,max+1n),RangeError);
  const snapshot=p.certificate();
  a.devices[0].rom.fill(0);snapshot.rows[0].cost++;
  assert.deepEqual(p.run(d.s,d.deadline).states,d.state);
  const image=pack(u.proof),execute=load(image);
  for(const b of [null,{},Buffer.alloc(10),Buffer.alloc(1624)])assert.throws(()=>execute(b));
  for(const [i,value] of [[0,3],[1,16],[6,16],[10,0],[272,16],[274,0],[276,2],[280,1],[288,16],[543,0]]){
    const m=Buffer.from(image);m[i]=value;
    assert.throws(()=>load(m));
  }
  const io=Buffer.alloc(1624);write(io,u.start[0],9,false,false);
  image.fill(0);execute(io);
  for(const [i,value] of [[0,16],[16,2],[64,129]]){
    const b=Buffer.from(io);b[i]=value;assert.throws(()=>execute(b));
  }
  const ref=campaign(97119,16);
  assert(ref.publications&&ref.transient&&ref.wide&&ref.bridges&&ref.evictions);
  console.log(JSON.stringify(ref));
}
module.exports={campaign,check};
if(require.main===module)test();
