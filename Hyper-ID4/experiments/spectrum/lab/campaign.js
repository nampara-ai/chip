"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {hidden,literal,projector,clock}=require("../../axis/lab/campaign.js");
const S=require("../web/spectrum.js"),A=require("../../axis/web/axis.js");
const json=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?v+"n":v);
const hash=x=>createHash("sha256").update(json(x)).digest("hex");
const seed=process.argv[2];
assert.match(seed,/^[0-9a-f]{32}$/);
function exercise(index,r){
  const c=hidden(seed,index),{start,spec,wide,kind}=c;
  const positive=kind!=="connected",project=positive?projector(c):null;
  r.kind=kind;r.width=c.place.length;r.input=hash(c);
  const watch={node:0,event:"pulse"},{arrival}=clock(c),tie=arrival(c.tie);
  const p=S.compile(spec),u=p.probe(start),g=p.feedback(start),base=A.compile(spec).feedback(start);
  const old=base.info(),a=g.info();
  Object.assign(r,{parent:old.accepted,previous:old.local[0]?.widths??null,accepted:a.accepted,reason:a.reason,
    method:a.local[0]?.method??null,widths:a.local[0]?.widths??null,tape:a.tape,work:a.work});
  assert(u.cost().accepted);
  const views=u.info();
  views.groups.length=0;
  assert.equal(u.info().groups.length,1);
  const inputs=structuredClone(start),ledger=createHash("sha256");
  function check(expected,out){
    assert.deepEqual({state:out.state,hit:out.hit},expected);
    r.comparisons++;
  }
  const interval=(s,t,w)=>{
    const x=p.window(s,t,w);
    assert(x.accepted,x.reason);
    return x;
  };
  function small(s,t,w){
    const y=literal(spec,s,t,w);
    if(positive&&!w)check(y,project(s,t));
    for(const fn of [p.native,p.advance,g.advance,interval])check(y,fn(s,t,w));
    ledger.update(json([s,t,w,y]));
    return y;
  }
  for(const t of [0n,1n,tie-1n,tie,tie+1n,4999n])small(start,t);
  for(const k of [-1n,0n,1n])small(start,arrival(1)+k,watch);
  const edit=small(start,tie).state;
  edit.parts[0].x[0]^=1;
  small(edit,419n);
  const shift=structuredClone(start);
  shift.parts[0].pulses++;
  assert(!u.matches(shift));
  assert.throws(()=>u.feedback(shift),/probe guard/);
  small(shift,257n);
  if(positive){
    assert(a.accepted,a.reason);
    assert(old.accepted);
    const h=u.feedback(start),proof=h.proof();
    assert(h.cost().accepted);
    const imported=p.verifyFeedback(start,proof);
    r.proof=hash(proof);
    const b=proof.receivers[0].basis;
    if(b){
      b[0].O[0][0]^=1;
      assert.throws(()=>p.verifyFeedback(start,proof),/receiver proof/);
      assert.equal(r.proof,hash(h.proof()));
      r.mutants++;
    }
    for(const t of [wide-1n,wide,wide+1n,(1n<<4096n)-start.t-1n]){
      const y=project(start,t);
      for(const f of [g,h,base,imported])check(y,f.advance(start,t));
      const z=p.advance(start,t);
      check(y,z);
      ledger.update(json([t,y]));
      r.giant++;
    }
    const changed=structuredClone(start);
    changed.parts[0].x=changed.parts[0].x.map((v,j)=>(v+3*j+1)%16);
    assert(u.matches(changed));
    check(project(changed,wide),u.feedback(changed).advance(changed,wide));
    const before=small(start,tie-1n).state;
    check(project(start,wide),p.feedback(before).advance(before,wide-tie+1n));
    check(project(edit,wide),p.feedback(edit).advance(edit,wide));
    r.giant+=3;
    check(literal(spec,start,arrival(1),watch),g.advance(start,wide,watch));
    assert.throws(()=>g.advance(start,(1n<<4096n)-start.t),/time overflow/);
  }else{
    const d=1000000n,answer=p.native(start,d),y={state:answer.state,hit:null};
    assert.equal(answer.work.skipped,0n);
    const e=interval(start,d);
    check(y,e);
    const split=interval(start,321987n);
    check(y,interval(split.state,d-321987n));
    if(a.accepted)check(y,g.advance(start,d));
    r.bounded=e.work;
    const no=p.window(start,d,null,{tape:1});
    assert(!no.accepted&&!no.state);
    ledger.update(json(y));
  }
  assert.deepEqual(start,inputs);
  assert.equal(hash(c),r.input);
  r.digest=ledger.digest("hex");
}
const rows=Array.from({length:48},(_,index)=>{
  const r={index,comparisons:0,giant:0,mutants:0};
  try{exercise(index,r)}catch(e){r.failure=e.stack.slice(0,520)}
  return r;
});
const total=k=>rows.reduce((n,r)=>n+Number(r[k]??0),0);
const failed=rows.filter(r=>r.failure).length;
const counts={};
for(const r of rows)counts[r.method??"other"]=(counts[r.method??"other"]??0)+1;
console.log(json({seed,failed,admissions:total("accepted"),parent:total("parent"),comparisons:total("comparisons"),
  giant:total("giant"),mutants:total("mutants"),methods:counts,smaller:rows.filter(r=>r.widths?.every(w=>w<r.width)).length,
  previous:rows.filter(r=>r.previous?.every(w=>w<r.width)).length,rows}));
if(failed)process.exitCode=1;
