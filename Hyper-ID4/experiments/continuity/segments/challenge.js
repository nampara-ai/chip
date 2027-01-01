"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {compile}=require("../web/continuity.js");
const direct=require("../../dispatch/web/compiler.js");
const seed=process.argv[2];
assert.match(seed,/^[0-9a-f]{64}$/);
const digest=x=>createHash("sha256").update(x).digest();
const hex=x=>digest(x).toString("hex");
const record={seed,roms:0,nests:0,witness:0,mixed:0,queries:0,wide:0,clocks:0,steps:0,folded:0,uses:0,
  peak:0,guards:0,overwritten:0,passive:0,shortened:0,resumed:0,records:[]};
const seen=new Set(),active=new Set();
function create(id){
  let data,k=32,block=0;
  const pick=n=>{
    if(k===32){data=digest("segments "+seed+" "+id+" "+block++);k=0}
    return data[k++]%n;
  };
  const fill=(n,f)=>Array.from({length:n},(_,i)=>f(i));
  const slots=fill(16,i=>i);
  const digit=()=>slots.splice(pick(slots.length),1)[0];
  const rom=fill(256,()=>pick(256)),pc=pick(256),external=digit(),scratch=digit(),passive=digit();
  const width=id<20?2+id%5:0;
  const places=fill(width,digit);
  const a=4+8*pick(2),b=1+2*pick(8),c=4+8*pick(2);
  const start={pc,ram:fill(16,()=>pick(16)),flags:pick(16),regs:(c<<12)|(b<<8)|(a<<4)|pick(16)};
  const bytes=[];
  if(width){
    bytes.push(176+external,pick(2)?82:18,192+scratch,176+scratch,82,pick(16),242,249);
    for(const [j,d] of places.entries()){
      start.ram[d]=0;
      bytes.push(176+d,16*(1+pick(2))+(pick(2)?1:3),192+d,210,243,j+1===width?242:243,pick(16),248);
    }
  }else if(id>=52){
    const n=7+pick(2);
    bytes.push(176+external,18,192+scratch,176+scratch,82,id-52);
    while(bytes.length<n-1)bytes.push(pick(16));
    bytes.push(257-n);
  }else{
    const n=6+pick(3);
    for(let i=0;i<n-1;i++){
      const kind=pick(15);
      if(kind>=13&&i+2<n)bytes.push(16*kind+2+pick(n-2-i));
      else if(kind>=11)bytes.push(16*(11+pick(2))+[external,scratch][pick(2)]);
      else bytes.push(16*kind+pick(kind===9?16:4));
    }
    bytes.push(257-n);
  }
  bytes.forEach((x,j)=>rom[(pc+j)&255]=x);
  const key=hex(Buffer.from(rom));
  assert(!seen.has(key));seen.add(key);
  const live=hex(Buffer.from(bytes));
  assert(!active.has(live));active.add(live);
  const board=[{rom,watches:[],publish:0n}];
  const scalar=direct.compile(board,[],"dense"),plan=compile(board,[],"segments");
  const track={id,width,key,live,queries:0,clocks:0,steps:0,folded:0,uses:0,peak:0};
  const transcript=createHash("sha256");
  function truth(s,n){
    const q=scalar.run([s],n);
    assert.equal(q.work.steps,n);
    assert.equal(q.elapsed,n);
    return q;
  }
  function compare(q,expected){
    for(const f of ["states","hits","counts"])assert.deepEqual(q[f],expected[f]);
    assert.equal(BigInt(q.elapsed),BigInt(expected.elapsed));
  }
  function ask(s,n){
    const original=structuredClone(s);
    const wide=track.queries%2===0;
    const q=wide?plan.runBig([s],BigInt(n)):plan.run([s],n);
    const expected=truth(original,n);
    compare(q,expected);assert.deepEqual(original,s);
    assert.equal(q.complete,true);
    assert.equal(q.status,"deadline");
    const w=q.work;
    assert.equal(w.mode,"segments");assert.equal(w.rounds,null);assert.equal(w.partial,null);
    assert.equal(w.steps+w.folded,q.elapsed);
    assert.equal(typeof q.elapsed,wide?"bigint":"number");
    assert(w.steps>=0&&w.folded>=0&&w.largest>=0&&BigInt(w.largest)<=BigInt(w.folded));
    assert(Number.isSafeInteger(w.reused)&&w.reused>=0);
    assert.equal(!!w.reused,!!w.folded);
    assert.equal(!!w.largest,!!w.folded);
    assert(Number.isSafeInteger(w.entries)&&w.entries>=0&&w.entries<=8192);
    for(const t of [track,record]){
      t.queries++;t.clocks+=n;t.steps+=Number(w.steps);t.folded+=Number(w.folded);
      t.uses+=w.reused;t.peak=Math.max(t.peak,Number(w.largest));
    }
    if(wide)record.wide++;
    transcript.update(JSON.stringify([original,n,q.states,w.reused,Number(w.largest),Number(w.steps)]));
    return q;
  }
  function alter(s,d,delta){
    const edited=structuredClone(s);
    edited.ram[d]^=delta;
    return edited;
  }
  function guard(base,d,delta,n,previous){
    const edited=alter(base,d,delta);
    const result=ask(edited,n);
    const fresh=truth(edited,n);
    assert.throws(()=>compare(previous,fresh),assert.AssertionError);
    record.guards++;
    return result;
  }
  if(width){
    record.nests++;
    function clocks(n){
      let t=8*n;
      for(let j=0;j<width;j++)t+=6*Math.floor(n/4**j);
      return t;
    }
    const lap=clocks(4**width);
    const base=truth(start,lap).states[0];
    assert.deepEqual(truth(base,lap).states,[base]);
    assert.deepEqual(places.map(i=>base.ram[i]),Array(width).fill(0));
    ask(base,2*lap+1);
    const full=ask(base,lap);
    assert(full.work.folded>0);
    guard(base,external,1+pick(15),lap,full);
    const retained=guard(base,passive,1+pick(15),lap,full);
    assert(retained.work.folded>0);
    record.passive++;
    const overwritten=ask(alter(base,scratch,1+pick(15)),lap);
    compare(overwritten,full);
    assert(overwritten.work.folded>0);
    record.overwritten++;
    for(const [j,d] of places.entries()){
      const t=clocks(4**j);
      const prior=ask(base,t);
      guard(base,d,1+pick(15),t,prior);
      const cut=ask(base,t-1);
      const resumed=ask(cut.states[0],1);
      assert.deepEqual(resumed.states,prior.states);
      record.resumed++;
      ask(base,t+1);
    }
    const large=ask(base,3*lap);
    assert(large.work.folded>0&&large.work.largest>=8);
    const span=Number(large.work.largest);
    for(const t of [span-1,span,span+1,lap-1,lap,lap+1]){
      ask(base,t);
      record.shortened+=Number(t<span);
    }
    const cut=ask(base,lap-1);
    const next=ask(cut.states[0],lap+1);
    assert.deepEqual(next.states,full.states);
    record.resumed++;
  }else if(id>=52){
    record.witness++;
    const lap=bytes.length,base=truth(start,lap).states[0];
    assert.deepEqual(truth(base,lap).states,[base]);
    ask(base,2*lap);
    const full=ask(base,5*lap);
    assert.equal(Number(full.work.steps),0);
    assert.equal(full.work.reused,1);
    assert.equal(Number(full.work.largest),5*lap);
    const short=ask(base,5*lap-1);
    assert.equal(Number(short.work.largest),4*lap);
    assert.equal(Number(short.work.steps),lap-1);
    const tail=ask(short.states[0],1);
    assert.deepEqual(tail.states,full.states);
    guard(base,external,1+pick(15),5*lap,full);
    record.resumed++;
  }else{
    record.mixed++;
    ask(start,32771);
    for(const t of [1,2,3,7,8,9,31,257,4099,18273]){
      const s=alter(start,[external,scratch,passive][pick(3)],1+pick(15));
      if(pick(2))s.flags^=1<<pick(4);
      if(pick(2))s.regs^=1<<pick(16);
      ask(s,t);
    }
    const cut=ask(start,113);
    const rest=ask(cut.states[0],1271);
    assert.deepEqual(rest.states,truth(start,1384).states);
    record.resumed++;
  }
  ask(start,0);
  track.digest=transcript.digest("hex");
  record.records.push(track);
  record.roms++;
}
for(let id=0;id<60;id++)create(id);
assert.equal(record.guards,128);assert.equal(record.resumed,140);
assert.equal(record.clocks,record.steps+record.folded);
console.log(JSON.stringify(record));
