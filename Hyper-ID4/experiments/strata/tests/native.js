"use strict";
const assert=require("node:assert/strict");
const {spawnSync}=require("node:child_process");
const {native,setup,encode,decode}=require("../web/native.js");
const addon=require("../../../build/strata/strata.node");
const M=require("../../mosaic/web/mosaic.js");
const {binding}=require("../../cadence/web/library.js");
const {draw}=require("../../mosaic/lab/draw.js");
const {factory,grid}=require("../../mosaic/app/scenarios.js");
const audit=process.argv[2]==="audit";
const packets=[];
const stats={literal:0,queries:0,steps:0,hits:0,jumps:0,invalid:0,packets:0,rejected:0};
const ceiling=1n<<4096n;
const maxdt=1000000000n;
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const unit=(delay=1,emit=true)=>({kind:"machine",width:1,rows:[{next:0,delay,emit,matrix:[[1,1]]}]});
const cell=(capacity=1,period=1,n=1)=>({kind:"cell",config:{period,lanes:list(n,()=>({period,capacity}))}});
const pulse=(to,action,every=1,phase=0)=>({from:0,event:"pulse",to,action,every,phase});
const watch=(node,event)=>({node,event});
function packet(image,io,expected){
  if(expected)stats.packets++;else stats.rejected++;
  if(!audit)return;
  const record=Buffer.from(new Uint32Array([Number(!!expected),image.length,io.length]).buffer);
  packets.push(record,image,Buffer.from(io.buffer));
  if(expected)packets.push(Buffer.from(expected.buffer));
}
function engines(spec){
  const p=M.compile(spec),engine=native(p);
  const {image,length}=setup(p.program),invoke=addon(image);
  function measured(s,dt,w,search){
    const snapshot=structuredClone(s);
    const r=(search?engine.orbit:engine.advance)(s,dt,w);
    const io=new Int32Array(length);
    encode(p.program,s,dt,w,search,io);
    const result=io.slice();
    invoke(Buffer.from(result.buffer));
    assert.deepEqual(decode(s,w,result),r);
    packet(image,io,result);
    assert.deepEqual(s,snapshot);
    const {state:y,hit,work:a}=r;
    assert.equal(y.clocks-s.clocks,a.clocks);
    assert.equal(y.calls-s.calls,a.calls);
    assert.equal(y.t,hit?.t??s.t+dt);
    assert(BigInt(a.cuts)+a.skipped<=dt);
    if(!search)assert.equal(a.period,0n);
    if(!a.period){
      assert.equal(a.lead,0n);
      assert.equal(a.skipped,0n);
    }else{
      assert(a.period>0n&&a.lead>=0n&&a.period+a.lead<=dt);
      assert.equal(a.skipped,(dt-a.lead-a.period)/a.period*a.period);
      assert(!hit);
    }
    if(a.skipped)stats.jumps++;
    if(hit)stats.hits++;
    stats.queries++;
    return r;
  }
  function compare(s,dt,w){
    const expected=p.direct(s,dt,w);
    assert.equal(expected.state.clocks-s.clocks,BigInt(expected.work.steps));
    stats.literal++;
    stats.steps+=expected.work.steps;
    for(const search of [false,true]){
      const got=measured(s,dt,w,search);
      assert.deepEqual(got.hit,expected.hit);
      assert.deepEqual(got.state,expected.state);
    }
    return expected.state;
  }
  return {p,s:p.initial(),engine,compare,measured};
}
function corpus(){
  for(let i=0;i<128;i++){
    const {spec,initialize,dt,mid,watch,edit}=draw("native-development",i);
    const {p,s,compare}=engines(spec);
    initialize(s);
    compare(s,dt,watch);
    const b=compare(s,mid,null);
    compare(p.edit(b,...edit),dt-mid,watch);
  }
  for(const make of [factory,grid]){
    const {s,compare}=engines(make(6).spec);
    compare(s,256n,null);
    compare(s,400n,watch(22,"blocked"));
  }
}
function guardCases(){
  const {s,engine,compare}=engines({nodes:[cell(15),unit()],wires:[]});
  const x=s.parts[0],y=s.parts[1];
  s.t=ceiling-129n;s.calls=1n<<4277n;s.clocks=1n<<4260n;
  x.q[0]=15;x.shipped[0]=ceiling-100n;
  y.rounds=1n<<8173n;y.pulses=y.rounds-3n;
  compare(s,99n);
  compare(s,128n,watch(1,"pulse"));
  function bad(input,t=0n,w){
    for(const f of [engine.advance,engine.orbit]){
      assert.throws(()=>f(input,t,w));
      stats.invalid++;
    }
  }
  bad(s,129n);
  bad(s,100n);
  for(const edit of [
    z=>z.t=-1n,z=>z.parts[1].age=1,z=>z.parts[1].pulses+=4n,z=>z.parts[1].x[0]=16,
    z=>z.parts[0].idle=ceiling,z=>z.parts[0].q[0]=16,z=>z.parts[0].enabled[0]=1,
    z=>z.parts[1].rounds=4,z=>z.counts.push(1n),z=>z.clocks=-1n
  ]){
    const z=structuredClone(s);edit(z);bad(z);
  }
  bad(s,1n,watch(1,"blocked"));
  bad(s,1n,watch(2,"pulse"));
  bad({...s,t:0n},maxdt+1n);
  const n=engines({nodes:[unit()],wires:[]});
  assert.throws(()=>n.engine.advance(n.s,5000001n),/native event budget exhausted/);
  n.compare(n.s,47n);
}
function stock(){
  for(const c of [1,15,16,255,256,4095,4096,65535]){
    const {s,compare}=engines({nodes:[cell(c,1,16)],wires:[]});
    const x=s.parts[0];
    x.turn=15;
    x.q=x.q.map((_,i)=>Math.min(c,[0,15,16,255,256,4095,4096,c][i%8]));
    for(const event of ["full","blocked","shipped"])compare(s,8n,watch(0,event));
    x.enabled.fill(false);
    compare(s,19n);
    x.packing=false;
    x.enabled.fill(true);x.q.fill(c-1);
    compare(s,4n,watch(0,"full"));
    x.q.fill(c);compare(s,4n,watch(0,"blocked"));
  }
}
function lengths(){
  const {s,measured,compare}=engines({nodes:[unit(1000000000),cell(4096,1000000000)],wires:[pulse(0,{op:"goto",value:0},1000000000,42)]});
  s.parts[0].rounds=s.parts[0].pulses=999999957n;
  const a=measured(s,maxdt,null,false);
  const x=structuredClone(s);
  x.t=maxdt-1n;x.parts[0].age=999999999;
  assert.deepEqual(a.state,compare(x,1n));
  const width=16,rows=list(256,i=>({next:(i+1)%256,delay:1,emit:i===255,matrix:list(width,j=>list(width+1,k=>(i+j+k)&15))}));
  const z=engines({nodes:[{kind:"machine",width,rows}],wires:[]});
  z.compare(z.s,1024n);
  z.compare(z.s,400n,watch(0,"pulse"));
  const silent=engines({nodes:[{kind:"machine",width:0,rows:[{next:0,delay:1,emit:false,matrix:[]}]}],wires:[]});
  const r=silent.measured(silent.s,maxdt,watch(0,"pulse"),true);
  assert.equal(r.state.parts[0].rounds,maxdt);
  assert.equal(r.work.skipped,maxdt-1n);
  assert.equal(r.work.period,1n);
  assert.equal(r.work.lead,0n);
  const start=engines({nodes:[{kind:"machine",width:1,rows:[
    {delay:3,next:1,emit:true,matrix:[[0,5]]},
    {delay:4,next:1,emit:true,matrix:[[1,0]]}]}],wires:[]});
  for(const t of [7n,128n]){
    const mark=start.measured(start.s,t,null,true);
    assert.equal(mark.work.period,4n);
    assert.equal(mark.work.lead,3n);
    assert.deepEqual(start.p.direct(start.s,t).state,mark.state);
  }
  const long=engines({nodes:[unit()],wires:[pulse(0,{op:"add",value:5,digit:0},999999937),pulse(0,{op:"add",value:6,digit:0},999999929)]});
  assert.equal(long.measured(long.s,99999n,null,true).work.checks,65535);
}
function veryWide(){
  const graph={nodes:[unit(),cell()],wires:list(4096,()=>pulse(1,{op:"deliver",lane:0}))};
  const {s,compare,measured}=engines(graph);
  s.parts[1].packing=false;
  const z=measured(s,maxdt,null,true);
  assert.equal(z.state.parts[1].blocked[0],4097n*maxdt-1n);
  assert(z.state.counts.every(v=>v===maxdt));
  const b=compare(s,16n);
  const c=compare(b,16n);
  for(const k of ["calls","clocks"])assert.equal(z.state[k],b[k]+(c[k]-b[k])*(maxdt/16n-1n));
  const wide=engines({nodes:list(512,()=>cell(65535,1,16)),wires:[]});
  for(const u of wide.s.parts){u.packing=false;u.q.fill(65535)}
  const first=wide.compare(wide.s,1n);
  const whole=wide.measured(wide.s,maxdt,null,true);
  for(const k of ["calls","clocks"])assert.equal(whole.state[k],first[k]*maxdt);
  assert(whole.state.parts.every(u=>u.blocked.every(x=>x===maxdt)));
  const wires=list(4096,j=>pulse(1,{op:j%11?"add":"set",digit:0,value:j%16},1+j%29,j%(1+j%29)));
  const mixed=engines({nodes:[unit(),unit()],wires});
  mixed.compare(mixed.s,60n);
}
function raw(){
  const {image,length}=setup(M.compile({nodes:[unit()],wires:[]}).program);
  const good=new Int32Array(length);
  for(const [key,value] of [[0,-1],[1,2],[2,1],[3,4],[12,1],[13,1],[16,16]]){
    const io=good.slice();
    io[key]=value;
    packet(image,io,null);
    assert.throws(()=>addon(image)(Buffer.from(io.buffer)));
  }
  for(const bad of [image.subarray(0,binding().length-1),image.subarray(0,image.length-1),
    Buffer.concat([image,Buffer.from([1])]),Buffer.alloc(image.length)]){
    packet(bad,good,null);
    assert.throws(()=>addon(bad));
  }
  packet(image,good.slice(1),null);
  assert.throws(()=>addon(image)(Buffer.alloc(0)));
}
corpus();guardCases();stock();lengths();veryWide();raw();
if(audit){
  const run=spawnSync("../../build/strata/strata-audit",[],{input:Buffer.concat(packets),encoding:"utf8",timeout:120000});
  assert.equal(run.status,0,run.stderr);
  assert.equal(run.stdout.trim(),stats.packets+" "+stats.rejected);
}
console.log(JSON.stringify({audit,...stats}));
