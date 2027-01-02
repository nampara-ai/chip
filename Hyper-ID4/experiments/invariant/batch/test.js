"use strict";
const assert=require("node:assert/strict");
const {compile,collapse}=require("./compose.js");
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const stats={words:0,representable:0,impossible:0,graphs:0,groups:0,native:0,explicit:0,automatic:0,wide:0,mutations:0,invalid:0};
const digits=list(16,i=>i);
function apply(x,{op,value}){
  if(op==="set")return value;
  if(op==="add")return (x+value)%16;
  if(op==="xor")return x^value;
  throw Error("invalid primitive");
}
const actions=["add","set","xor"].flatMap(op=>digits.map(value=>Object.freeze({op,value})));
const images=actions.map(action=>digits.map(x=>apply(x,action))),lookup=new Map();
for(const [i,t] of images.entries()){
  const key=t.join(",");
  if(!lookup.has(key))lookup.set(key,[]);
  lookup.get(key).push(actions[i]);
}
assert.equal(lookup.size,46);
for(const [i,a] of actions.entries())for(const [j,b] of actions.entries())for(const [k,c] of actions.entries()){
  const out=collapse([a,b,c]),key=images[i].map(x=>images[k][images[j][x]]).join(",");
  const choices=lookup.get(key);
  if(choices){
    assert(choices.some(t=>t.op===out?.op&&t.value===out.value));
    stats.representable++;
  }else{
    assert.equal(out,null);
    stats.impossible++;
  }
  stats.words++;
}
assert.equal(stats.words,48**3);
assert(stats.representable&&stats.impossible);
for(const a of [{op:"goto",value:1},{op:"add",value:-1},{op:"xor",value:16},{op:"set",value:1.5}]){
  assert.throws(()=>collapse([a]));
  stats.invalid++;
}

const node=(delay,matrix=[],emit=true)=>({kind:"machine",width:matrix.length,rows:[{next:0,delay,emit,matrix}]});
const wire=(from,op,value,digit=0,every=3,phase=1,to=0)=>({from,to,every,phase,event:"pulse",action:{op,digit,value}});
const watch=node=>({node,event:"pulse"});
const view=({state,hit})=>({state,hit});
const word=(wires,ids)=>digits.map(x=>ids.reduce((v,j)=>apply(v,wires[j].action),x));
const high=1n<<531n;
function initial(p){
  const s=p.initial();
  s.t=(1n<<111n)+3n;
  s.calls=73n;
  s.clocks=79n;
  s.counts=s.counts.map((_,j)=>high*BigInt(11+j)+7n);
  s.parts.forEach((v,i)=>{
    v.age=p.program.nodes[i].rows[0].delay-1;
    v.pulses=12n*high+1n;
    v.rounds=high*10000000000n;
    v.x=v.x.map((_,j)=>(i+5*j+2)%16);
  });
  return s;
}
function literal({nodes,wires},s,t,w){
  const state=structuredClone(s);
  while(t-->0n){
    state.t++;
    const emit=state.parts.map((v,i)=>{
      const r=nodes[i].rows[v.q];
      if(++v.age<r.delay)return false;
      v.q=r.next;
      v.age=0;
      v.rounds++;
      if(r.emit)v.pulses++;
      v.x=r.matrix.map(row=>v.x.reduce((z,x,j)=>z+x*row[j],row.at(-1))%16);
      return r.emit;
    });
    for(const [j,{from,to,every,phase,action}] of wires.entries()){
      if(!emit[from]||(state.parts[from].pulses+BigInt(phase))%BigInt(every))continue;
      const v=state.parts[to],d=action.digit;
      if(action.op==="goto"){v.q=action.value;v.age=0}
      else v.x[d]=apply(v.x[d],action);
      state.counts[j]++;
    }
    if(w&&emit[w.node])return {state,hit:{...w,t:state.t,lanes:[]}};
  }
  return {state,hit:null};
}
function setup(spec,expected){
  const before=structuredClone(spec),p=compile(spec),c=p.certificate();
  assert.deepEqual(spec,before);
  assert.deepEqual(c.program,p.program);
  assert.equal(c.type,"Batch");
  assert.equal(p.verify(c),true);
  assert.deepEqual(c.groups,expected.map(ids=>({ids,table:word(p.program.wires,ids)})));
  assert.deepEqual(c.reduced.nodes,p.program.nodes);
  assert.equal(c.reduced.wires.length,p.program.wires.length);
  for(const [j,w] of p.program.wires.entries()){
    const y=c.reduced.wires[j];
    assert.deepEqual({...y,action:w.action},w);
    assert.equal(y.action.digit,w.action.digit);
    if(!expected.some(ids=>ids.includes(j)))assert.deepEqual(y.action,w.action);
  }
  for(const {ids,table} of c.groups){
    assert.deepEqual(word(c.reduced.wires,ids),table);
    assert(ids.filter(j=>c.reduced.wires[j].action.value!==0||c.reduced.wires[j].action.op==="set").length<=1);
  }
  stats.graphs++;
  stats.groups+=c.groups.length;
  return p;
}
function runner(p,s){
  const law=p.feedback(s),session=p.session();
  assert(law.cost().accepted,law.cost().reason);
  const proof=law.proof(),verified=p.verifyFeedback(s,proof);
  assert.equal(proof.type,"BatchFeedback");
  assert.deepEqual(proof.program,p.program);
  assert.deepEqual(proof.relation,p.certificate());
  assert.deepEqual(proof.inner.program,proof.relation.reduced);
  assert(law.matches(s)&&verified.matches(s));
  return function check(t,w,expected=literal(p.program,s,t,w)){
    const before=structuredClone(s);
    if(t<=10000n){
      assert.deepEqual(view(p.native(s,t,w)),expected);
      stats.native++;
    }else stats.wide++;
    for(const plan of [law,verified,p,session]){
      const answer=plan.advance(s,t,w);
      const explicit=plan===law||plan===verified;
      if(explicit||t>1000000000n)assert.equal(answer.work.route,"feedback");
      assert.deepEqual(view(answer),expected);
      assert.deepEqual(s,before);
      stats[explicit?"explicit":"automatic"]++;
    }
  };
}

const mixed={nodes:[node(2,[[3,1,5],[2,1,4]]),node(3),node(3),node(2,[[5,1]],false)],wires:[
  wire(1,"xor",3),wire(1,"set",5,1),wire(1,"add",2,0,3,1,3),wire(1,"add",8),
  wire(1,"xor",6,1),wire(1,"add",5,0,3,1,3),wire(1,"xor",3),
  wire(2,"add",1),wire(1,"xor",5),wire(1,"set",7,0,3,2),wire(1,"xor",5),
  wire(1,"add",3,0,4,1),wire(1,"xor",5),wire(0,"xor",3,1,1,0),wire(0,"add",1,1,1,0)
]};
const p=setup(mixed,[[0,3,6],[1,4],[2,5]]),s=initial(p);
for(const i of [0,1,2,3]){
  const x=structuredClone(s);
  x.parts[0].x=[i,15-i];
  x.parts[1].pulses+=BigInt(i);
  const check=runner(p,x);
  for(const t of [0n,1n,2n,9n,10n,73n,512n])check(t);
  for(const j of [0,1,2,3])check(25n,watch(j));
}
const swapped=structuredClone(mixed);
[swapped.wires[1],swapped.wires[4]]=[swapped.wires[4],swapped.wires[1]];
const other=setup(swapped,[[0,3,6],[1,4],[2,5]]);
assert.notDeepEqual(literal(mixed,s,1n).state.parts[0].x,literal(swapped,s,1n).state.parts[0].x);
runner(other,s)(1n,watch(0));

const shared=wire(0,"add",3,0,1,0);
const alias=setup({nodes:[node(2,[[1,4]])],wires:[shared,shared]},[[0,1]]);
const aliasCheck=runner(alias,initial(alias));
for(const t of [1n,19n,255n])aliasCheck(t);
const control=setup({nodes:[node(2,[[3,5]]),node(3)],wires:[
  wire(1,"set",5),{from:1,to:0,event:"pulse",action:{op:"goto",value:0}},wire(1,"add",7)
]},[[0,2]]);
const ctrlCheck=runner(control,initial(control));
for(const t of [1n,2n,4n,23n])ctrlCheck(t);
const none=setup({nodes:[node(1,[[5,7]])],wires:[wire(0,"xor",3),wire(0,"add",1)]},[]);
runner(none,initial(none))(257n);

const a=999999937,b=999999929;
const big={nodes:[node(3,[[1,5]]),node(2),node(5),node(7,[],false)],wires:[
  wire(1,"xor",7,0,a,17),wire(1,"add",8,0,a,17),wire(1,"xor",7,0,a,17),wire(2,"add",5,0,b,19)
]};
const bulk=setup(big,[[0,1,2]]),start=initial(bulk);
start.parts[1].pulses=BigInt(a)*high-18n;
start.parts[2].pulses=BigInt(b)*high-20n;
const largeCheck=runner(bulk,start),largeLaw=bulk.feedback(start);
assert.equal(largeLaw.info().local[0].type,"Observer");
function large(t,w){
  const state=structuredClone(start);
  const hit=w&&w.node!==3&&t>0n?{...w,t:start.t+1n,lanes:[]}:null;
  const stop=hit?1n:t;
  const rounds=[3n,2n,5n,7n].map((d,i)=>{
    const v=state.parts[i],n=(stop+d-1n)/d;
    v.age=Number((stop+d-1n)%d);
    v.rounds+=n;
    if(i!==3)v.pulses+=n;
    return n;
  });
  const count=d=>stop?1n+(stop-1n)/d:0n;
  const left=count(2n*BigInt(a)),right=count(5n*BigInt(b));
  state.counts=state.counts.map((x,j)=>x+(j<3?left:right));
  state.parts[0].x[0]=Number((BigInt(start.parts[0].x[0])+5n*rounds[0]+8n*left+5n*right)%16n);
  state.t+=stop;
  const expected={state,hit};
  if(t<=10000n)assert.deepEqual(expected,literal(big,start,t,w));
  largeCheck(t,w,expected);
}
const giant=(1n<<4095n)+331n,limit=(1n<<4096n)-1n-start.t;
const joint=10n*BigInt(a)*BigInt(b)*(1n<<117n)+1n;
for(const t of [0n,1n,2n,343n,10n**18n,joint-1n,joint,joint+1n,giant,limit])large(t);
for(const i of [0,1,2,3])large(giant,watch(i));
assert(bulk.info().routes.feedback>0);
const moved=structuredClone(start);
moved.parts[1].pulses++;
assert(!largeLaw.matches(moved));
const denied=bulk.feedback(start,{steps:1});
assert.equal(denied.cost().accepted,false);
assert.equal(denied.proof(),null);

function tamper(make,verify,edits){
  const clean=make();
  for(const edit of edits){
    const altered=make();
    edit(altered);
    assert.notDeepEqual(altered,clean);
    assert.throws(()=>verify(altered));
    assert.deepEqual(make(),clean);
    stats.mutations++;
  }
}
tamper(p.certificate,p.verify,[
  c=>c.type="Other",c=>c.program.wires[0].action.value^=1,c=>c.reduced.wires[3].phase++,
  c=>c.reduced.wires[6].action.value^=1,c=>c.reduced.wires[7].action.value^=1,
  c=>c.groups[0].ids.reverse(),c=>c.groups[1].table[15]^=1,c=>c.groups.pop(),
  c=>c.groups.push(c.groups[0]),c=>c.groups.reverse(),c=>c.groups[0].ids.splice(1,1),
  c=>{
    const ids=[8,10];
    c.groups.push({ids,table:word(c.program.wires,ids)});
    for(const j of ids)c.reduced.wires[j].action={op:"add",value:0,digit:0};
  }
]);
tamper(largeLaw.proof,c=>bulk.verifyFeedback(start,c),[
  c=>c.program.wires[0].action.value^=2,c=>c.type="Invariant",
  c=>c.relation.groups[0].table[2]^=1,c=>c.relation.reduced.wires[2].action.value^=1,
  c=>c.inner.program.wires[0].action.value^=1,c=>c.inner.receivers[0].rank++,
  c=>c.inner.entry.phases[0]++
]);
const sameImage=structuredClone(big);
for(const j of [0,2])sameImage.wires[j].action.value=3;
const equivalent=compile(sameImage);
assert.deepEqual(equivalent.certificate().reduced,bulk.certificate().reduced);
assert.throws(()=>equivalent.verify(bulk.certificate()));
assert.throws(()=>equivalent.verifyFeedback(start,largeLaw.proof()));
stats.mutations+=2;
for(const f of [
  ()=>bulk.verify(null),()=>bulk.verifyFeedback(start,null),()=>bulk.verifyFeedback(moved,largeLaw.proof()),
  ()=>bulk.advance(start,limit+1n,watch(1)),()=>largeLaw.advance(start,-1n),
  ()=>bulk.advance(start,1n,{node:1,event:"full"}),()=>largeLaw.advance({...start,counts:[]},1n)
]){
  assert.throws(f);
  stats.invalid++;
}
console.log(JSON.stringify(stats));
