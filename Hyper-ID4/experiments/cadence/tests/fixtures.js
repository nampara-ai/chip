"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const indices=n=>Array.from({length:n},(_,i)=>i);
const widths=[1,2,15,16,17,255,256,257,4095,4096,4097,65535];
const events=["full","shipped","blocked"];
function generator(seed,index){
  let cursor=0,pool=Buffer.alloc(0);
  return n=>{
    assert(Number.isInteger(n)&&n>=1&&n<=2**32);
    for(;;){
      if(!pool.length)pool=createHash("sha256").update(JSON.stringify([seed,index,cursor++])).digest();
      const z=pool.readUInt32LE(0);
      pool=pool.subarray(4);
      if(z<2**32-2**32%n)return z%n;
    }
  };
}
function draw(seed,index){
  const r=generator(seed,index),pick=list=>list[r(list.length)];
  const kind=index%8;
  const origin=index%3?(1n<<BigInt(54+r(3900)))+BigInt(r(99991)):BigInt(r(99991));
  const horizon=[180,511,1103,4096,1500,35000000000,2117,997][kind];
  const t=BigInt(1+r(horizon<=2**32?horizon:1000000)*(kind===5?35000:1));
  const mid=BigInt(r(1001))*t/1000n;
  const at=origin+1n+mid%t;
  const clock=base=>{
    let period;
    switch(kind){
      case 0:period=1+r(8);break;
      case 1:period=1+r(71);break;
      case 2:period=pick([11,13,17,19,23,29,31,37,41,43,47]);break;
      case 3:period=61+r(983);break;
      case 4:period=base+r(5)-2;break;
      case 5:period=1000000000-r(1000003);break;
      case 6:period=pick([91,91,182,273,56,84,68,136]);break;
      default:period=10+r(200);
    }
    const phase=[1,3,6].includes(kind)?Number((BigInt(period)-at%BigInt(period))%BigInt(period)):r(period);
    return {period,phase};
  };
  const spec=indices(1+r(3)).map((_,id)=>{
    const base=32+r(41);
    const lanes=indices(kind===7&&id===0?16:1+r(5)).map(()=>({
      ...clock(base),capacity:r(4)?pick(widths):1+r(65535)
    }));
    return {...clock(base),lanes};
  });
  const counter=()=>BigInt(r(256))<<BigInt(r(4070));
  const cells=spec.map(({lanes})=>({
    q:lanes.map(({capacity:c})=>pick([0,c,c-1,r(c+1),Math.min(pick(widths),c)])),
    turn:r(lanes.length),shipped:lanes.map(counter),blocked:lanes.map(counter),
    enabled:lanes.map(()=>!!r(4)),packing:!!r(4),idle:counter(),bus:r(16)
  }));
  const cell=r(cells.length),lane=r(cells[cell].q.length);
  return {spec,start:{t:origin,cells},t,mid,watch:{cell,event:events[index%3]},
    changes:[{cell,lane,enabled:!cells[cell].enabled[lane]},{cell,enabled:!cells[cell].packing}]};
}
function fixtures({plans,stats,stationary,synchronous,projection,orbit,compare,solver}){
  for(let mask=0;mask<8;mask++){
    const port=i=>({period:2,phase:(mask>>i)&1});
    const {test,cad}=plans([{...port(0),lanes:[{...port(1),capacity:1},{...port(2),capacity:2}]}]);
    for(let j=0;j<96;j++){
      const s=cad.initial(),x=s.cells[0];
      x.q=[j%2,Math.floor(j/2)%3];x.turn=Math.floor(j/6)%2;
      const gates=Math.floor(j/12);
      x.packing=!!(gates&4);x.enabled=[!!(gates&1),!!(gates&2)];
      x.bus=j%16;
      for(const event of [null,...events]){
        test(s,1n,event?{cell:0,event}:null);
        stats.exhaustive++;
      }
    }
  }
  const huge=(1n<<4095n)+731n;
  const base=(1n<<2050n)-1228n;
  const spec=[{period:420,phase:79,lanes:[1,2,3,5,7,12,21,28,30,35,42,60,70,140,210,420].map((p,i)=>
    ({period:p,phase:79%p,capacity:widths[i%widths.length]}))}];
  const uniform=plans(spec),full=uniform.cad.initial();
  full.cells[0].turn=14;full.cells[0].q=spec[0].lanes.map(l=>l.capacity);full.t=base;
  for(const n of [0n,1234n,huge]){
    const result=uniform.test(full,n,{cell:0,event:"full"},synchronous);
    uniform.split(full,n,n/3n,result);
  }
  const off=plans([{period:84,phase:58,lanes:[997,21,35,1,999999937,1000000000].map((period,i)=>
    ({period,phase:(period-1+i*7)%period,capacity:[4096,16,255,257,65535,15][i]}))}]);
  const parked=off.cad.initial(),x=parked.cells[0];
  parked.t=base;x.enabled.fill(false);
  for(const packing of [true,false]){
    x.packing=packing;
    for(const n of [701n,huge])off.test(parked,n,{cell:0,event:"blocked"},stationary);
  }
  x.q=[4095,15,55,0,1,15];x.enabled=[true,true,false,true,true,false];
  for(const n of [701n,huge]){
    const out=off.test(parked,n,{cell:0,event:"shipped"},stationary);
    off.split(parked,n,n/2n,out);
  }
  for(const p of [17,23,29]){
    const single=plans([{period:23,phase:6,lanes:[{period:7,phase:2,capacity:255},{period:p,phase:6,capacity:16}]}]);
    const init=single.cad.initial(),cell=init.cells[0];
    init.t=base;cell.enabled[0]=false;cell.q=[0,8];
    const long=(1n<<135n)+811n;
    const outcome=single.test(init,long,null,orbit);
    single.split(init,long,long/5n,outcome);
    for(const event of events)single.test(init,96128n,{cell:0,event});
  }
  const window=1n<<36n;
  const crossing=plans([{period:999999937,phase:21,lanes:[{period:1000000000,phase:Number((1000000000n-(base+window)%1000000000n)%1000000000n),capacity:69},
    {period:999999929,phase:8421,capacity:65535}]}]);
  const across=crossing.cad.initial();
  across.t=base;
  for(const open of [true,false]){
    across.cells[0].packing=open;
    for(const n of [window-1n,window,window+1n,3n*window+5n]){
      const r=crossing.test(across,n,{cell:0,event:"full"});
      if(!open)assert.equal(r.hit?.t??null,n>=window?base+window:null);
      const z=crossing.test(across,n);
      crossing.split(across,n,n>=window?window:31n,z);
    }
  }
  const exotic=plans([{period:17,phase:11,lanes:[73,79,83,89,97,101,103,107,109,113,170,85].map((period,i)=>
    ({period,phase:(period-1-5*i)%period,capacity:widths[i]}))}]);
  const target=exotic.cad.initial(),source=target.cells[0];
  target.t=base;source.turn=9;source.q=widths.slice();
  for(const gap of [2,9]){source.q[gap]=0;source.enabled[gap]=false}
  const distant=(1n<<256n)+16827n;
  for(const n of [11n,50001n,distant]){
    const ans=exotic.test(target,n,null,projection);
    if(n===distant)exotic.split(target,n,n-1203n,ans);
  }
  const sustained=plans([{phase:2,period:9,lanes:[{period:27,phase:14,capacity:15},
    {period:28,phase:17,capacity:65535},{period:21,phase:14,capacity:3}]}]);
  const drift=sustained.cad.initial();
  drift.t=4n;drift.cells[0].q=[15,512,2];drift.cells[0].turn=2;
  for(const n of [36864n,36865n,40000n]){
    const event=sustained.test(drift,n,{cell:0,event:"blocked"});
    assert.deepEqual(event.hit,{cell:0,event:"blocked",lanes:[0],t:13n});
    const all=sustained.test(drift,n);
    sustained.split(drift,n,9n,all);
    assert(all.state.cells[0].q[1]<512);
  }
  const beyond=plans([{period:7,phase:3,lanes:[31,51,29,28].map((period,i)=>({period,phase:7*i,capacity:65535}))}]);
  const stock=beyond.cad.initial();
  stock.cells[0].q=[5000,7500,4087,2801];
  stock.t=base;
  const long=35271n;
  const depleted=beyond.test(stock,long,{cell:0,event:"blocked"});
  assert.equal(depleted.hit,null);
  beyond.split(stock,long,1725n,depleted);
  const edges=plans([{period:1,lanes:widths.map(()=>({period:2,capacity:65535}))}]);
  const ex=edges.cad.initial();
  ex.cells[0].q=widths.slice();
  for(const enabled of [false,true]){
    ex.cells[0].enabled.fill(enabled);
    edges.test(ex,201n);
    ex.cells[0].packing=false;
    edges.test(ex,61n);
    ex.cells[0].packing=true;
  }
  for(const change of [-1,0,1]){
    const service=31,limit=4*service+change;
    const c={period:service,phase:23,lanes:[limit,123,11,59,73].map((p,i)=>
      ({period:p,phase:(p-1-i+2*p)%p,capacity:[1,16,4096,1,255][i]}))};
    const group=plans([c]),s=group.cad.initial();
    s.t=base;s.cells[0].turn=3;
    s.cells[0].q=[1,16,0,1,255];s.cells[0].enabled[2]=false;
    const n=80009n;
    const out=group.test(s,n);
    group.split(s,n,12345n,out);
    for(const event of events)group.test(s,n,{cell:0,event});
  }
  const c={period:2,phase:0,lanes:[1,2,3,4].map(capacity=>({capacity,period:2,phase:0}))};
  const pair=plans([c,c]),s=pair.cad.initial();
  s.cells[0].q=[1,1,2,4];s.cells[1]=s.cells[0];
  s.cells[0].shipped=s.cells[0].blocked;
  const y=pair.test(s,23n,{cell:1,event:"full"});
  assert.deepEqual(y.hit,{t:2n,event:"full",cell:1,lanes:[1,2]});
  for(const fn of [
    v=>v.state.cells[0].q[0]--,v=>v.state.cells[1].blocked[3]++,v=>v.state.cells[1].turn++,
    v=>v.state.cells[1].bus^=8,v=>v.hit.lanes.reverse(),v=>v.hit.lanes.push(0),v=>v.hit.t--,
    v=>v.state.t++,v=>v.work.calls++,v=>v.work.clocks--
  ]){
    const altered=structuredClone(y);fn(altered);
    assert.throws(()=>compare(altered,y),assert.AssertionError);
    stats.mutants++;
  }
  const bad=f=>{assert.throws(f,RangeError);stats.invalid++};
  for(const delta of [-1n,0,0.5,NaN,"1",1n<<4096n])bad(()=>pair.cad.advance(s,delta));
  for(const watch of [{cell:0,event:"unknown"},{cell:-1,event:"blocked"},{cell:2,event:"full"}])
    bad(()=>pair.cad.advance(s,1n,watch));
  for(const change of [x=>x.t=1n<<4096n,x=>x.cells.pop(),x=>x.cells[0].q[0]=2,x=>x.cells[0].turn=4,
    x=>x.cells[0].bus=16,x=>x.cells[1].idle=-1n,x=>x.cells[1].enabled[0]=1,
    x=>x.cells[0].shipped[0]=1n<<4096n,x=>x.cells[0].packing="yes",x=>x.cells[0].blocked[3]=(1n<<4096n)-1n]){
    const z=pair.cad.initial();z.cells[0].q=[1,1,2,4];change(z);
    const copy=structuredClone(z);bad(()=>pair.cad.advance(z,2n));assert.deepEqual(z,copy);
  }
  const max=pair.cad.initial();max.t=(1n<<4096n)-1n;
  pair.test(max,0n);bad(()=>pair.cad.advance(max,1n));
  for(const spec of [[],[{period:0,lanes:[{capacity:1,period:2}]}],[{...c,phase:2}],
    [{...c,lanes:[]}],[{...c,lanes:[{period:2,capacity:65536}]}],[{...c,lanes:Array(17).fill(c.lanes[0])}]])
    bad(()=>solver.create(spec));
}
module.exports={draw,fixtures};
