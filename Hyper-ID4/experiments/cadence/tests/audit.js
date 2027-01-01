"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {execFileSync,spawnSync}=require("node:child_process");
const {costs,encode}=require("../web/costs.js");
const {ordered,stationary,synchronous,compare}=require("./oracle.js");
const Foundry=require("../../foundry/web/factory.js");
const events=[null,"shipped","full","blocked"];
const image=encode(costs()),header=16,stride=8,words=header+16*stride;
const buffers=[image];
const stats={packets:0,direct:0,instructions:0,hits:0,ties:0,extreme:0};
const vec=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const period=x=>BigInt(x.period);
const rank=(x,t)=>(t+BigInt(x.phase))/period(x);
const due=(x,t)=>Number((rank(x,t)+1n)*period(x)-BigInt(x.phase)-t);
function record(p,s,t,id,oracle=ordered){
  const watch=id?{cell:0,event:events[id]}:null;
  const a=oracle(p.config,s,BigInt(t),watch);
  if(oracle===ordered){
    const direct=p.direct(s,BigInt(t),watch);
    compare(direct,a);
    assert.equal(BigInt(direct.work.steps),a.work.clocks);
    stats.direct++;
    stats.instructions+=direct.work.steps;
  }else stats.extreme++;
  const c=p.config[0],before=s.cells[0],after=a.state.cells[0],end=a.state.t;
  const count=l=>Number(rank(l,end)-rank(l,s.t));
  const x=new Float64Array(words);
  x.set([c.lanes.length,c.period,due(c,s.t),t,before.turn,before.bus,+before.packing,id,2000000]);
  for(const [j,l] of c.lanes.entries())x.set([l.period,due(l,s.t),l.capacity,before.q[j],+before.enabled[j]],header+j*stride);
  const y=x.slice();
  const mask=a.hit?a.hit.lanes.reduce((m,i)=>m|(1<<i),0):0;
  if(mask)stats.hits++;
  if(mask&(mask-1))stats.ties++;
  y[4]=after.turn;y[5]=after.bus;
  y.set([Number(after.idle-before.idle),Number(end-s.t),mask,Number(a.work.calls),Number(a.work.clocks),
    0,count(c),c.lanes.reduce((n,l)=>n+count(l),0)],8);
  for(const j of c.lanes.keys()){
    const offset=header+j*stride;
    y[offset+3]=after.q[j];
    y[offset+5]=Number(after.shipped[j]-before.shipped[j]);
    y[offset+6]=Number(after.blocked[j]-before.blocked[j]);
  }
  assert(x.every(Number.isSafeInteger)&&y.every(Number.isSafeInteger));
  buffers.push(Buffer.from(x.buffer),Buffer.from(y.buffer));
  stats.packets++;
}
function suite(){
  for(let dock=0;dock<2;dock++)for(let a=0;a<2;a++)for(let b=0;b<3;b++){
    const p=Foundry.create([{period:2,phase:dock,lanes:[{period:2,phase:a,capacity:2},{period:3,phase:b,capacity:3}]}]);
    for(let i=0;i<=2;i++)for(let j=0;j<=3;j++)for(let switches=0;switches<16;switches++){
      const s=p.initial(),x=s.cells[0];
      s.t=(1n<<93n)+29n;
      x.q=[i,j];x.enabled=[!!(switches&1),!!(switches&2)];
      x.packing=!!(switches&4);x.turn=switches>>3;x.bus=switches;
      for(let event=0;event<4;event++)record(p,s,7,event);
    }
  }
  const widths=[1,2,15,16,17,254,255,256,257,4094,4095,4096,4097,65533,65534,65535];
  const full=Foundry.create([{period:1,lanes:widths.map(()=>({period:1,capacity:1}))}]);
  for(const q of [0,1])for(const event of events.keys()){
    const s=full.initial();s.cells[0].q.fill(q);s.cells[0].turn=15;
    record(full,s,2,event);
  }
  const burst=Foundry.create([{period:97,phase:96,lanes:widths.map((capacity,i)=>({period:i%5+1,capacity}))}]);
  for(const j of widths.keys()){
    const s=burst.initial(),x=s.cells[0];
    x.q=widths.map((v,i)=>i===j?v:Math.max(0,v-19));
    x.turn=j;
    for(const t of [0,1,2,97,98,99,201])record(burst,s,t,0);
  }
  const busy=Foundry.create([{period:1000000000,lanes:widths.map(capacity=>({period:1,capacity}))}]);
  const idle=Foundry.create([{period:1,lanes:widths.map((capacity,j)=>({period:1000000000-j,capacity}))}]);
  for(const [p,oracle] of [[busy,synchronous],[idle,stationary]]){
    const s=p.initial(),x=s.cells[0];
    s.t=1000000000n-29n;
    if(p===busy){x.q=widths.slice();x.turn=14}
    else x.enabled.fill(false);
    const [c]=p.config;
    assert([c,...c.lanes].every(l=>due(l,s.t)<=47));
    const z=ordered(p.config,s,47n);
    compare(oracle(p.config,s,47n),z);
    compare(p.direct(s,47n),z);
    for(const t of [2**32-1,2**32,2**32+1,2**36-1,2**36])record(p,s,t,0,oracle);
  }
}
const mutants=[
  ["arbitration","choose(active,turn)","choose(active,0)"],
  ["cursor","turn=chosen+1==n?0:chosen+1;","turn=chosen;"],
  ["packing","if(packing&&active){","if(active){"],
  ["queue-order","lower(k,l->cap-q)","lower(k,l->cap-l->q)"],
  ["released","gap==1","gap==2"],
  ["deadline","if(candidate>*stop)","if(candidate>=*stop)"],
  ["simultaneous","*hits|=1u<<i;","*hits=1u<<i;"],
  ["shipment-time","stop=dock;","stop=dock+1;"],
  ["tie-calls","-(tie?l->depth:0)","+(tie?l->depth:0)"],
  ["selection-cost","clocks+=c->selected;","clocks+=2*c->selected;"],
  ["digit-flux","clocks-=(Tick)c->flux*potential(l->q);","clocks+=(Tick)c->flux*potential(l->q);"],
  ["integral","2*(Tick)area+after-before","(Tick)area+after-before"],
  ["volume","l->blocked+=k-pushed;","l->blocked+=k;"],
  ["telemetry","signal+=k*(2*i+1);","signal+=k*(2*i+1)*l->enabled;"],
  ["idle","if(packing)idle+=count;","if(packing)idle+=count-1;"]
];
function audit(dir){
  suite();
  const data=path.join(dir,"cases.bin"),file=path.join(dir,"kernel.c"),exe=path.join(dir,"test");
  fs.writeFileSync(data,Buffer.concat(buffers));
  function invoke(code,release=false){
    fs.writeFileSync(file,code);
    const opts=release?["-O3","-march=native"]:["-O1","-g","-no-pie","-fno-omit-frame-pointer",
      "-fsanitize=address,undefined","-fno-sanitize-recover=all"];
    execFileSync("gcc",["-std=c17","-Wall","-Wextra","-Wpedantic","-Werror","-Inative",
      ...opts,file,"tests/audit.c","-lm","-o",exe]);
    const fd=fs.openSync(data,"r");
    try{
      const r=spawnSync(exe,[],{stdio:[fd,"pipe","pipe"],encoding:"utf8",timeout:60000});
      if(r.error)throw r.error;
      assert.equal(r.signal,null);
      return r;
    }finally{fs.closeSync(fd)}
  }
  const code=fs.readFileSync("native/schedule.c","utf8");
  assert.equal(image.length,263);
  for(const release of [false,true]){
    const r=invoke(code,release);
    assert.equal(r.status,0,r.stderr);
    assert.equal(r.stderr,"");
    const expected=(9+16*5)*6+8;
    assert.equal(r.stdout,stats.packets+" "+expected+"\n");
    stats.invalid=expected;
  }
  const witnesses={};
  for(const [name,from,to] of mutants){
    assert.equal(code.split(from).length,2,name);
    const r=invoke(code.replace(from,to));
    assert.equal(r.status,7,name+" "+r.stderr);
    const m=r.stderr.match(/^mismatch (\d+) (\d+) (-?\d+) (-?\d+)\n$/);
    assert(m,name+" "+r.stderr);
    const [,i,j,value,want]=m.map(Number);
    assert(i<stats.packets&&j<words&&j!==13);
    assert.notEqual(value,want);
    const expected=buffers[2*i+2];
    assert.equal(new Float64Array(expected.buffer,expected.byteOffset,words)[j],want);
    witnesses[name]={i,j,value,want};
  }
  return {...stats,rejected:mutants.length,witnesses};
}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"cadence-audit-"));
try{console.log(JSON.stringify(audit(dir)))}
finally{fs.rmSync(dir,{recursive:true,force:true})}
