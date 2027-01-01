"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {sparse,countClose}=require("../web/sparse.js");
const {costs}=require("../web/costs.js");
const {ordered,compare}=require("./oracle.js");
const Host=require("../../chronicle/app/factory.js");
const Cadence=require("../web/cadence.js");
const events=[null,"blocked","full","shipped"];
const watch=event=>event?{cell:0,event}:null;
const timer=(period,next)=>({period:BigInt(period),next:BigInt(next)});
const clock=(period,next,t=0n)=>({period,phase:Number((BigInt(period)-(t+BigInt(next))%BigInt(period))%BigInt(period))});
function enumerate(a,b,span,d){
  let pairs=0n;
  for(let x=a.next;x<=span;x+=a.period)for(let y=b.next;y<=span;y+=b.period)
    if(x-y<d&&y-x<d)pairs++;
  return pairs;
}
function pairs(){
  let checks=0;
  for(let p=1;p<=7;p++)for(let q=1;q<=7;q++)
    for(let i=1;i<=p;i++)for(let j=1;j<=q;j++)
      for(const span of [0n,1n,BigInt(i),BigInt(j),11n,37n])for(const d of [1n,2n,5n,9n]){
        const a=timer(p,i),b=timer(q,j);
        assert.equal(countClose(a,b,span,d),enumerate(a,b,span,d));
        checks++;
      }
  const n=(1n<<4021n)+437n;
  for(const [p,d] of [[1n,1n],[17n,17n],[17n,18n],[999999937n,1000000000n]]){
    const a=timer(p,1),b=timer(p,p);
    const r=(d-1n)/p;
    assert.equal(countClose(a,a,n*p,d),n*(2n*r+1n)-r*(r+1n));
    assert.equal(countClose(a,b,n*p,1n),p===1n?n:0n);
    checks+=2;
  }
  const u=1000000000n,v=999999937n;
  for(const d of [1n,127n,v]){
    assert.equal(countClose(timer(u,u),timer(v,v),n*u*v,d),n*(2n*d-1n));
    checks++;
  }
  return checks;
}
function longRun(){
  const c={...clock(3,2),lanes:[
    {...clock(30,2),capacity:1},{...clock(45,7),capacity:16},
    {...clock(60,11),capacity:4096},{...clock(2,1),capacity:65535}
  ]};
  const plan=Cadence.create([c]),s=plan.initial(),x=s.cells[0];
  x.turn=1;x.enabled[3]=false;x.bus=13;x.idle=127n;
  const period=180n,copies=(1n<<240n)+31n;
  s.t=(1n<<137n)*period;
  const loop=ordered([c],s,period),z=loop.state.cells[0];
  assert.deepEqual(z.q,x.q);
  assert.equal(z.turn,x.turn);
  const tiled=structuredClone(s),y=tiled.cells[0];
  tiled.t+=period*copies;
  y.idle+=copies*(z.idle-x.idle);
  for(const key of ["shipped","blocked"])y[key]=x[key].map((v,i)=>v+copies*(z[key][i]-v));
  y.bus=Number((BigInt(x.bus)+copies*BigInt((z.bus-x.bus)&15))%16n);
  let checks=0;
  for(const event of events)for(const tail of [0n,2n,5n,11n,179n]){
    const w=watch(event),head=ordered([c],s,period,w);
    const expected=head.hit?head:ordered([c],tiled,tail,w);
    if(!head.hit)for(const key of ["calls","clocks"])expected.work[key]+=copies*loop.work[key];
    const actual=plan.advance(s,copies*period+tail,w);
    compare(actual,expected);
    assert.equal(actual.work.sparse,1);
    checks++;
  }
  return checks;
}
function campaign(seed="phase",n=1500){
  assert(Number.isInteger(n)&&n>0);
  const cost=costs(),stats={seed,n,accepted:0,declined:0,queries:0,hits:0,stock:0};
  function check(c,s,t,must=null){
    let accepted=null;
    for(const event of events){
      const state=structuredClone(s);
      const out=sparse(c,state.cells[0],s.t,s.t+t,event,cost);
      if(accepted===null){
        accepted=!!out;
        if(must!==null)assert.equal(accepted,must);
        if(accepted){
          stats.accepted++;
          if(s.cells[0].q.some(Boolean))stats.stock++;
        }else stats.declined++;
      }
      assert.equal(!!out,accepted);
      if(!out){assert.deepEqual(state,s);continue}
      state.t=out.t;
      const hit=out.lanes?{cell:0,event,t:out.t,lanes:out.lanes}:null;
      compare({state,hit,work:out},ordered([c],s,t,watch(event)));
      stats.queries++;
      if(hit)stats.hits++;
    }
  }
  const cell={...clock(5,4),lanes:[{...clock(30,4),capacity:1},{...clock(45,9),capacity:16}]};
  const model=Host.create([cell]);
  for(const t of [1n,3n,4n,8n,9n,10n,59n,500n]){
    const s=model.initial();
    s.cells[0].q[1]=1;
    check(cell,s,t,true);
  }
  for(const next of [2,4]){
    const near={...clock(5,4),lanes:[{...clock(10,3),capacity:1},{...clock(10,next),capacity:1}]};
    check(near,Host.create([near]).initial(),137n,next===4);
  }
  for(const alter of [
    (c,x)=>x.packing=false,
    (c,x)=>x.q[1]=2,
    (c,x)=>x.q.fill(1),
    (c,x)=>{x.q[0]=1;c.lanes.push({...clock(15,14),capacity:1});x.enabled[0]=false;
      x.enabled.push(true);x.q.push(0);x.shipped.push(0n);x.blocked.push(0n)},
    (c,x)=>x.q[0]=1,
    (c,x)=>{x.q[1]=1;Object.assign(c.lanes[0],clock(30,3))},
    c=>Object.assign(c.lanes[1],clock(45,4)),
    c=>Object.assign(c.lanes[1],clock(5,4))
  ]){
    const c=structuredClone(cell),s=model.initial();
    alter(c,s.cells[0]);
    check(c,s,180n,false);
  }
  for(let j=0;j<n;j++){
    let cursor=0,bytes;
    const r=m=>{
      if(!(cursor%32))bytes=createHash("sha256").update(JSON.stringify([seed,j,cursor])).digest();
      return bytes[cursor++%32]%m;
    };
    const d=1+r(13),m=2+r(14),step=(m+2)*d,offset=r(d);
    const kind=j%5,t=BigInt(1+r(225)),start=BigInt(r(251))+(j%3?1n<<BigInt(70+r(180)):0n);
    const c={...clock(d,1+r(d),start),lanes:Array.from({length:m},(_,i)=>{
      let next=(i+2)*d+offset,period=step*(1+r(5));
      if(kind===2)period=[263,269,271,277,281,283,293][i%7];
      if(kind>=3){period=d+1+r(89);next=kind===4?1:1+r(period)}
      return {...clock(period,next,start),capacity:[1,2,16,255,256,4095,4096,65535][r(8)]};
    })};
    if(m<16)c.lanes.push({...clock(1,1,start),capacity:17});
    const s=Host.create([c]).initial(),x=s.cells[0];
    s.t=start;x.turn=r(c.lanes.length);x.bus=r(16);x.idle=BigInt(r(51))<<155n;
    if(m<16)x.enabled[m]=false;
    if(j%2)x.q[r(m)]=1;
    for(const i of x.q.keys()){x.shipped[i]=BigInt(r(57))<<85n;x.blocked[i]=BigInt(r(91))}
    try{check(c,s,t,kind<=2?true:kind===4?false:null)}
    catch(e){console.error({seed,j,c:JSON.stringify(c),s,t});throw e}
  }
  return stats;
}
if(require.main===module)console.log(JSON.stringify({pairs:pairs(),long:longRun(),...campaign(process.argv[2],Number(process.argv[3]??1500))}));
module.exports={campaign};
