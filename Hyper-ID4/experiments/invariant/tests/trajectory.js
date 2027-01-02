"use strict";
const assert=require("node:assert/strict");
const {compile}=require("../web/invariant.js");
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const stats={native:0,literal:0,giant:0,mutations:0,invalid:0,declined:0};
const view=({state,hit})=>({state,hit});
const node=rows=>({kind:"machine",width:rows[0].matrix.length,rows});
const row=(delay,next,emit,matrix)=>({delay,next,emit,matrix});
const edge=(from,to,every,phase,op,digit,value)=>({from,to,every,phase,event:"pulse",action:{op,digit,value}});
const watch=node=>({node,event:"pulse"});
const giant=(1n<<4095n)+3456789n;

function tick(spec,s){
  s.t++;
  const send=spec.nodes.map(({rows},i)=>{
    const p=s.parts[i],r=rows[p.q];
    if(++p.age<r.delay)return false;
    p.q=r.next;
    p.age=0;
    p.rounds++;
    p.x=r.matrix.map(a=>p.x.reduce((v,x,j)=>v+x*a[j],a.at(-1))%16);
    if(r.emit)p.pulses++;
    return r.emit;
  });
  for(const [i,w] of spec.wires.entries()){
    if(!send[w.from]||(s.parts[w.from].pulses+BigInt(w.phase))%BigInt(w.every))continue;
    const x=s.parts[w.to].x,{op,digit:d,value:v}=w.action;
    x[d]=op==="add"?(x[d]+v)%16:op==="set"?v:x[d]^v;
    s.counts[i]++;
  }
  return send;
}

function reference(spec,s,dt,w){
  const state=structuredClone(s),end=s.t+dt,seen=new Map();
  let hit=null;
  while(state.t<end){
    if(dt>100000n){
      const k=JSON.stringify([state.parts.map(p=>[p.q,p.age,p.x]),
        spec.wires.map(e=>Number(state.parts[e.from].pulses%BigInt(e.every)))]);
      const old=seen.get(k);
      if(old){
        const period=state.t-old.t,copies=(end-state.t)/period;
        if(copies){
          const add=(a,b)=>a+(a-b)*copies;
          state.t+=period*copies;
          state.counts=state.counts.map((x,i)=>add(x,old.counts[i]));
          for(const [i,p] of state.parts.entries())for(const name of ["rounds","pulses"])
            p[name]=add(p[name],old.parts[i][name]);
          continue;
        }
      }else seen.set(k,structuredClone(state));
      assert(seen.size<50000);
    }
    const sent=tick(spec,state);
    if(w&&sent[w.node]){hit={...w,t:state.t,lanes:[]};break}
  }
  return {state,hit};
}

function check(p,law,s,t,w){
  const copy=structuredClone(s),expected=reference(p.program,s,t,w);
  if(t<=100000n){
    assert.deepEqual(view(p.native(s,t,w)),expected);
    stats.native++;
  }else stats.giant++;
  const y=law.advance(s,t,w);
  assert.deepEqual(y.work,{route:"trajectory",cuts:0,skipped:0n,calls:0n,clocks:0n});
  assert.deepEqual(view(y),expected);
  assert.deepEqual(s,copy);
  stats.literal++;
}

function test(spec,wide=false){
  const p=compile(spec),law=p.trajectory();
  assert(law.accepted,law.reason);
  for(let j=0;j<4;j++){
    const s=p.initial();
    s.t=s.calls=s.clocks=1n<<181n;
    s.counts.fill(1n<<98n);
    for(const [i,part] of s.parts.entries()){
      const {rows}=spec.nodes[i];
      part.q=j%rows.length;
      part.age=j%2?rows[part.q].delay-1:0;
      part.pulses=(1n<<183n)+BigInt(i+j);
      part.rounds=part.pulses+555n;
      part.x=part.x.map((_,h)=>(11*i+h+3*j)&15);
    }
    for(const t of [0n,1n,2n,13n,77n,955n])check(p,law,s,t);
    for(const i of spec.nodes.keys())check(p,law,s,423n,watch(i));
    if(wide){
      check(p,law,s,giant);
      check(p,law,s,giant+1n,watch(1));
      check(p,law,s,10n**18n);
    }
  }
  return {p,law};
}

let seed=23059;
function draw(n){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return Math.floor(n*seed/2**32);
}

for(let j=0;j<36;j++){
  const nodes=list(3,i=>{
    const n=1+draw(6),w=1+(i+j)%3;
    return node(list(n,()=>row(1+draw(11),draw(n),!!draw(2),list(w,()=>list(w+1,()=>draw(16))))));
  });
  const wires=nodes.map((u,i)=>{
    const d=1+draw(7);
    return edge(draw(3),i,d,draw(d),["add","set","xor"][(i+j)%3],draw(u.width),draw(16));
  });
  test({nodes,wires});
}

const source=node([row(3,1,true,[]),row(2,2,false,[]),row(1,0,true,[]),row(4,1,true,[])]);
const sink=node([row(2,1,false,[[1,2]]),row(3,0,false,[[3,1]]),row(9,1,true,[[0,7]])]);
for(const op of ["xor","add","set"]){
  test({nodes:[source,sink],wires:[edge(0,1,3,1,op,0,5)]},true);
  test({nodes:[node([row(1,0,true,[[1,1]])]),node([row(1,0,false,[])])],wires:[edge(0,0,1,0,op,0,0)]},true);
}

const hidden=v=>[
  [v,0,1,1,0,8],[0,1,0,1,0,7],[1,15,v,(v+14)&15,0,5],[0,1,0,2,0,0],[0,0,0,0,5,9]
];
const mixed={nodes:[source,node([row(3,1,true,hidden(3)),row(4,0,false,hidden(5))])],
  wires:[edge(0,1,7,5,"xor",0,3),edge(1,1,5,0,"set",1,12)]};
const {p,law}=test(mixed);
assert(law.proof().groups[1].residual);
const s=p.initial();
assert.deepEqual(p.verifyTrajectory(law.proof()).advance(s,giant),law.advance(s,giant));
for(const change of [
  a=>a.clocks[0].cycles[0].ticks++,
  a=>a.groups[1].blocks[0].T[1][0][0]^=1,
  a=>a.groups[1].blocks[1].O[0][0]^=1,
  a=>a.groups[1].residual[4][4]^=1,
  a=>a.program.wires[0].phase++
]){
  const claim=law.proof();
  change(claim);
  assert.notDeepEqual(law.proof(),claim);
  assert.throws(()=>p.verifyTrajectory(claim),/trajectory mismatch/);
  stats.mutations++;
}
for(const invalid of [
  ()=>law.advance(s,-1n),()=>law.advance(s,1),()=>law.advance(s,1n<<4096n,watch(0)),
  ()=>law.advance({...s,t:giant},giant,watch(0)),()=>law.advance(s,1n,{node:0,event:"full"}),
  ()=>law.advance({...s,counts:[]},0n),()=>law.advance({...s,parts:[{...s.parts[0],age:3},s.parts[1]]},1n)
]){
  assert.throws(invalid);
  stats.invalid++;
}

const fast=node([row(1,0,true,[])]);
const long=node([row(1000000000,1,false,[[3,5]]),row(1,1,false,[[1,0]])]);
const big=compile({nodes:[fast,long],wires:[edge(0,1,1,0,"add",0,1)]}),lawBig=big.trajectory();
for(const t of [999999999n,1000000000n,giant]){
  const answer=lawBig.advance(big.initial(),t).state;
  assert.equal(answer.parts[1].x[0],Number((t+(t>=1000000000n?3n:0n))%16n));
  assert.equal(answer.counts[0],t);
  stats.giant++;
}
for(const edit of [
  x=>x.wires[0].action={op:"goto",value:0},
  x=>x.wires[1].action.digit=0,
  x=>x.nodes[1].rows[1].matrix[0][1]=4,
  x=>x.nodes[1].rows[1].delay=999999991,
  x=>{x.wires.pop();x.nodes[1].rows[0].matrix[0].fill(1)}
]){
  const spec=structuredClone(mixed);
  edit(spec);
  const bad=compile(spec).trajectory();
  assert.equal(bad.accepted,false);
  assert(bad.reason);
  assert.equal(bad.proof(),null);
  stats.declined++;
}
console.log(JSON.stringify(stats));
