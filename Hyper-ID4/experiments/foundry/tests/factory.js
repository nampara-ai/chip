"use strict";
const assert=require("node:assert/strict");
const F=require("../web/factory.js");
const C=require("../web/cell.js");
const H=require("../../chronicle/app/factory.js");
const D=require("../../dispatch/web/compiler.js");
function replay(stats){
  const spec=[{period:3,lanes:Array.from({length:16},(_,i)=>({period:i+1,capacity:i+16}))}];
  const machine=F.create(spec);
  for(const {name,rom,kind,value,rows,radices} of machine.images){
    const stop=rom.length-1,model=C.compile(kind,value,rom);
    const dense=D.compile([{rom,watches:[{pc:[255,stop]}],publish:1n}],[],"dense");
    assert.equal(rows,radices.reduce((a,b)=>a*b));
    const args=[];
    function test(i){
      if(i<radices.length){
        for(let v=0;v<radices[i];v++){args[i]=v;test(i+1)}
        return;
      }
      const states=machine.trace(name,args),last=states.at(-1);
      const {cost,result}=model.lookup(args);
      assert.equal(states.length,cost+1);
      assert.equal(last.pc,stop);
      assert.deepEqual(last.ram.slice(8,8+result.length),result);
      let s={pc:0,flags:0,regs:0,ram:args.concat(Array(16-args.length).fill(0))};
      assert.deepEqual(states[0],s);
      for(let j=1;j<=cost;j++){
        const q=dense.run([s],1);
        assert.equal(q.elapsed,1);
        assert.equal(q.hits[0],BigInt(j===cost));
        assert.equal(q.work.folded,0);
        s=q.states[0];
        assert.deepEqual(s,states[j]);
      }
      stats.rows++;
      stats.prefixes+=cost;
    }
    test(0);
    const fault=rom.slice();
    fault[rom.indexOf(0xc8)]=0xc7;
    assert.throws(()=>C.compile(kind,value,fault),/state mismatch/);
    stats.mutations++;
    stats.images++;
  }
  assert.equal(stats.images,44);
  assert.equal(stats.rows,3292);
  const original=C.compile("summary",0).image.rom;
  const short=original.slice();
  const pos=short.indexOf(0x90);
  assert.deepEqual(short.slice(pos,pos+4),[0x90,0xa4,0xb0,0x51]);
  short.splice(pos,4,0xb0,0xf3,0,0);
  assert.throws(()=>C.compile("summary",0,short),/clock mismatch/);
  const loop=original.slice();
  loop[0]=0xf0;
  assert.throws(()=>C.compile("summary",0,loop),/failed to return/);
  stats.mutations+=2;
  assert.throws(()=>machine.trace("admit",[2,1,1]));
  assert.throws(()=>machine.trace("missing"));
  assert.throws(()=>machine.trace("summary(0)",[0,1]));
}
function compare(p,s,d,w,stats){
  const before=structuredClone(s);
  const a=p.advance(s,d,w),b=p.direct(s,d,w),ref=p.scalar(s,d,w);
  assert.deepEqual(s,before);
  for(const x of [a,b]){
    assert.deepEqual(x.state,ref.state);
    assert.deepEqual(x.hit,ref.hit);
    assert(x.state.t<=s.t+d);
    if(x.lastCall){
      const call=x.lastCall;
      assert(call.t>s.t&&call.t<=x.state.t);
      assert(p.trace(call.name,call.inputs).length>1);
    }else assert.equal(x.work.calls,0n);
  }
  assert.equal(a.work.steps,0);
  assert.equal(b.work.lookups,0);
  assert.equal(b.work.laneHits,0);
  assert.equal(b.work.reusedCalls,0);
  if(!a.work.repeatedCellTicks)assert.equal(BigInt(a.work.lookups+a.work.reusedCalls),a.work.calls);
  assert.equal(b.work.repeatedCellTicks,0n);
  assert.equal(b.work.clocks,BigInt(b.work.steps));
  assert.equal(b.work.calls,a.work.calls);
  assert.equal(b.work.clocks,a.work.clocks);
  const end=a.state.t;
  for(const [i,c] of p.config.entries()){
    const count=l=>(end+BigInt(l.phase))/BigInt(l.period)-(s.t+BigInt(l.phase))/BigInt(l.period);
    const x=s.cells[i],y=a.state.cells[i];
    let busy=y.idle-x.idle;
    let signal=BigInt(x.bus)+8n*count(c);
    for(const [j,l] of c.lanes.entries()){
      const shipped=y.shipped[j]-x.shipped[j],blocked=y.blocked[j]-x.blocked[j];
      assert.equal(shipped+blocked+BigInt(y.q[j]-x.q[j]),x.enabled[j]?count(l):0n);
      assert(y.q[j]>=0&&y.q[j]<=l.capacity);
      busy+=shipped;
      signal+=BigInt(2*j+1)*count(l);
    }
    assert.equal(busy,x.packing?count(c):0n);
    assert.equal(BigInt(y.bus),signal%16n);
  }
  if(a.hit){
    stats.hits++;
    if(a.hit.lanes.length>1)stats.ties++;
    const pre=p.advance(s,a.hit.t-s.t-1n,w);
    assert.equal(pre.hit,null);
    const one=p.advance(pre.state,1n,w);
    assert.deepEqual(one.hit,a.hit);
    assert.deepEqual(one.state,a.state);
    assert.equal(pre.work.clocks+one.work.clocks,a.work.clocks);
  }
  stats.triples++;
  stats.steps+=b.work.steps;
  if(a.work.repeatedCellTicks)stats.folds++;
  return a;
}
function fixtures(stats){
  const unit=F.create([{period:1,lanes:[{period:1,capacity:1}]}]);
  const start=unit.initial(),horizon=(1n<<1023n)+179n;
  const early=compare(unit,start,257n,null,stats);
  const steady=compare(unit,early.state,1n,null,stats);
  const huge=unit.advance(early.state,horizon,{cell:0,event:"full"});
  assert.equal(huge.hit,null);
  assert(huge.work.repeatedCellTicks>0n);
  assert.equal(huge.work.clocks,steady.work.clocks*horizon);
  assert.equal(huge.work.calls,steady.work.calls*horizon);
  const t=early.state.t+horizon;
  assert.deepEqual(huge.state.cells[0],{q:[1],turn:0,bus:Number((9n*t)%16n),
    shipped:[t-1n],blocked:[0n],enabled:[true],packing:true,idle:1n});
  const disabled=unit.edit(huge.state,{cell:0,enabled:false});
  const hit=unit.advance(disabled,horizon,{cell:0,event:"blocked"});
  assert.equal(hit.hit.t,t+1n);
  const cluster=F.create([{period:4,phase:1,lanes:Array.from({length:16},()=>({period:1,capacity:1}))}]);
  let state=cluster.initial();
  state.cells[0].turn=15;
  for(const event of ["full","blocked","shipped","blocked","shipped"])state=compare(cluster,state,13n,{cell:0,event},stats).state;
  assert.equal(state.cells[0].turn,1);
  const borrow=F.create([{period:1,lanes:[{period:2,capacity:65535}]}]);
  for(const q of [0,1,15,16,255,256,4095,4096,65534,65535]){
    const x=borrow.initial();
    x.cells[0].q[0]=q;
    compare(borrow,x,19n,null,stats);
    x.cells[0].packing=false;
    compare(borrow,x,19n,null,stats);
  }
  const isolated=F.create([{period:997,lanes:[{period:2,capacity:1},{period:3,capacity:32}]}]);
  const local=compare(isolated,isolated.initial(),500n,null,stats);
  assert.equal(local.work.repeatedCellTicks,0n);
  assert(local.work.laneHits>0&&local.work.reusedCalls>local.work.laneHits);
  const overflow=F.create([{period:1,lanes:[{period:1,capacity:F.limits.records+1}]}]);
  const stopped=overflow.edit(overflow.initial(),{cell:0,enabled:false});
  const r=overflow.advance(stopped,horizon);
  assert(r.work.evictions>0&&r.work.repeatedCellTicks>0n);
  assert.equal(r.state.cells[0].blocked[0],horizon-BigInt(overflow.config[0].lanes[0].capacity));
  const p=F.create(F.demo(2)),alias=p.initial();
  alias.cells[1]=alias.cells[0];
  alias.cells[0].blocked=alias.cells[0].shipped;
  const linear=compare(p,alias,60000n,null,stats);
  const edited=p.history(),clean=edited.fork(0n);
  const historyEdit={cell:0,lane:1,enabled:false};
  edited.edit(4321n,historyEdit);
  const reference=p.scalar(p.edit(p.direct(alias,4321n).state,historyEdit),55679n);
  assert.deepEqual(edited.at(60000n),reference.state);
  assert.deepEqual(clean.at(60000n),linear.state);
  assert.deepEqual(clean.at(4320n),edited.at(4320n));
  assert.deepEqual(clean.at(60000n).cells[1],edited.at(60000n).cells[1]);
  assert.deepEqual(alias,p.initial());
  for(const invalid of [-1n,0,1.5,Infinity,"1",1n<<BigInt(F.limits.bits)])assert.throws(()=>unit.advance(start,invalid));
  for(const method of ["advance","direct"]){
    assert.throws(()=>unit[method](start,10n,{cell:1,event:"full"}));
    assert.throws(()=>unit[method](start,10n,{cell:0,event:"false"}));
    const wrong=unit.initial();
    wrong.cells[0].q[0]=2;
    assert.throws(()=>unit[method](wrong,1n));
  }
  assert.throws(()=>unit.direct(start,horizon),/routine budget/);
  assert.deepEqual(start,unit.initial());
  assert.throws(()=>F.create([{period:1,lanes:[{period:1,capacity:65536}]}]));
}
function campaign(seed=1634722,n=64){
  if(typeof seed==="string"){
    assert(seed.length>0);
    if(/^\d+$/.test(seed)&&Number(seed)<=4294967295)seed=Number(seed);
  }else assert(Number.isInteger(seed)&&seed>=0&&seed<=4294967295);
  assert(Number.isInteger(n)&&n>=1&&n<=10000);
  let r=seed;
  if(typeof seed==="string"){
    r=2166136261;
    for(let i=0;i<seed.length;i++)r=Math.imul(r^seed.charCodeAt(i),16777619)>>>0;
  }
  function rand(k){
    r=(Math.imul(r,1664525)+1013904223)>>>0;
    return Math.floor(r/4294967296*k);
  }
  const stats={seed,programs:0,images:0,rows:0,prefixes:0,mutations:0,triples:0,steps:0,splits:0,
    hits:0,ties:0,edits:0,folds:0,wide:0};
  replay(stats);
  fixtures(stats);
  for(let pass=0;pass<n;pass++){
    const common=pass%4===0;
    function clock(){
      const period=common?1+rand(3):1+rand(23);
      return {period,phase:rand(period)};
    }
    const cells=Array.from({length:1+rand(3)},()=>({...clock(),lanes:Array.from({length:1+rand(6)},()=>{
      const cap=common?1+rand(5):[1,15,16,255,256,4096,65535,1+rand(65535)][rand(8)];
      return {...clock(),capacity:cap};
    })}));
    const p=F.create(cells),ref=H.create(cells);
    let x=p.initial();
    if(rand(2))x.t=(1n<<BigInt(54+rand(700)))+BigInt(rand(50));
    for(const [i,s] of x.cells.entries()){
      s.bus=rand(16);
      s.idle=1n<<80n;
      s.turn=rand(s.q.length);
      s.packing=!!rand(2);
      s.enabled=s.q.map(()=>!!rand(2));
      s.q=cells[i].lanes.map(l=>[l.capacity,l.capacity-1,0,rand(l.capacity+1)][rand(4)]);
      s.blocked=s.blocked.map(()=>BigInt(rand(17))<<97n);
      s.shipped=s.shipped.map(()=>BigInt(rand(29))<<83n);
    }
    const n=BigInt(40+rand(250)),mid=BigInt(rand(Number(n)+1));
    const total=compare(p,x,n,null,stats),a=p.advance(x,mid),b=p.advance(a.state,n-mid);
    assert.deepEqual(total.state,b.state);
    assert.equal(total.work.clocks,a.work.clocks+b.work.clocks);
    assert.equal(total.work.calls,a.work.calls+b.work.calls);
    stats.splits++;
    if(common){
      const huge=(1n<<BigInt(65+rand(512)))+BigInt(rand(100));
      const advance=p.advance(x,huge);
      assert(advance.work.repeatedCellTicks>0n);
      assert.deepEqual(advance.state,ref.advance(x,huge).state);
      const left=p.advance(x,huge/2n),right=p.advance(left.state,huge-huge/2n);
      assert.deepEqual(advance.state,right.state);
      assert.equal(advance.work.clocks,left.work.clocks+right.work.clocks);
      assert.equal(advance.work.calls,left.work.calls+right.work.calls);
      stats.wide++;
    }
    for(const event of ["full","blocked","shipped"]){
      const cell=rand(cells.length),lane=rand(cells[cell].lanes.length);
      const edit=rand(2)?{cell,lane,enabled:!x.cells[cell].enabled[lane]}:{cell,enabled:!x.cells[cell].packing};
      const y=p.edit(x,edit);
      x=compare(p,y,n,{cell,event},stats).state;
      stats.edits++;
    }
    stats.programs++;
  }
  return stats;
}
module.exports={campaign};
if(require.main===module)console.log(JSON.stringify(campaign(process.argv[2],process.argv[3]===undefined?undefined:Number(process.argv[3]))));
