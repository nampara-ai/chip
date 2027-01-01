"use strict";
const assert=require("node:assert/strict");
const F=require("../app/factory.js");
const given=process.argv[2];
const seed=given===undefined?917031:Number(given);
assert(Number.isInteger(seed)&&seed>=0&&seed<=4294967295);
let r=seed;
function random(n){
  r=(Math.imul(1664525,r)+1013904223)>>>0;
  return Math.floor(r/4294967296*n);
}
const stats={seed,scope:given===undefined?"development":"seeded",programs:0,triple:0,splits:0,
  epochs:0,hits:0,simultaneous:0,edits:0,history:0,host:0,wide:0};
function check(p,s,d,w){
  const prev=structuredClone(s);
  const a=p.advance(s,d,w),b=p.scalar(s,d,w),c=p.reference(s,d,w);
  assert.deepEqual(s,prev);
  for(const q of [a,c,p.project(s,d,w)]){
    assert.deepEqual(q.state,b.state);
    assert.deepEqual(q.hit,b.hit);
  }
  if(a.hit){
    stats.hits++;
    if(a.hit.lanes.length>1)stats.simultaneous++;
    const pre=p.advance(s,a.hit.t-s.t-1n,w);
    assert.equal(pre.hit,null);
    const one=p.advance(pre.state,1n,w);
    assert.deepEqual(one.hit,a.hit);
    assert.deepEqual(one.state,a.state);
  }
  for(let k=0;k<s.cells.length;k++){
    const before=s.cells[k],after=a.state.cells[k],cell=p.config[k];
    const raw=x=>(a.state.t+BigInt(x.phase))/BigInt(x.period)-(s.t+BigInt(x.phase))/BigInt(x.period);
    let calls=after.idle-before.idle;
    for(let i=0;i<cell.lanes.length;i++){
      const delta=after.shipped[i]-before.shipped[i];
      const n=BigInt(after.q[i]-before.q[i])+delta+after.blocked[i]-before.blocked[i];
      assert.equal(n,before.enabled[i]?raw(cell.lanes[i]):0n);
      calls+=delta;
    }
    assert.equal(calls,before.packing?raw(cell):0n);
  }
  stats.triple++;
  return a.state;
}
function fixtures(){
  const p=F.create(F.demo(2)),z=p.initial();
  const alias=p.initial();
  alias.cells[1]=alias.cells[0];
  alias.cells[0].blocked=alias.cells[0].shipped;
  for(const method of ["advance","reference","project","scalar"]){
    assert.deepEqual(p[method](alias,6000n).state,p[method](z,6000n).state);
  }
  const close={cell:0,lane:0,enabled:false};
  assert.deepEqual(p.edit(alias,close),p.edit(z,close));
  assert.deepEqual(alias,z);
  const w={cell:0,event:"full"};
  const first=check(p,z,10000n,w);
  assert(first.t>1n&&first.t<10000n);
  const pre=first.t-1n,edit={cell:0,lane:0,enabled:false};
  const a=p.history(),b=a.fork(pre);
  b.edit(pre,edit);
  assert.equal(a.entries().length,0);
  assert.deepEqual(a.at(first.t),first);
  assert.notDeepEqual(b.at(first.t),first);
  assert.deepEqual(a.at(pre-1n),b.at(pre-1n));
  const other=p.edit(p.advance(z,pre).state,edit);
  assert.deepEqual(b.at(16000n),p.scalar(other,16000n-pre).state);
  assert.deepEqual(a.at(16000n).cells[1],b.at(16000n).cells[1]);
  b.checkpoint(16000n);
  b.edit(16000n,{...edit,enabled:true});
  assert.equal(b.entries().length,2);
  assert.throws(()=>b.edit(pre,edit));
  stats.history+=7;
  const single=F.create([{period:1,lanes:[{period:1,capacity:1}]}]);
  const huge=(1n<<523n)+129n;
  const result=single.advance(single.initial(),huge);
  assert(result.work.repeatedCellTicks>0n);
  assert.deepEqual(result.state.cells[0],{
    q:[1],turn:0,shipped:[huge-1n],blocked:[0n],enabled:[true],packing:true,idle:1n,bus:Number(9n*huge%16n)
  });
  assert.equal(single.advance(result.state,huge,w).hit,null);
  for(let count=1;count<=8;count++){
    const line=F.create(F.demo(count));
    const origin=line.initial();
    const deadline=200000n+BigInt(count)*127n;
    const state=line.advance(origin,deadline);
    assert.equal(state.work.epochs,count);
    assert(state.work.repeatedCellTicks>0n);
    assert.deepEqual(state.state,line.project(origin,deadline).state);
    assert.deepEqual(state.state,line.reference(origin,deadline).state);
    stats.host++;
  }
  const stopped=single.edit(result.state,{cell:0,enabled:false});
  assert.equal(single.advance(stopped,huge,{cell:0,event:"blocked"}).hit.t,huge+1n);
  assert.equal(single.advance(stopped,huge).state.cells[0].blocked[0],huge);
  stats.wide+=4;
  const tied=F.create([{period:4,phase:1,lanes:Array.from({length:4},()=>({period:1,capacity:1}))}]);
  let s=tied.initial();
  for(const event of ["full","blocked","shipped","full","shipped"])s=check(tied,s,35n,{cell:0,event});
  for(const d of [0n,1n,-1n,0.5,Number.MAX_SAFE_INTEGER+1]){
    if(d<0||typeof d!=="bigint")assert.throws(()=>p.advance(z,d));
  }
  for(const invalid of [[],[{period:0,lanes:[]}],[{period:1,lanes:[{period:1,phase:1,capacity:2}]}],
    [{period:1,lanes:[{period:1,capacity:0}]}]])assert.throws(()=>F.create(invalid));
  assert.throws(()=>p.advance(z,1n,{cell:0,event:"unknown"}));
  assert.throws(()=>p.advance(z,1n,{cell:2,event:"full"}));
  assert.throws(()=>p.edit(z,{cell:0,enabled:1}));
  assert.throws(()=>p.edit(z,{cell:0,lane:-1,enabled:false}));
  assert.throws(()=>p.advance({...z,cells:[]},2n));
  assert.throws(()=>p.reference(z,huge));
}
function clock(bound){
  const period=1+random(bound);
  return {period,phase:random(period)};
}
function campaign(){
  for(let pass=0;pass<96;pass++){
    const group=1+random(5);
    const ch=()=>{
      const period=group*(1+random(6));
      return {period,phase:random(period)};
    };
    const spec={...ch(),lanes:Array.from({length:1+random(6)},()=>({...ch(),capacity:1+random(9)}))};
    const f=F.create([spec],{eventBudget:0});
    const z=f.initial(),x=z.cells[0];
    z.t=(1n<<BigInt(53+random(192)))+BigInt(random(611));
    x.turn=random(x.q.length);
    x.q=spec.lanes.map(l=>random(l.capacity+1));
    x.enabled=x.q.map(()=>!!random(2));
    const n=BigInt(1440+random(921));
    const result=f.advance(z,n);
    assert.equal(result.work.epochs,1);
    stats.epochs++;
    assert.deepEqual(check(f,z,n),result.state);
  }
  for(let j=0;j<80;j++){
    const topology=Array.from({length:1+random(4)},()=>({...clock(16),
      lanes:Array.from({length:1+random(5)},()=>({...clock(25),capacity:1+random(9)}))}));
    const p=F.create(topology,{eventBudget:j%2?0:1024});
    stats.programs++;
    let s=p.initial();
    if(j%3===0)s.t=(1n<<BigInt(54+random(320)))+BigInt(random(370));
    for(const [i,x] of s.cells.entries()){
      x.q=topology[i].lanes.map(l=>random(l.capacity+1));
      x.turn=random(x.q.length);
      x.bus=random(16);
      x.idle=1n<<63n;
      x.packing=!!random(2);
      x.enabled=x.enabled.map(()=>!!random(2));
      x.shipped=x.shipped.map(()=>1n<<71n);
    }
    for(let k=0;k<24;k++){
      const cell=random(topology.length),lane=random(topology[cell].lanes.length);
      const event=["full","blocked","shipped"][random(3)];
      const dur=BigInt(random(330));
      const w=random(4)?{event,cell}:undefined;
      const result=check(p,s,dur,w);
      const mid=BigInt(random(Number(result.t-s.t)+1));
      const a=p.advance(s,mid,w);
      const b=a.hit?a:p.advance(a.state,dur-mid,w);
      assert.deepEqual(b.state,result);
      stats.splits++;
      const e={cell,enabled:!!random(2)};
      if(random(3))e.lane=lane;
      s=p.edit(result,e);
      stats.edits++;
    }
    const duration=BigInt(20000+random(10000));
    const long=p.advance(s,duration);
    assert.deepEqual(long.state,p.reference(s,duration).state);
    assert.deepEqual(long.state,p.project(s,duration).state);
    stats.host++;
    const a=p.advance(s,12345n).state;
    assert.deepEqual(p.advance(a,duration-12345n).state,long.state);
    stats.splits++;
  }
}
fixtures();
campaign();
console.log(JSON.stringify(stats));
