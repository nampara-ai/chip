"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const Aligned=require("./factory.js");
const Cadence=require("../web/cadence.js");
const Foundry=require("../../foundry/web/factory.js");
const events=["full","blocked","shipped"];
const lane=(period,capacity,phase=0)=>({period,phase,capacity});
const cell=(period,lanes,phase=0)=>({period,lanes,phase});
const max=(1n<<4096n)-1n;
function compare(actual,expected){
  assert.deepEqual(actual.state,expected.state);
  assert.deepEqual(actual.hit,expected.hit);
  for(const field of ["clocks","calls"])assert.equal(actual.work[field],expected.work[field]);
}
function campaign(seed="development",n=80){
  assert(seed.length&&Number.isInteger(n)&&n>=1);
  const stats={seed,n,queries:0,skips:0,hits:0,ties:0,literal:0,steps:0,splits:0,invalid:0};
  const digest=createHash("sha256");
  function plan(spec){
    const a=Aligned.create(spec),b=Cadence.create(spec),f=Foundry.create(spec);
    assert.deepEqual(a.config,b.config);
    assert.deepEqual(a.initial(),b.initial());
    digest.update(JSON.stringify(a.config));
    function query(s,t,w=null,literal=false){
      const before=structuredClone({s,w}),expected=b.advance(s,t,w),out=a.advance(s,t,w);
      compare(out,expected);
      const ticks=out.work.alignedCellTicks;
      assert.equal(typeof ticks,"bigint");
      assert(ticks>=0n&&ticks<=(out.state.t-s.t)*BigInt(spec.length));
      if(ticks)stats.skips++;
      if(out.hit){
        stats.hits++;
        if(out.hit.lanes.length>1)stats.ties++;
        const prior=a.advance(s,out.hit.t-s.t-1n,w);
        assert.equal(prior.hit,null);
        const next=a.advance(prior.state,1n,w);
        assert.deepEqual(next.hit,out.hit);
        assert.deepEqual(next.state,out.state);
        for(const k of ["calls","clocks"])assert.equal(prior.work[k]+next.work[k],out.work[k]);
      }
      if(literal){
        const direct=f.direct(s,t,w);
        compare(out,direct);
        assert.equal(out.work.clocks,BigInt(direct.work.steps));
        stats.steps+=direct.work.steps;
        stats.literal++;
      }
      assert.deepEqual({s,w},before);
      digest.update(JSON.stringify([s,t,w,expected.state,expected.hit,expected.work.calls,expected.work.clocks],
        (_,v)=>typeof v==="bigint"?v+"n":v));
      stats.queries++;
      return out;
    }
    function split(s,t,k){
      const whole=query(s,t),p=query(s,k),q=query(p.state,t-k);
      assert.deepEqual(whole.state,q.state);
      for(const field of ["clocks","calls"])assert.equal(whole.work[field],p.work[field]+q.work[field]);
      stats.splits++;
    }
    function reject(s,t,w=null){
      const prior=structuredClone(s);
      for(const engine of [b,a]){
        assert.throws(()=>engine.advance(s,t,w),RangeError);
        assert.deepEqual(s,prior);
      }
      stats.invalid++;
    }
    return {a,b,query,split,reject};
  }
  const fixed=cell(1,[lane(1,1)]),steady=plan([fixed,fixed,fixed]);
  const start=steady.a.initial();
  const [busy,empty,full]=start.cells;
  busy.q[0]=full.q[0]=1;empty.enabled[0]=false;full.packing=false;
  for(const delta of [0n,511n,512n,513n,2047n,(1n<<4095n)+13n]){
    const result=steady.query(start,delta,null,delta<=2047n);
    assert.equal(result.work.alignedCellTicks,delta>512n?3n*(delta-delta%60n-120n):0n);
    assert.equal(result.state.cells[0].shipped[0],delta);
    assert.equal(result.state.cells[1].idle,delta);
    assert.equal(result.state.cells[2].blocked[0],delta);
  }
  const duration=(1n<<230n)+571n;
  const boundary=structuredClone(start),[u,v,w]=boundary.cells;
  boundary.t=max-duration;
  u.shipped[0]=v.idle=w.blocked[0]=boundary.t;
  const final=steady.query(boundary,duration);
  assert.equal(final.state.t,max);
  assert.equal(final.state.cells[0].shipped[0],max);
  assert.equal(final.state.cells[1].idle,max);
  assert.equal(final.state.cells[2].blocked[0],max);
  steady.reject(boundary,duration+1n);
  steady.reject(boundary,duration+1n,{cell:0,event:"shipped"});
  for(const change of [x=>x[0].shipped[0]++,x=>x[1].idle++,x=>x[2].blocked[0]++]){
    const z=structuredClone(boundary);
    change(z.cells);
    steady.reject(z,duration);
    steady.query(z,duration,{cell:0,event:"shipped"});
  }
  steady.reject(start,-1n);
  steady.reject(start,0);
  steady.reject(start,max+1n);
  steady.reject(start,1024n,{cell:3,event:"full"});
  steady.reject(start,1024n,{cell:0,event:"idle"});
  for(const cap of [4,95,170,171,172,173,267,268,651]){
    const tied=plan([fixed,cell(1,[lane(1,cap),lane(1,cap),lane(8,16)])]);
    const s=tied.a.initial();
    s.t=(1n<<230n)+11n;
    s.cells[1].packing=false;s.cells[1].enabled[2]=false;
    const horizon=651n;
    for(const event of ["full","blocked"]){
      const r=tied.query(s,horizon,{cell:1,event},true);
      const d=BigInt(cap)+BigInt(event==="blocked");
      assert.deepEqual(r.hit,d>horizon?null:{t:s.t+d,lanes:[0,1],event,cell:1});
    }
    const a=tied.query(s,horizon,null,true);
    if(cap>=172)assert.equal(a.work.alignedCellTicks,0n);
    if(cap<=171)assert.equal(a.work.alignedCellTicks,2n*(horizon-267n));
    tied.split(s,horizon,171n);
  }
  const cursor=plan([fixed,cell(1,Array.from({length:7},()=>lane(1,1)))]);
  const cur=cursor.a.initial();
  cur.cells[1].q.fill(1);
  assert.equal(cursor.query(cur,709n,null,true).work.alignedCellTicks,0n);
  for(const p of [128,129]){
    const guarded=plan([fixed,cell(1,[lane(p,1)])]);
    const x=guarded.a.initial();
    x.cells[1].enabled[0]=false;
    assert.equal(guarded.query(x,1147n,null,true).work.alignedCellTicks>0n,p===128);
  }
  for(const k of [535,537]){
    const base=999983,d=base*k;
    const guarded=plan([cell(d,[lane(d,1)]),cell(d,[lane(base*128,1)])]);
    const x=guarded.a.initial();
    x.cells[1].enabled[0]=false;
    const r=guarded.query(x,BigInt(d)*777n,null,true);
    assert.equal(r.work.alignedCellTicks>0n,BigInt(d)*128n<=1n<<36n);
  }
  for(let i=0;i<n;i++){
    let counter=0,pool=Buffer.alloc(0);
    function r(k){
      for(;;){
        if(!pool.length)pool=createHash("sha256").update(JSON.stringify([seed,i,counter++])).digest();
        const value=pool.readUInt32LE(0);
        pool=pool.subarray(4);
        if(value<2**32-2**32%k)return value%k;
      }
    }
    const pick=list=>list[r(list.length)];
    const d=1+r(31),stable=i%4===0;
    const spec=Array.from({length:2+r(3)},(_,j)=>{
      const service=j===0||stable?d:d*pick([1,2,3]);
      const lanes=Array.from({length:stable?3:1+r(5)},(_,k)=>{
        const p=d*(stable?(k===2?4:1):pick([1,2,3,4,6,8,12]));
        return lane(p,pick([1,2,15,16,255,256,4096,65535]),r(p));
      });
      return cell(service,lanes,r(service));
    });
    const {a,b,query,split}=plan(spec),s=a.initial();
    s.t=(1n<<BigInt(53+r(3800)))+BigInt(r(5000));
    for(const [j,x] of s.cells.entries()){
      x.turn=r(x.q.length);x.bus=r(16);x.packing=stable||!!r(3);
      x.idle=BigInt(r(300))<<215n;
      for(const [k,l] of spec[j].lanes.entries()){
        x.enabled[k]=stable?k!==2:!!r(4);
        x.q[k]=stable?(k===2?0:l.capacity):pick([0,1,l.capacity,l.capacity-1,r(l.capacity+1)]);
        x.shipped[k]=BigInt(r(80))<<300n;x.blocked[k]=BigInt(r(200))<<90n;
      }
    }
    const t=BigInt((513+r(410))*d+r(d)),target=r(spec.length);
    const whole=query(s,t,null,i%12===0);
    if(stable)assert(whole.work.alignedCellTicks>0n);
    for(const event of events)query(s,t,{cell:target,event});
    const edit=i%2?{cell:target,enabled:!s.cells[target].packing}:
      {cell:target,lane:0,enabled:!s.cells[target].enabled[0]};
    const changed=a.edit(s,edit);
    assert.deepEqual(changed,b.edit(s,edit));
    query(changed,t,{cell:target,event:events[i%3]});
    split(s,t,BigInt(r(Number(t)+1)));
  }
  return {...stats,sha256:digest.digest("hex")};
}
module.exports={campaign};
if(require.main===module)console.log(JSON.stringify(campaign(process.argv[2],Number(process.argv[3]??80))));
