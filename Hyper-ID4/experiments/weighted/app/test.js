"use strict";
const assert=require("node:assert/strict");
const A=require("./oracle.js");
const ID4=require("../../dispatch/web/compiler.js");
const W=require("../web/weighted.js");
const second=require("../challenger/selector.js");
const cap=require("../challenger/prices.json").cap;
const devices=b=>[{rom:b.rom,watches:[],publish:0n}];
const zeros=()=>({pc:0,regs:0,flags:0,ram:Array(16).fill(0)});
const nibbles=(x,n)=>Array.from({length:n},(_,i)=>x>>4*i&15);
let steps=0,edges=0,checks=0,mutants=0;
function requireMatch(q,r){
  assert(A.verify(q,r),JSON.stringify({expected:r.state,actual:q.states[0],clock:r.clock,elapsed:q.elapsed,work:q.work}));
  checks++;
}
function scalar(){
  const b=A.machine(Array.from({length:256},(_,i)=>i),false,zeros());
  const dense=ID4.compile(devices(b),[],"dense");
  for(let pc=0;pc<256;pc++){
    for(let i=0;i<256;i++){
      const a=i&15,c=i>>4;
      const regs=nibbles(4369*a^c*4951,4);
      regs[(pc&15)>>2]=a;
      if((pc&3)!==((pc&15)>>2))regs[pc&3]=c;
      const s={pc,flags:i%16,regs:regs.reduce((v,x,k)=>v|(x<<(4*k)),0),ram:Array.from({length:16},(_,j)=>(j+c)%16)};
      const oracle=A.advance(b.rom,s,1);
      const q=dense.run([s],1);
      assert.deepEqual(oracle,q.states[0]);
      steps++;
    }
  }
}
function paths(){
  for(const kind of [0,1,2]){
    const width=kind===2?256:4096;
    const seen=new Set();
    for(let seed=0;seed<width;seed++){
      const b=A.example(kind,seed);
      const p=A.path(b,b.start);
      assert(!p.cut);
      assert.equal(A.cost(b,1),p.bytes.length);
      assert.deepEqual(A.boundary(b,1),p.next);
      seen.add(p.bytes.length);
      edges++;
    }
    assert(seen.size>=2);
    const b=A.example(kind);
    let s=b.start,t=0;
    for(let n=1;n<=2*width+1;n++){
      const p=A.path(b,s);
      t+=p.bytes.length;
      assert.deepEqual(A.boundary(b,n),p.next);
      assert.equal(A.cost(b,n),t);
      s=p.next;
      edges++;
    }
  }
}
function largeTargets(){
  for(const kind of [0,1,2]){
    const seeds=[0,1,14,15,16,127,254,255];
    if(kind!==2)seeds.push(256,4094,4095);
    const plan=W.compile(devices(A.example(kind)),[],"weighted");
    for(const seed of seeds){
      const b=A.example(kind,seed);
      const entry=structuredClone(b.start);
      for(const n of [0,1,16,255,256,4095,4096,2**32+3,A.maxRounds-1,A.maxRounds]){
        const r=A.exact(b,"round",n);
        const q=plan.measure([b.start],n);
        requireMatch(q,r);
        for(const delta of [-1,0,1]){
          const clock=r.clock+delta;
          if(clock<0)continue;
          const p=plan.run([b.start],clock);
          const ref=A.exact(b,"clock",clock);
          assert.equal(ref.rounds,n-Number(delta<0));
          requireMatch(p,ref);
        }
      }
      for(const t of [A.maxClock-1,A.maxClock]){
        const q=plan.run([b.start],t);
        requireMatch(q,A.exact(b,"clock",t));
        assert(q.work.folded>0);
      }
      assert.deepEqual(entry,b.start);
    }
    const b=A.example(kind);
    for(const mode of ["dispatch","auto","projection","weighted"]){
      const p=W.compile(devices(b),[],mode);
      for(const t of [0,1,131072,A.maxClock]){
        requireMatch(p.run([b.start],t),A.exact(b,"clock",t));
      }
      requireMatch(p.measure([b.start],A.maxRounds),A.exact(b,"round",A.maxRounds));
    }
  }
}
function custom(){
  let v=245;
  const byte=()=>{v=(Math.imul(1103515245,v)+12345)>>>0;return v>>>24};
  let cuts=0,returns=0;
  for(let i=0;i<52;i++){
    const image=i===0?[0,240]:i===1?[0]:Array.from({length:2**(1+i%8)},byte);
    const b=A.machine(image,i>1&&!!(i%3),i<2?zeros():{pc:byte(),regs:byte()*256+byte(),flags:byte()%16,ram:Array.from({length:16},()=>byte()%16)});
    const p=W.compile(devices(b),[],"weighted");
    for(const n of [0,1,2,256]){
      const q=p.measure([b.start],n),r=A.exact(b,"round",n);
      requireMatch(q,r);
      if(r.blocked)cuts++;
      if(r.rounds)returns++;
    }
    for(const t of [0,1,255,256,257,1000,65536]){
      const q=p.run([b.start],t);
      requireMatch(q,A.exact(b,"clock",t));
    }
  }
  assert(cuts&&returns);
  assert.throws(()=>A.machine([0,0,0],true,zeros()));
  assert.throws(()=>A.machine([256],true,zeros()));
  assert.throws(()=>A.machine([],false,zeros()));
  assert.throws(()=>A.example(0,4096));
  assert.throws(()=>A.exact(A.example(0),"round",A.maxRounds+1));
  assert.throws(()=>A.exact(A.machine([0],false,zeros()),"clock",65537));
}
function portfolio(){
  for(const kind of [0,1,2]){
    const b=A.example(kind);
    const p=second.compile(devices(b),[],"auto",{uses:12});
    const rounds=A.maxRounds;
    requireMatch(p.measure([b.start],rounds),A.exact(b,"round",rounds));
    for(const t of [0,1,4096,cap-1,cap,cap+1,A.maxClock]){
      const q=p.run([b.start],t),d=q.work.decision;
      requireMatch(q,A.exact(b,"clock",t));
      assert.equal(d.uses,13-p.info().calls);
      assert(Number.isFinite(d.estimate)&&Number.isFinite(d.saving));
      if(t>cap)assert.equal(d.chosen,"weighted");
      if(Number.isFinite(d.breakEven)&&d.saving!==0)assert.equal(d.saving>0,d.uses>=d.breakEven);
    }
  }
}
function saturation(){
  const image=[0xb1,0xb0,0x11,0xc0,0xd2,0xf4,0xb1,0x11,0xc1,0,0,0,0,0,0,0];
  const b=A.machine(image,true,A.example(0).start);
  const p=W.compile(devices(b),[],"weighted");
  const q=p.run([b.start],4096),r=A.exact(b,"clock",4096);
  assert(q.work.saturated&&q.work.rounds<r.rounds);
  requireMatch(q,r);
  for(const field of ["partial","rounds","cuts","switches"]){
    const x=structuredClone(q);
    x.work[field]++;
    assert(!A.verify(x,r));
    mutants++;
  }
}
function corrupt(){
  const b=A.example(1);
  const p=W.compile(devices(b),[],"weighted");
  const q=p.run([b.start],A.maxClock-3);
  const r=A.exact(b,"clock",A.maxClock-3);
  requireMatch(q,r);
  function reject(fn){
    const wrong=structuredClone(q);
    fn(wrong,wrong.states[0]);
    assert(!A.verify(wrong,r));
    mutants++;
  }
  for(const [key,size] of [["pc",8],["regs",16],["flags",4]])
    for(let j=0;j<size;j++)reject((q,s)=>s[key]^=1<<j);
  for(let i=0;i<16;i++)for(let j=0;j<4;j++)reject((q,s)=>s.ram[i]^=1<<j);
  reject(q=>q.elapsed++);
  reject(q=>q.hits[0]=1n);
  reject(q=>q.counts.push(0));
  reject(q=>q.states[0].ram.pop());
  for(const key of ["rounds","partial","cuts","folded","compiled","steps"])reject(q=>q.work[key]++);
}
scalar();
paths();
largeTargets();
custom();
portfolio();
saturation();
corrupt();
console.log("Clockwork:",steps,"scalar comparisons,",edges,"path checks,",checks,"compiler results,",mutants,"corruptions rejected");
