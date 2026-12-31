"use strict";
const assert=require("node:assert/strict");
const legacy=require("../../dispatch/web/compiler.js");
const {compile,emitC}=require("../web/projection.js");
const {random,direct,vector}=require("../../dispatch/tests/yard.js");
const Railway=require("../../dispatch/web/model.js");
const rng=random(194721);
const stats={compares:0,compiled:0,folded:0,signals:0,refused:0,shifts:0};
const state=(pc=0)=>({pc,regs:rng(65536),flags:rng(16),ram:Array.from({length:16},()=>rng(16))});
const tile=ops=>Array.from({length:256},(_,i)=>ops[i%ops.length]);
function same(a,b){
  for(const k of ["states","counts","elapsed","hits"])assert.deepEqual(a[k],b[k],k);
  assert.ok(a.work.compiled+a.work.folded+a.work.steps>=a.elapsed*a.states.length);
  if(!a.work.replays)assert.equal(a.work.compiled+a.work.folded+a.work.steps,a.elapsed*a.states.length);
  stats.compares++;
  stats.compiled+=Number(a.work.compiled>0);
  stats.folded+=Number(a.work.folded>0);
  stats.signals+=Number(a.hits.some(Boolean));
}
function suite(devices,wires,states,deadlines){
  const original=legacy.compile(devices,wires,"dense");
  const plans=["project","auto","whole"].map(mode=>compile(devices,wires,mode));
  let cert;
  for(const d of deadlines){
    const reference=original.run(states,d);
    for(const p of plans)same(p.run(states,d),reference);
    cert=plans[0].info().projection;
  }
  if(cert&&cert.pcStrides.some(Number))stats.shifts++;
  if(!cert)stats.refused++;
  return cert;
}
function arithmetic(){
  for(let op=0;op<208;op++){
    const d={rom:tile([op,0xa9,0x01,0x42,0x83,0xc9,0x12,0x19]),watches:[
      {flags:[15,op%16]},{regs:[240,op&240]},{op:[255,op]}],publish:0n};
    const wires=["add","set","xor"].map((mode,k)=>({mode,field:["flags","reg","ram"][k],
      index:k,digit:12,trigger:1n<<BigInt(k),source:0,target:0,scale:-11,bias:7}));
    const s=state(240);
    const p=compile([d],wires,"project"),q=legacy.compile([d],wires,"dense");
    for(let i=0;i<16;i++){
      s.flags=i;
      s.regs=rng(65536);
      const count=64+i;
      const r=p.run([s],count);
      assert.ok(r.work.compiled);
      same(r,q.run([s],count));
    }
  }
}
function networks(){
  for(let trial=0;trial<140;trial++){
    const n=1+rng(3),ops=Array.from({length:16},()=>rng(208));
    const k=rng(10);
    ops[k]=rng(2)?0xd2:0xe2;
    ops[k+1]=0xf2;
    const devices=Array.from({length:n},(_,j)=>({
      rom:tile(ops),publish:trial%5?0n:2n,
      watches:[{op:[240,ops[0]&240]},{ram:[[j,7,trial%8]]},{flags:[8,8]},{}]}));
    const wires=Array.from({length:n*3},(_,j)=>({source:j%n,target:rng(n),field:["flags","ram","reg"][j%3],
      index:j%3?rng(4):0,digit:rng(5),trigger:BigInt(1+rng(15)),mode:["set","xor","add"][rng(3)],
      scale:rng(256)-128,bias:rng(256)-128}));
    const states=devices.map(()=>state(16*rng(16)));
    const p=suite(devices,wires,states,[0,1,7,15,16,17,203,701]);
    assert.ok(p);
  }
}
function guards(){
  const d=direct(),{devices,wires}=Railway.board(d.next,d.open,d.visibility);
  const s=vector(d),old=legacy.compile(devices,wires,"dense"),p=compile(devices,wires,"project");
  for(let k=0;k<27;k++)same(p.run(s,2700+k),old.run(s,2700+k));
  const info=p.info().projection;
  assert.equal(info.clocks,27);
  assert.equal(info.history,1);
  assert.equal(info.liveBits,64);
  assert.equal(info.scratchBits,96);
  assert.equal(info.constantBits,512);
  assert.deepEqual(info.key,s.flatMap((_,i)=>[21*i+5,21*i+6]));
  const result=p.run(s,27000);
  for(let i=0;i<8;i++){
    s[i].pc=32*i;
    s[i].regs=(rng(16)<<8)+16+rng(16);
    s[i].flags=rng(16);
    s[i].ram[0]=rng(16);
    s[i].ram[1]=rng(16);
  }
  same(p.run(s,2811),old.run(s,2811));
  assert.equal(p.info().builds,1);
  for(const edit of [()=>s[0].ram[2]++,()=>s[1].regs^=16,()=>s[2].regs^=4096,()=>s[0].ram[3]=0]){
    const b=p.info().builds;
    edit();same(p.run(s,2000),old.run(s,2000));assert.equal(p.info().builds,b+1);
  }
  s[3].pc++;
  same(p.run(s,4097),old.run(s,4097));
  same(result,old.run(vector(d),27000));
  const before=p.run(s,0);
  assert.deepEqual(before.states,s);
  for(const n of [-1,2**48+1,Infinity,1.25])assert.throws(()=>p.run(s,n));
  for(const invalid of [{pc:256},{flags:16},{ram:new Array(16)},{regs:-1}]){
    const bad=structuredClone(s);
    Object.assign(bad[0],invalid);
    assert.throws(()=>p.run(bad,2048));
  }
  for(const mode of ["unknown",true])assert.throws(()=>compile(devices,wires,mode));
  assert.throws(()=>compile(devices,wires,"auto",{uses:-1}));
  const a=compile(devices,wires,"auto",{uses:1});
  assert.equal(a.run(vector(d),2700000).work.compiled,0);
  const b=compile(devices,wires,"auto",{uses:128});
  const v=vector(d),expected=old.run(v,2700);
  for(let i=0;i<16;i++)same(b.run(v,2700),expected);
  assert.equal(b.info().builds,2);
  assert.ok(b.info().prices.whole&&b.info().prices.parts);
  const c=compile(devices,wires,"auto");
  same(c.run(v,27000),old.run(v,27000));
  assert.equal(c.info().builds,0);
  const f=globalThis.Function;
  try{
    globalThis.Function=function(){throw new EvalError("disabled")};
    const plan=compile(devices,wires,"project");
    same(plan.run(v,2700),expected);
    assert.equal(plan.info().reason,"disabled");
  }finally{globalThis.Function=f}
}
function failure(){
  const devices=[{rom:[0xd0],watches:[],publish:0n}];
  const states=[state()];
  assert.equal(suite(devices,[],states,[0,3,5000]),null);
  assert.throws(()=>emitC(devices,[],states));
  const d={rom:tile([0x90,0xc0]),watches:[{pc:[255,0]}],publish:1n};
  const descriptor=suite([d],[],[state(251)],[2,4,5,255,256,257,1024]);
  assert.equal(descriptor.pcStrides[0],0);
  assert.equal(descriptor.clocks,256);
}
arithmetic();
networks();
guards();
failure();
console.log(JSON.stringify(stats));
