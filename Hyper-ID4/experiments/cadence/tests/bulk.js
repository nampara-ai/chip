"use strict";
const assert=require("node:assert/strict");
const F=require("../../foundry/web/factory.js");
const {costs}=require("../web/costs.js");
const {bulk,weighted,floors}=require("../web/bulk.js");

function random(seed){
  let z=0;
  for(const c of String(seed))z=Math.imul(z^c.charCodeAt(0),16777619);
  return n=>{
    z=(Math.imul(z,1664525)+1013904223)>>>0;
    return Math.floor(n*z/4294967296);
  };
}
function literal(q,cap,table){
  let total=0;
  while(cap){
    total+=table[cap%16][q%16];
    q=Math.trunc(q/16);
    cap=Math.trunc(cap/16);
  }
  return total;
}
function algebra(){
  let sums=0,curves=0;
  for(let m=1;m<25;m++)for(let a=0;a<24;a++)for(let b=0;b<24;b++){
    let direct=0;
    for(let n=0;n<=12;n++){
      assert.equal(floors(BigInt(n),BigInt(m),BigInt(a),BigInt(b)),BigInt(direct));
      direct+=Math.floor((n*a+b)/m);
      sums++;
    }
  }
  const r=random("digit-shapes"),matrix=()=>Array.from({length:16},()=>r(256));
  const summary=Array.from({length:16},matrix);
  for(const cap of [15,16,255,256,4095,4096,65535])for(let i=0;i<128;i++){
    const n=1+r(80),m=1+r(256),b=r(cap*m);
    const a=r(Math.floor(((cap+1)*m-b)/n)+1);
    let direct=0;
    for(let k=0;k<n;k++)direct+=literal(Math.floor((k*a+b)/m),cap,summary);
    assert.equal(weighted({summary},BigInt(cap),BigInt(n),BigInt(m),BigInt(a),BigInt(b)),BigInt(direct));
    curves++;
  }
  return {sums,curves};
}
function project(method,c,s,n,event=null){
  const out=structuredClone(s);
  const {t,lanes,calls,clocks,terms}=method(c,out.cells[0],s.t,s.t+n,event,costs());
  assert(Number.isInteger(terms)&&terms>=0&&terms<=11+5*c.lanes.length);
  out.t=t;
  return {state:out,hit:lanes?{t,event,cell:0,lanes}:null,calls,clocks};
}
function scheduler(method,c,s,n,event,expected){
  const api=require("../web/cadence.js").create([c]);
  const saved=structuredClone(s);
  const x=api.advance(s,n,event?{cell:0,event}:null);
  assert.deepEqual(saved,s);
  assert.equal(x.work[method===bulk?"bulk":"solo"],1);
  assert.equal(x.work.blocks,0);
  assert.deepEqual({state:x.state,hit:x.hit,calls:x.work.calls,clocks:x.work.clocks},expected);
}
function compare(method,p,s,n,event,stats,wide=false){
  const watch=event?{cell:0,event}:null;
  const ref=(wide?p.advance:p.direct)(s,n,watch);
  const out=project(method,p.config[0],s,n,event);
  assert.deepEqual(out,{state:ref.state,hit:ref.hit,calls:ref.work.calls,clocks:ref.work.clocks});
  if(wide){
    scheduler(method,p.config[0],s,n,event,out);
    stats.wide++;
  }
  else{
    stats.direct++;
    stats.instructions+=ref.work.steps;
  }
  if(ref.hit){
    stats.hits++;
    if(ref.hit.lanes.length>1)stats.ties++;
  }
  return out;
}
function maxSpan(){
  const cost=costs(),p=999999937n,cap=65535,phase=787;
  const spec={period:1,phase:0,lanes:[{period:Number(p),phase,capacity:cap}]};
  const f=F.create([spec]),s=f.initial();
  s.cells[0].packing=false;
  s.t=(1n<<192n)+19n;
  const end=(1n<<4096n)-1n,n=end-s.t;
  const result=project(bulk,spec,s,n);
  scheduler(bulk,spec,s,n,null,result);
  const arr=(end+BigInt(phase))/p-(s.t+BigInt(phase))/p;
  let pre=0n,post=0n,adjust=0n;
  let delay=p-(s.t+BigInt(phase))%p;
  for(let x=0;x<cap;x++){
    pre+=BigInt(literal(x,cap,cost.summary))*delay;
    delay=p;
    post+=BigInt(literal(x+1,cap,cost.summary));
    let digits=x,carries=0;
    while((digits&15)===15){digits>>=4;carries++}
    adjust+=BigInt(4*cost.adjust-carries*cost.flux);
  }
  const full=BigInt(literal(cap,cap,cost.summary));
  const after=n-((s.t+BigInt(phase))/p+BigInt(cap))*p+s.t+BigInt(phase);
  pre+=full*after;
  post+=full*(arr-BigInt(cap));
  adjust+=BigInt(4*cost.adjust)*(arr-BigInt(cap));
  assert.equal(result.clocks,pre+post+adjust+n*BigInt(cost.signal+cost.dispatch)+
    arr*BigInt(cost.signal+cost.admit+cost.edge));
  assert.equal(result.calls,n*6n+arr*11n);
  assert.equal(result.state.cells[0].blocked[0],arr-BigInt(cap));
  assert.equal(result.state.t,end);
  assert.equal(result.state.cells[0].q[0],cap);
  assert.equal(result.state.cells[0].bus,Number((8n*n+arr)%16n));
  assert.throws(()=>bulk(spec,f.initial().cells[0],0n,n,null,cost),RangeError);
  return cap;
}
function sample(method,seed,n){
  assert(Number.isInteger(n)&&n>0&&n<=10000);
  const passive=method===bulk,rand=random(String(seed)+(passive?"bulk":"solo"));
  const stats={seed,draws:n,direct:0,instructions:0,wide:0,hits:0,ties:0,splits:0};
  for(let j=0;j<n;j++){
    const short=j%4===0,count=1+rand(5);
    function clock(){
      const period=1+rand(short?4:30);
      return {period,phase:rand(period)};
    }
    const lanes=Array.from({length:count},()=>({...clock(),
      capacity:short?1+rand(4):[1,2,15,16,255,256,4095,4096,65535,1+rand(65535)][rand(10)]}));
    const p=F.create([{...clock(),lanes}]),state=p.initial();
    const active=rand(count),s=state.cells[0];
    s.packing=!passive||j%7===0;
    s.bus=rand(16);s.turn=rand(count);
    s.idle=1n<<94n;
    if(rand(2))state.t=1n<<BigInt(80+rand(2000));
    state.t+=BigInt(rand(40));
    for(let i=0;i<count;i++){
      const cap=lanes[i].capacity;
      s.enabled[i]=passive?!s.packing&&!!rand(2):i===active;
      const q=[cap,cap-1,0,rand(cap+1)][rand(4)];
      s.q[i]=s.packing&&!s.enabled[i]?0:q;
      s.blocked[i]=BigInt(rand(128))<<81n;
      s.shipped[i]=BigInt(rand(128))<<73n;
    }
    const span=BigInt(100+rand(400)),part=BigInt(rand(Number(span)+1));
    const out=compare(method,p,state,span,null,stats);
    for(const event of ["full","blocked","shipped"]){
      const trial=compare(method,p,state,span,event,stats);
      if(trial.hit){
        const length=trial.hit.t-state.t;
        compare(method,p,state,length-1n,event,stats);
        compare(method,p,state,length,event,stats);
      }
    }
    const first=project(method,p.config[0],state,part),last=project(method,p.config[0],first.state,span-part);
    assert.deepEqual(last.state,out.state);
    assert.equal(first.clocks+last.clocks,out.clocks);
    assert.equal(first.calls+last.calls,out.calls);
    stats.splits++;
    if(short){
      const big=(1n<<BigInt(80+rand(3300)))+BigInt(rand(1024));
      compare(method,p,state,big,null,stats,true);
    }
  }
  return stats;
}
function campaign(seed="dev",n=32){
  const stats=sample(bulk,seed,n);
  const period=4,phase=1;
  const p=F.create([{period,phase,lanes:[{period,phase,capacity:16},{period,phase,capacity:255}]}]);
  const y=p.initial();
  y.cells[0].q=[15,254];y.cells[0].packing=false;
  for(const event of ["full","blocked"]){
    const x=compare(bulk,p,y,8n,event,stats);
    assert.deepEqual(x.hit.lanes,[0,1]);
  }
  return stats;
}
module.exports={campaign,sample,project,scheduler};
if(require.main===module)console.log(JSON.stringify({
  algebra:algebra(),increasing:maxSpan(),
  campaign:campaign(process.argv[2],process.argv[3]===undefined?undefined:Number(process.argv[3]))
}));
