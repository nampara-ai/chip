"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const Foundry=require("../../foundry/web/factory.js");
const Chronicle=require("../../chronicle/app/factory.js");
const {draw,fixtures}=require("./fixtures.js");
const period=l=>BigInt(l.period);
const phase=l=>BigInt(l.phase??0);
const rank=(l,t)=>(t+phase(l))/period(l);
const count=(l,a,b)=>rank(l,b)-rank(l,a);
const select=(l,k)=>period(l)*k-phase(l);
const clone=s=>({t:s.t,cells:s.cells.map(x=>({...x,q:x.q.slice(),enabled:x.enabled.slice(),
  shipped:x.shipped.slice(),blocked:x.blocked.slice()}))});
const width=l=>l.capacity.toString(16).length;
function summary(l,q){
  const c=l.capacity.toString(16),v=q.toString(16).padStart(c.length,"0");
  return 13*c.length+[...v].filter(d=>d!=="0").length+[...v].filter((d,i)=>d!==c[i]).length;
}
function potential(q){
  let p=0;
  while(q>0){q=Math.floor(q/16);p+=q}
  return p;
}
function finish(spec,input,state,hit,calls,clocks){
  for(const [id,c] of spec.entries()){
    const x=input.cells[id],z=state.cells[id],service=count(c,input.t,state.t);
    let signal=BigInt(x.bus)+8n*service,busy=z.idle-x.idle;
    for(const [i,l] of c.lanes.entries()){
      const raw=count(l,input.t,state.t),sent=z.shipped[i]-x.shipped[i];
      signal+=BigInt(2*i+1)*raw;
      busy+=sent;
      assert.equal(sent+z.blocked[i]-x.blocked[i]+BigInt(z.q[i]-x.q[i]),x.enabled[i]?raw:0n);
      clocks+=BigInt(potential(x.q[i])-potential(z.q[i]));
    }
    assert.equal(busy,x.packing?service:0n);
    z.bus=Number(signal%16n);
  }
  return {state,hit,work:{calls,clocks}};
}
function ordered(spec,input,duration,watch){
  const state=clone(input),end=input.t+duration,calendar=new Map();
  let calls=0,clocks=0,hit=null;
  for(const [id,c] of spec.entries())for(const [j,l] of [c,...c.lanes].entries()){
    const last=rank(l,end);
    assert(last-rank(l,input.t)<=100000n);
    for(let k=rank(l,input.t)+1n;k<=last;k++){
      const t=select(l,k);
      if(!calendar.has(t))calendar.set(t,new Map());
      const cells=calendar.get(t);
      cells.set(id,(cells.get(id)||0)|(1<<j));
    }
  }
  const ticks=Array.from(calendar.keys()).sort((a,b)=>Number(a-b));
  for(const t of ticks){
    for(const [id,word] of calendar.get(t)){
      const c=spec[id],x=state.cells[id],q=x.q,n=q.length;
      const service=word&1,hits={shipped:[],full:[],blocked:[]};
      let selected=-1;
      if(service){
        if(x.packing){
          const active=q.flatMap((v,i)=>v?[i]:[]);
          active.sort((i,j)=>(i+n-x.turn)%n-(j+n-x.turn)%n);
          if(active.length){
            selected=active[0];hits.shipped.push(selected);
            x.turn=(selected+1)%n;
            x.shipped[selected]++;
          }else x.idle++;
        }
        calls+=1+n;
        clocks+=5+29*n+Number(selected>=0);
      }
      x.q=c.lanes.map((l,j)=>{
        const w=width(l),feed=(word>>(j+1))&1,take=Number(j===selected);
        const raw=q[j]-take+feed*Number(x.enabled[j]),y=Math.min(l.capacity,raw);
        if(raw>l.capacity){hits.blocked.push(j);x.blocked[j]++}
        if(q[j]<l.capacity&&y===l.capacity)hits.full.push(j);
        if(service||feed){calls+=w;clocks+=summary(l,q[j])}
        if(feed||take){calls+=w;clocks+=40*w}
        if(feed){calls+=3+w;clocks+=35+summary(l,y)}
        return y;
      });
      if(watch?.cell===id&&hits[watch.event].length)hit={...watch,t,lanes:hits[watch.event]};
    }
    if(hit)break;
  }
  state.t=hit?.t??end;
  return finish(spec,input,state,hit,BigInt(calls),BigInt(clocks));
}
function synchronous(spec,input,duration){
  const state=clone(input);
  state.t+=duration;
  let calls=0n,clocks=0n;
  for(const [id,c] of spec.entries()){
    const x=state.cells[id],n=x.q.length,k=count(c,input.t,state.t);
    assert(x.packing&&x.enabled.every(Boolean));
    calls+=k*BigInt(n+1);clocks+=k*BigInt(6+29*n);
    for(const [i,l] of c.lanes.entries()){
      assert.equal(x.q[i],l.capacity);
      assert.equal(c.period%l.period,0);
      assert.equal((phase(c)-phase(l))%period(l),0n);
      const raw=count(l,input.t,state.t);
      const delay=(i+n-x.turn)%n;
      const take=(k+BigInt(n-1-delay))/BigInt(n);
      x.shipped[i]+=take;x.blocked[i]+=raw-take;
      calls+=raw*BigInt(3+3*width(l));
      clocks+=raw*BigInt(35+40*width(l)+2*summary(l,l.capacity));
    }
    x.turn=(x.turn+Number(k%BigInt(n)))%n;
  }
  return finish(spec,input,state,null,calls,clocks);
}
function overlaps(c,l,start,stop){
  const total=count(l,start,stop),step=period(c),first=rank(l,start)+1n;
  assert(step<=1000n);
  let both=0n;
  for(let j=0n;j<step;j++){
    if((select(l,first+j)+phase(c))%step===0n)
      both+=total/step+BigInt(j<total%step);
  }
  return both;
}
function stationary(spec,input,duration){
  const state=clone(input);
  state.t+=duration;
  let calls=0n,clocks=0n;
  for(const [id,c] of spec.entries()){
    const x=state.cells[id],k=count(c,input.t,state.t),n=c.lanes.length;
    if(x.packing){
      assert(!x.q.some(Boolean)&&!x.enabled.some(Boolean));x.idle+=k;
    }
    calls+=k*BigInt(1+n);clocks+=k*BigInt(5+29*n);
    for(const [i,l] of c.lanes.entries()){
      const raw=count(l,input.t,state.t),before=x.q[i],d=width(l);
      const moved=x.enabled[i]?Math.min(l.capacity-before,Number(raw>65535n?65536n:raw)):0;
      const both=overlaps(c,l,input.t,state.t);
      calls+=k*BigInt(d)+raw*BigInt(3+3*d)-both*BigInt(d);
      clocks+=raw*BigInt(35+40*d);
      let prev=input.t;
      for(let j=0;j<moved;j++){
        const next=select(l,rank(l,input.t)+BigInt(j+1));
        const extra=BigInt((next+phase(c))%period(c)!==0n);
        clocks+=(count(c,prev,next)+extra)*BigInt(summary(l,before+j))+BigInt(summary(l,before+j+1));
        prev=next;
      }
      const tail=count(l,prev,state.t);
      x.q[i]+=moved;
      if(x.enabled[i])x.blocked[i]+=raw-BigInt(moved);
      clocks+=(count(c,prev,state.t)+2n*tail-overlaps(c,l,prev,state.t))*BigInt(summary(l,x.q[i]));
    }
  }
  return finish(spec,input,state,null,calls,clocks);
}
function projection(spec,input,duration){
  const state=clone(input);
  state.t+=duration;
  let calls=0n,clocks=0n;
  for(const [id,c] of spec.entries()){
    const x=state.cells[id],n=c.lanes.length;
    const active=x.q.map((_,j)=>(j+x.turn)%n).filter(i=>x.enabled[i]);
    assert(x.packing&&active.length>0);
    const rotation=active.length*c.period,k=count(c,input.t,state.t);
    const first=select(c,rank(c,input.t)+1n);
    calls+=k;clocks+=5n*k;
    for(const [i,l] of c.lanes.entries()){
      const j=active.indexOf(i),enabled=j>=0,w=width(l);
      assert(!enabled||l.period<=rotation);
      assert(enabled||x.q[i]===0);
      const anchor=first+BigInt(Math.max(j,0)*c.period)-1n;
      let span=rotation;
      while(span%l.period)span+=rotation;
      assert(span<100000);
      function slice(origin,steps,multiplier){
        if(!multiplier||!steps)return x.q[i];
        const f=Number((origin+phase(l))%period(l)),d=Number((origin+phase(c))%period(c));
        const offset=Number((origin-anchor)%BigInt(rotation));
        let q=x.q[i],sent=0,lost=0,ops=0,cost=0;
        for(let tick=1;tick<=steps;tick++){
          const serve=(tick+d)%c.period===0,arrive=(tick+f)%l.period===0;
          if(!serve&&!arrive)continue;
          const take=enabled&&(tick+offset-1)%rotation===0;
          assert(!take||serve&&q===l.capacity);
          if(serve){ops++;cost+=29+Number(take)}
          ops+=w;cost+=summary(l,q);
          if(take||arrive){ops+=w;cost+=40*w}
          if(take){q--;sent++}
          if(arrive){
            if(enabled){if(q<l.capacity)q++;else lost++}
            ops+=3+w;
            cost+=35+summary(l,q);
          }
        }
        calls+=BigInt(ops)*multiplier;
        clocks+=BigInt(cost)*multiplier;
        x.shipped[i]+=BigInt(sent)*multiplier;x.blocked[i]+=BigInt(lost)*multiplier;
        return q;
      }
      if(state.t<anchor)x.q[i]=slice(input.t,Number(duration),1n);
      else{
        x.q[i]=slice(input.t,Number(anchor-input.t),1n);
        assert.equal(x.q[i],enabled?l.capacity:0);
        const elapsed=state.t-anchor,cycle=BigInt(span);
        assert.equal(slice(anchor,span,elapsed/cycle),x.q[i]);
        x.q[i]=slice(anchor,Number(elapsed%cycle),1n);
      }
    }
    if(k)x.turn=(active[Number((k-1n)%BigInt(active.length))]+1)%n;
  }
  return finish(spec,input,state,null,calls,clocks);
}
function orbit(spec,input,t){
  const [c]=spec;
  const span=[c,...c.lanes].reduce((p,l)=>p*period(l),1n);
  const front=ordered(spec,input,2n*span);
  const loop=ordered(spec,front.state,span);
  const copies=(t-2n*span)/span;
  assert(copies>0n);
  const z=clone(front.state),a=z.cells[0],b=loop.state.cells[0];
  assert.deepEqual(a.q,b.q);
  assert.equal(a.turn,b.turn);
  for(const k of ["shipped","blocked"])a[k]=a[k].map((v,i)=>v+copies*(b[k][i]-v));
  a.bus=(a.bus+Number(copies%16n)*(b.bus-a.bus))&15;
  a.idle+=copies*(b.idle-a.idle);
  z.t+=copies*span;
  const end=ordered(spec,z,(t-2n*span)%span);
  for(const k of ["clocks","calls"])end.work[k]+=front.work[k]+copies*loop.work[k];
  return end;
}
function compare(x,oracle){
  assert.deepEqual(x.state,oracle.state);
  assert.deepEqual(x.hit,oracle.hit);
  assert.equal(x.work.calls,oracle.work.calls);
  assert.equal(x.work.clocks,oracle.work.clocks);
}
function campaign(seed="development",n=32,solver=require("../web/cadence.js")){
  seed=String(seed);
  assert(seed.length>0&&Number.isInteger(n)&&n>0&&n<=10000);
  const hash=createHash("sha256"),serialize=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
  const stats={seed,draws:n,queries:0,direct:0,directInstructions:0,host:0,scalar:0,
    hits:0,ties:0,predecessors:0,splits:0,edits:0,wide:0,exhaustive:0,invalid:0,mutants:0};
  function plans(spec){
    const saved=structuredClone(spec);
    const cad=solver.create(spec),host=Chronicle.create(spec),rom=Foundry.create(spec);
    assert.deepEqual(spec,saved);
    const config=host.config;
    assert.deepEqual(cad.initial(),rom.initial());
    hash.update(serialize(config));
    function test(s,t,w=null,analytic=null){
      const prior=structuredClone({s,w});
      const expected=analytic?analytic(config,s,t):ordered(config,s,t,w);
      const result=cad.advance(s,t,w);
      compare(result,expected);
      stats.queries++;
      if(result.hit){
        stats.hits++;
        if(result.hit.lanes.length>1)stats.ties++;
        const first=result.hit.t-s.t-1n;
        const prefix=cad.advance(s,first,w);
        assert.equal(prefix.hit,null);
        const stop=cad.advance(prefix.state,1n,w);
        assert.deepEqual(stop.hit,result.hit);assert.deepEqual(stop.state,result.state);
        for(const k of ["calls","clocks"])assert.equal(prefix.work[k]+stop.work[k],expected.work[k]);
        stats.predecessors++;
      }
      if(analytic!==projection||t<100000n){
        const auto=host.advance(s,t,w);
        assert.deepEqual(auto.state,expected.state);assert.deepEqual(auto.hit,expected.hit);
        stats.host++;
      }
      if(!analytic||t<100000n){
        const direct=rom.direct(s,t,w);
        compare(direct,expected);
        assert.equal(BigInt(direct.work.steps),expected.work.clocks);
        stats.direct++;stats.directInstructions+=direct.work.steps;
        assert(Number.isSafeInteger(stats.directInstructions));
        if(t<=4096n){
          const plain=host.scalar(s,t,w);
          assert.deepEqual(plain.state,expected.state);assert.deepEqual(plain.hit,expected.hit);
          stats.scalar++;
        }
        if(analytic)compare(ordered(config,s,t,w),expected);
      }else{
        if(analytic===synchronous||analytic===orbit)compare(rom.advance(s,t,w),expected);
        stats.wide++;
      }
      assert.deepEqual({s,w},prior);
      hash.update(serialize([s,t,w,expected]));
      return result;
    }
    function split(s,t,mid,expected){
      const a=cad.advance(s,mid),b=cad.advance(a.state,t-mid);
      assert.deepEqual(b.state,expected.state);
      for(const k of ["calls","clocks"])assert.equal(a.work[k]+b.work[k],expected.work[k]);
      stats.splits++;
    }
    function edit(s,e){
      const before=structuredClone(s),result=cad.edit(s,e);
      assert.deepEqual(before,s);assert.deepEqual(result,rom.edit(before,e));
      stats.edits++;
      return result;
    }
    return {test,split,edit,cad};
  }
  fixtures({plans,stats,stationary,synchronous,projection,orbit,compare,solver});
  for(let i=0;i<n;i++){
    const {spec,start,t,mid,watch,changes}=draw(seed,i);
    const {test,split,edit}=plans(spec);
    split(start,t,mid,test(start,t));
    test(start,t,watch);
    let s=start;
    for(const change of changes){
      s=edit(s,change);
      s=test(s,t-mid,watch).state;
    }
  }
  return {...stats,sha256:hash.digest("hex")};
}
module.exports={campaign,ordered,synchronous,stationary,projection,compare};
if(require.main===module)console.log(JSON.stringify(campaign(process.argv[2],process.argv[3]===undefined?undefined:Number(process.argv[3]))));
