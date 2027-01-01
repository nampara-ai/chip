const {returnLaw}=require("../web/return.js");
const stored=require("../evidence/race.json");
assert.equal(stored.seed,seed);
const rows=[];
for(const g of cases()){
  const r=stored.rows.find(x=>x.facts.id===g.id);
  if(!r.facts.long)continue;
  const p=S.compile(g.spec),s=p.initial(),law=p.hierarchy(s);
  const t=BigInt(r.facts.long.dt),target=p.product(s).advance(s,t);
  assert.equal(hash(encode(target.state)),r.facts.long.state);
  assert(law.info().accepted&&law.info().kind==="core");
  const proof=law.proof(),c=proof.cores[0].claim;
  p.verify(s,proof);
  const orbit=p.orbit(s,t),{lead,period,cuts}=orbit.work;
  assert.deepEqual(orbit.state,target.state);
  assert.equal(cuts,r.facts.long.orbitCuts);
  assert(period>0n&&period%c.span===0n);
  assert(g.spec.nodes.every(v=>v.kind==="machine"));
  const width=g.spec.nodes.reduce((n,v)=>n+v.width,0);
  const bound=c.lead+4n*BigInt(width)*c.span;
  const anchor=lead<bound?lead:bound;
  const widest=Math.max(...g.spec.nodes.map(v=>v.width));
  assert(c.effects.every((e,i)=>e.type==="AffinePower"&&e.matrix.length===g.spec.nodes[i].width));
  const blockBound=c.lead+4n*BigInt(widest)*c.span;
  const blockAnchor=lead<blockBound?lead:blockBound;
  const probe=b=>returnLaw(p,p.program,s,b,period);
  const old=probe(lead),short=probe(anchor);
  const block=probe(blockAnchor);
  assert(short&&old&&block);
  let l=-1n,h=anchor,checks=0;
  while(l+1n<h){
    const k=(l+h)/2n;
    if(probe(k))h=k;
    else l=k;
    checks++;
  }
  const first=probe(h);
  assert(first&&(h===0n||!probe(h-1n)));
  assert.equal(g.spec.nodes.length,2);
  const [a,b]=g.spec.nodes.map(n=>BigInt(n.rows[0].delay));
  assert(a!==b);
  for(const [i,n] of g.spec.nodes.entries()){
    assert(n.rows[0].emit&&n.rows[0].next===1);
    assert(BigInt(n.rows[1].delay)>(i?a:b));
    const commands=g.spec.wires.filter(w=>w.from===i&&w.action.op==="goto");
    assert.equal(commands.length,1);
    const [w]=commands;
    assert(w.to===1-i&&w.action.value===0&&w.event==="pulse"&&(w.every??1)===1);
  }
  function boundaries(origin){
    const x=origin+(t-origin)%period;
    return Number(2n*(x/(a+b))+BigInt(x%(a+b)>=(a<b?a:b)));
  }
  function check(time,reference,rule){
    const z=rule.advance(s,time);
    assert.deepEqual(z.state,reference.state);
    assert.equal(z.hit,null);
    return z.work.cuts;
  }
  const work=[old,short,first].map(rule=>check(t,target,rule));
  assert(work[2]<=work[1]&&work[1]<=work[0]);
  const blockWork=check(t,target,block);
  assert.deepEqual([...work,blockWork],[lead,anchor,h,blockAnchor].map(boundaries));
  assert(h<=blockAnchor&&blockAnchor<=anchor);
  assert(work[2]<=blockWork&&blockWork<=work[1]);
  for(const u of [blockAnchor+period,blockAnchor+2n*period-1n,blockAnchor+2n*period]){
    check(u,p.native(s,u),block);
  }
  for(const u of [anchor+period,anchor+2n*period-1n,anchor+2n*period]){
    const answer=p.native(s,u);
    check(u,answer,short);
    check(u,answer,first);
  }
  rows.push({id:g.id,t,width,control:c.lead,span:c.span,lead,period,bound,anchor,earliest:h,checks,work,widest,blockBound,blockAnchor,blockWork});
}
assert.equal(rows.length,stored.rows.filter(r=>r.facts.long).length);
let digits=0;
for(let a=0;a<16;a++)for(let b=0;b<16;b++){
  const f=x=>(a*x+b)%16;
  let states=Array.from({length:16},(_,x)=>x);
  for(let k=0;k<4;k++)states=states.map(f);
  assert.deepEqual(new Set(states),new Set(states.map(f)));
  digits+=states.length;
}
const tight=[];
for(let w=1;w<=16;w++){
  const matrix=Array.from({length:w},(_,i)=>{
    const row=Array(w+1).fill(0);
    row[(i+1)%w]=i+1===w?2:1;
    return row;
  });
  const p=S.compile({nodes:[{kind:"machine",width:w,rows:[{delay:1,next:0,emit:false,matrix}]}],wires:[]});
  const s=p.initial(),end=4n*BigInt(w),law=p.hierarchy(s);
  s.parts[0].x[w-1]=1;
  assert(law.info().accepted);
  const at=t=>p.direct(s,t).state;
  const predecessor=at(end-1n),zero=at(end);
  assert.deepEqual(predecessor.parts[0].x,[8,...Array(w-1).fill(0)]);
  assert.deepEqual(zero.parts[0].x,Array(w).fill(0));
  assert.equal(returnLaw(p,p.program,s,end-1n,1n),null);
  const returnAt=returnLaw(p,p.program,s,end,1n);
  assert(returnAt);
  assert.deepEqual(law.advance(s,end-1n).state,predecessor);
  assert.deepEqual(law.advance(s,end).state,zero);
  assert.deepEqual(returnAt.advance(s,end+101n).state,at(end+101n));
  tight.push(end);
}
console.log(encode({seed,rows,digits,tight}));
