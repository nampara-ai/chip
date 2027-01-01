"use strict";
const assert=require("node:assert/strict");
const Cadence=require("../../cadence/web/cadence.js");
const {discover,check,coordinate}=require("../web/horizon.js");
const events=[null,"full","blocked","shipped"];
const stats={direct:0,boundaries:0,splits:0,edits:0,mutants:0};
function factory(d,rows,b=d){
  return Cadence.create([{period:d,phase:d-b,lanes:rows.map(([period,next,capacity=1])=>
    ({period,phase:period-next,capacity}))}]);
}
function prove(plan,s,dt){
  const args=[plan.config[0],s.cells[0],s.t,dt],p=discover(...args);
  assert.deepEqual(check(...args,structuredClone(p)),p);
  return p;
}
function mutate(plan,s,dt,edits){
  const p=prove(plan,s,dt);
  for(const edit of edits){
    assert.throws(()=>check(plan.config[0],s.cells[0],s.t,dt,{...p,...edit}));
    stats.mutants++;
  }
}
function run(plan,s,dt,event=null,direct=true){
  const before=structuredClone(s),watch=event?{event,cell:0}:null;
  const r=coordinate(plan.config[0],s.cells[0],s.t,dt,event);
  const oracle=(direct?plan.direct:plan.advance)(s,dt,watch);
  assert.deepEqual(s,before);
  assert.deepEqual(r.cell,oracle.state.cells[0]);
  assert.equal(s.t+r.elapsed,oracle.state.t);
  assert.deepEqual(r.hit,oracle.hit&&{event,lanes:oracle.hit.lanes});
  for(const k of ["calls","clocks"])assert.equal(r[k],oracle.work[k]);
  if(direct){
    assert.equal(r.clocks,BigInt(oracle.work.steps));
    stats.direct++;
  }
  return r;
}
function split(plan,s,dt,mid,event=null){
  const all=run(plan,s,dt,event),a=run(plan,s,mid,event);
  if(a.hit){
    for(const k of ["cell","hit","calls","clocks","elapsed"])assert.deepEqual(all[k],a[k]);
  }else{
    const b=run(plan,{t:s.t+mid,cells:[a.cell]},dt-mid,event);
    for(const k of ["cell","hit"])assert.deepEqual(all[k],b[k]);
    for(const k of ["calls","clocks","elapsed"])assert.equal(a[k]+b[k],all[k]);
  }
  stats.splits++;
}
function fixed(){
  for(const [x,y,at] of [[9,11,120n],[8,9,10n],[10,11,20n],[9,9,10n]]){
    const plan=factory(10,[[101,x],[103,y]]),s=plan.initial();
    s.cells[0].turn=1;
    const proof=prove(plan,s,300n);
    assert.equal(proof.edge,"conflict");assert.equal(proof.at,at);
    assert.equal(proof.span,at-1n);
    assert.equal(prove(plan,s,at-1n).edge,"end");
    mutate(plan,s,300n,[{span:at},{at:at-1n},{x:proof.x+1n},{other:proof.lane},
      {edge:"candidate"},{kind:"solo"},{extra:true},{edge:"end",span:300n}]);
    for(const event of events)for(const dt of [0n,at-1n,at,at+1n,300n])run(plan,s,dt,event);
    for(const event of events)split(plan,s,300n,at-1n,event);
    assert(run(plan,s,300n).work.prefixes>=2);
    const branch=run(plan,s,at-1n),input={t:at-1n,cells:[branch.cell]};
    for(const edit of [{cell:0,enabled:false},{cell:0,lane:0,enabled:false}]){
      const changed=plan.edit(input,edit);
      for(const event of events)run(plan,changed,110n,event);
      stats.edits++;
    }
  }
  const candidate=factory(101,[[1009,100],[1013,102]]),u=candidate.initial();
  const edge=prove(candidate,u,500n);
  assert.equal(edge.edge,"candidate");assert.equal(edge.at,202n);
  assert.equal(prove(candidate,u,201n).edge,"end");
  mutate(candidate,u,500n,[{edge:"conflict"},{y:100n}]);
  assert.equal(run(candidate,u,500n).work.candidates,1);
  const rotating=factory(3,[[13,4,16],[4,1,2],[2,1,255]]),s=rotating.initial();
  s.cells[0].q=[4,1,0];
  const p=prove(rotating,s,300n);
  assert.equal(p.kind,"rotation");assert.equal(p.edge,"shortage");
  mutate(rotating,s,300n,[{lane:1},{span:p.at},{at:p.at+9n,span:p.span+9n}]);
  assert.throws(()=>check(rotating.config[0],s.cells[0],s.t,300n,{kind:p.kind,span:300n,edge:"end"}));
  for(const event of events)split(rotating,s,300n,p.span,event);
  const zero=factory(1,[[1,1],[2,2]]);
  assert.equal(prove(zero,zero.initial(),5n).span,0n);
  for(const event of events)run(zero,zero.initial(),20n,event);
  const overflow=zero.initial();overflow.cells[0].idle=(1n<<4096n)-1n;
  assert.throws(()=>coordinate(zero.config[0],overflow.cells[0],0n,1n),RangeError);
  assert.equal(overflow.cells[0].idle,(1n<<4096n)-1n);
}
function wide(){
  const periodic=factory(10,[[105,7],[105,16,65535]]),dt=(1n<<4000n)+321n;
  const r=run(periodic,periodic.initial(),dt,null,false);
  assert.equal(r.work.sparse,1);assert.equal(r.work.blocks,0);
  const far=factory(10,[[100000003,7],[100000007,16]]);
  const p=prove(far,far.initial(),dt);
  assert.equal(p.at,2499999975000010n);
  const end=coordinate(far.config[0],far.initial().cells[0],0n,p.span);
  assert.equal(end.work.blocks,0);assert.deepEqual(end.cell.q,[1,1]);
  const tail=run(far,{t:p.span,cells:[end.cell]},35n);
  const all=coordinate(far.config[0],far.initial().cells[0],0n,p.span+35n);
  assert.deepEqual(all.cell,tail.cell);
  for(const k of ["calls","clocks"])assert.equal(end[k]+tail[k],all[k]);
}
function boundary(plan,s,dt){
  const c=plan.config[0],state=s.cells[0],q=state.q.slice();
  const proof=prove(plan,s,dt);
  const order=q.map((_,i)=>(i+state.turn)%q.length).filter(i=>state.enabled[i]);
  assert(["sparse","rotation"].includes(proof.kind));
  let turn=0,edge="end",span=dt;
  for(let t=1n;t<=dt;t++){
    const due=l=>(s.t+t+BigInt(l.phase))%BigInt(l.period)===0n;
    if(due(c)){
      if(proof.kind==="sparse"){
        const active=q.flatMap((v,i)=>v?[i]:[]);
        if(active.length>1){edge="conflict";span=t-1n;break}
        if(active.length)q[active[0]]--;
      }else{
        const i=order[(turn++)%order.length];
        if(!q[i]){edge="shortage";span=t-1n;break}
        q[i]--;
      }
    }
    for(const [i,l] of c.lanes.entries())
      if(state.enabled[i]&&due(l)&&q[i]<l.capacity)q[i]++;
  }
  assert.equal(proof.edge,edge);assert.equal(proof.span,span);stats.boundaries++;
}
function generated(){
  let seed=8421;
  const draw=n=>(seed=seed*48271%2147483647)%n;
  for(let j=0;j<600;j++){
    const d=1+draw(17),n=2+draw(5);
    const plan=factory(d,Array.from({length:n},()=>{
      const p=1+draw(71)+(j%2?d:0);
      return [p,1+draw(p),[1,2,16,255,256,65535][draw(6)]];
    }),1+draw(d));
    const s=plan.initial(),x=s.cells[0];
    s.t=(1n<<BigInt(72+draw(300)))+BigInt(draw(1234));
    x.turn=draw(n);x.bus=draw(16);
    if(j%2===0)x.q=plan.config[0].lanes.map(l=>draw(2)?draw(5)%(l.capacity+1):l.capacity);
    if(n>2&&j%3===1){const i=draw(n);x.enabled[i]=false;x.q[i]=0}
    const dt=BigInt(1+draw(251));
    boundary(plan,s,dt);
    if(j<128)run(plan,s,dt,events[j%4]);
  }
}
fixed();wide();generated();
console.log(JSON.stringify(stats));
