"use strict";
const assert=require("node:assert/strict");
const {compile}=require("../web/invariant.js");
const {sparse}=require("../web/sparse.js");
const stats={graphs:0,native:0,split:0,watched:0,ordered:0,limit:0,declined:0,invalid:0};
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const machine=(delay,emit,matrix)=>({kind:"machine",width:matrix.length,rows:[{next:0,delay,emit,matrix}]});
const edge=(from,to,op,digit,value,every=1,phase=0)=>({from,to,event:"pulse",action:{op,digit,value},every,phase});
const watch=node=>({node,event:"pulse"});
const view=({state,hit})=>({state,hit});
const limit=1000000000n,base=(1n<<4021n)+55991n;
let seed=137;
function pick(n){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return Math.floor(seed*n/2**32);
}

function entering(p){
  const s=p.initial();
  s.t=base;
  s.calls=base*3n;
  s.clocks=base*7n;
  s.counts=s.counts.map(()=>base+BigInt(pick(10000)));
  for(const [i,x] of s.parts.entries()){
    x.age=pick(p.program.nodes[i].rows[0].delay);
    x.pulses=base+BigInt(pick(55555));
    x.rounds=x.pulses+base;
    x.x=x.x.map(()=>pick(16));
  }
  return s;
}

function evaluator(spec){
  const p=compile(spec),run=sparse(p);
  stats.graphs++;
  function advance(s,t,w){
    const y=run(s,t,w);
    const deliveries=y.state.counts.reduce((n,v,j)=>n+Number(v-s.counts[j]),0);
    assert.deepEqual(y.work,{route:"sparse",deliveries,cuts:0,skipped:0n,calls:0n,clocks:0n});
    return view(y);
  }
  function check(s,t,w,cut=t/2n){
    const old=structuredClone(s),expected=view(p.native(s,t,w)),actual=advance(s,t,w);
    assert.deepEqual(actual,expected);
    assert.deepEqual(s,old);
    stats.native++;
    if(w)stats.watched++;
    const first=advance(s,cut,w);
    const joined=first.hit?first:advance(first.state,t-cut,w);
    assert.deepEqual(joined,expected);
    assert.deepEqual(s,old);
    stats.split++;
    return actual;
  }
  return {p,run,advance,check};
}

for(let id=0;id<64;id++){
  const distant=id%3===0;
  const nodes=list(3+pick(4),i=>{
    const width=i===0?(id%11===0?16:1+pick(6)):pick(5);
    const delay=distant?50000000+pick(950000001):1+pick(59);
    const emit=i===0||i>1&&pick(3)>0;
    return machine(delay,emit,list(width,()=>list(width+1,()=>pick(16))));
  });
  const wires=list(4+pick(9),j=>{
    const from=j<2?j:pick(nodes.length);
    let to=pick(nodes.length);
    if(!nodes[to].width||j<3)to=0;
    const every=[1,2,5,11,37,999999937,1000000000][pick(7)];
    return edge(from,to,["set","add","xor"][(id+j)%3],j<3?0:pick(nodes[to].width),pick(16),every,pick(every));
  });
  const {p,check}=evaluator({nodes,wires});
  for(let shift=0;shift<2;shift++){
    const s=entering(p);
    if(!shift)for(const [i,x] of s.parts.entries()){
      x.age=nodes[i].rows[0].delay-1;
      x.pulses=base;
    }
    const hit=BigInt(nodes[0].rows[0].delay-s.parts[0].age);
    const max=distant?limit:3019n;
    for(const t of [0n,1n,hit-1n,hit,max])check(s,t);
    check(s,hit-1n,watch(0));
    check(s,hit,watch(0),hit-1n);
    check(s,max,watch(0),hit);
    check(s,max,watch(1));
    check(s,max,watch(nodes.length-1),max/3n);
  }
}

const commands=[edge(1,0,"set",0,4),edge(0,0,"xor",0,7),edge(2,0,"add",0,9)];
for(const order of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]){
  const nodes=[machine(5,true,[[3,2]]),machine(7,true,[]),machine(11,true,[])];
  const {p,check}=evaluator({nodes,wires:order.map(i=>commands[i])});
  const s=entering(p);
  s.parts[0].x=[5];
  for(const [i,x] of s.parts.entries())x.age=nodes[i].rows[0].delay-3;
  const actual=check(s,8n,watch(2),2n);
  const expected=order.reduce((v,k)=>[4,v^7,(v+9)&15][k],1);
  assert.deepEqual(actual.state.parts[0].x,[expected]);
  assert.deepEqual(actual.state.counts,s.counts.map(n=>n+1n));
  assert.equal(actual.hit.t,s.t+3n);
  check(s,777n,undefined,388n);
  stats.ordered++;
}

function phase(d,n){
  return Number((BigInt(d)-(base+n)%BigInt(d))%BigInt(d));
}

{
  const d=999999937;
  const nodes=[machine(d,true,[[3,5]]),machine(999999929,false,[[7,0]])];
  const wires=[edge(0,1,"xor",0,13,d,phase(d,1n)),edge(0,1,"set",0,3,d,phase(d,2n)),
    edge(1,0,"set",0,15,d,phase(d,1n))];
  const {p,check}=evaluator({nodes,wires}),s=entering(p);
  for(const [i,x] of s.parts.entries()){
    x.pulses=base;
    x.age=nodes[i].rows[0].delay-1;
  }
  assert(BigInt(d)**2n>2n**53n);
  for(const t of [1n,BigInt(d),BigInt(d+1),limit]){
    const result=check(s,t,watch(1),1n);
    assert.deepEqual(result.state.counts,[s.counts[0]+1n,s.counts[1]+BigInt(t>BigInt(d)),s.counts[2]]);
    stats.limit++;
  }
  check(s,limit,watch(0));
}

{
  const d=Number(limit),nodes=[machine(1,true,[[1,1]]),machine(d,true,[])];
  const wires=[edge(0,0,"add",0,5,d,phase(d,limit)),edge(1,0,"xor",0,3,d,phase(d,1n))];
  const {p,advance,run}=evaluator({nodes,wires}),s=entering(p);
  s.parts[0].x=[3];
  for(const x of s.parts){x.age=0;x.pulses=base}
  const expected=structuredClone(s);
  expected.t+=limit;
  expected.parts[0].x=[11];
  expected.parts[0].rounds+=limit;
  expected.parts[0].pulses+=limit;
  expected.parts[1].rounds++;
  expected.parts[1].pulses++;
  expected.counts=expected.counts.map(x=>x+1n);
  const target={state:expected,hit:{node:1,event:"pulse",lanes:[],t:expected.t}};
  assert.deepEqual(advance(s,limit,watch(1)),target);
  const before=advance(s,limit-1n,watch(1));
  assert.equal(before.hit,null);
  assert.deepEqual(advance(before.state,1n,watch(1)),target);
  stats.limit++;
  stats.split++;
  assert.equal(run(s,limit+1n),undefined);
  stats.declined++;
  for(const bad of [
    ()=>run({...s,t:(1n<<4096n)-2n},2n,watch(0)),
    ()=>run(s,1n,{node:1,event:"blocked"}),
    ()=>run({...s,counts:[]},0n),
    ()=>run(s,-1n),()=>run(s,1)
  ]){
    assert.throws(bad);
    stats.invalid++;
  }
}

const empty=machine(7,false,[]);
const cell={kind:"cell",config:{period:2,lanes:[{period:3,capacity:1}]}};
for(const spec of [
  {nodes:[{...empty,rows:[...empty.rows,...empty.rows]}],wires:[]},
  {nodes:[empty],wires:[{from:0,to:0,event:"pulse",action:{op:"goto",value:0}}]},
  {nodes:[cell],wires:[]}
]){
  const p=compile(spec),run=sparse(p);
  assert.equal(run,undefined);
  stats.declined++;
}
console.log(JSON.stringify(stats));
