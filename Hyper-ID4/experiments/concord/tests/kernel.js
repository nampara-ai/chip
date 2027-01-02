"use strict";
const assert=require("node:assert/strict");
const {compile}=require("../web/concord.js");
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const copy=structuredClone;
const machine=(delay,emit,matrix=[])=>({kind:"machine",width:matrix.length,rows:[{next:0,delay,emit,matrix}]});
const wire=(from,to,digit,op,value,every=1,phase=0)=>({from,to,event:"pulse",every,phase,action:{digit,op,value}});
const watch=node=>({node,event:"pulse"});
const view=({state,hit})=>({state,hit});
const limit=1n<<4096n;
const stats={graphs:0,single:0,pairs:0,singular:0,native:0,kernel:0,verified:0,automatic:0,wide:0,
  split:0,edits:0,order:0,rejected:0,tamper:0,invalid:0};
let seed=719;
function random(n){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return Math.floor(n*seed/2**32);
}
function shuffle(a){
  for(let i=a.length-1;i>0;i--){
    const j=random(i+1);
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
}
function transform(width,privateDigits){
  const schedule=[];
  if(privateDigits.length>1)for(let k=0;k<privateDigits.length*4;k++){
    const [a,b]=shuffle(privateDigits.slice());
    schedule.push([a,b,2*random(8)+1]);
  }
  const order=shuffle(list(width,i=>i));
  function encode(x){
    const y=x.slice();
    for(const [a,b,c] of schedule)y[a]=(y[a]+c*y[b])&15;
    return order.map(j=>y[j]);
  }
  function decode(x){
    const y=[];
    order.forEach((j,i)=>y[j]=x[i]);
    for(const [a,b,c] of schedule.slice().reverse())y[a]=(y[a]-c*y[b])&15;
    return y;
  }
  const port=j=>order.indexOf(j);
  return {encode,decode,port};
}
function affine(table,x){
  return table.map(r=>x.reduce((v,a,j)=>v+r[j]*a,r.at(-1))%16);
}
function physical(blocks){
  const width=blocks.reduce((a,b)=>a+b.matrix.length,0);
  let pos=0;
  const privateDigits=[];
  for(const block of blocks){
    block.start=pos;
    pos+=block.matrix.length;
    if(block.matrix.length===2)privateDigits.push(pos-1);
  }
  const map=transform(width,privateDigits);
  for(const block of blocks)block.digit=map.port(block.start);
  function row(x){
    const y=map.decode(x);
    assert.deepEqual(map.encode(y),x);
    return map.encode(blocks.flatMap(({start,matrix})=>affine(matrix,y.slice(start,start+matrix.length))));
  }
  const bias=row(Array(width).fill(0));
  const columns=list(width,j=>row(list(width,i=>+(i===j))));
  const matrix=bias.map((v,i)=>columns.map(col=>(col[i]-v)&15).concat(v));
  return {map,blocks,matrix};
}
function generate(id){
  const models=[],nodes=[],wires=[];
  const odd=()=>1+2*random(8);
  const n=id===0?1:2+random(3);
  const delays=list(n,()=>1+random(6));
  for(let i=0;i<n;i++){
    const dims=id===0?[1]:id===1?Array(8).fill(2):shuffle([1,2,2,...list(random(5),()=>1+random(2))]);
    const model=physical(dims.map((d,k)=>{
      const from=(i+k+1)%n;
      const every=delays[i]*(1+random(4));
      const matrix=d===1?[[random(16),random(16)]]:
        [[random(8)*2,odd(),random(16)],[2*random(8)+(k%2),random(16),random(16)]];
      return {matrix,from,every,phase:random(every),op:["xor","add","set"][(i+k+id)%3],value:odd()};
    }));
    models.push(model);
    nodes.push(machine(delays[i],true,model.matrix));
    for(const b of model.blocks){
      const {from,digit,op,value,every,phase}=b;
      b.wire=wire(from,i,digit,op,value,every,phase);
      wires.push(b.wire);
    }
  }
  nodes.push(machine(7,false,[[3,1]]));
  models.push(physical([{matrix:[[3,1]]}]));
  wires.push(wire(n,0,0,"set",13));
  return {models,spec:{nodes,wires:shuffle(wires)}};
}
function longSteps(){
  const model=physical([{matrix:[[1,1,7],[1,0,2]]},{matrix:[[0,5,1],[2,0,1]]},{matrix:[[3,5]]}]);
  const nodes=[machine(1,true,model.matrix),machine(999999937,true),machine(1000000000,true)];
  const wires=model.blocks.map((b,j)=>{
    b.wire=wire(1+j%2,0,b.digit,["xor","set","add"][j],7,999999991-j,2+j);
    return b.wire;
  });
  return {models:[model,physical([]),physical([])],spec:{nodes,wires}};
}
function squared(table){
  return table.map(x=>table[x]);
}
function repeat(table,n){
  let out=list(table.length,x=>x);
  while(n){
    if(n&1n)out=out.map(x=>table[x]);
    n>>=1n;
    if(n)table=squared(table);
  }
  return out;
}
function law(block,x,D,s,nodes,age){
  const {matrix,wire:w}=block;
  const size=16**matrix.length;
  const sequence=matrix.length===1?z=>[z]:z=>[z>>4,z%16];
  const number=v=>v.reduce((a,y)=>16*a+y,0);
  const row=list(size,k=>number(affine(matrix,sequence(k))));
  let span=BigInt(D),first=null,write;
  if(w){
    const a=s.parts[w.from],A=BigInt(nodes[w.from].rows[0].delay),d=BigInt(w.every);
    span=A*d;
    first=(d-(a.pulses+BigInt(w.phase))%d)*A-BigInt(a.age);
    const {op,value}=w.action;
    write=list(size,k=>{
      const z=sequence(k);
      z[0]=op==="add"?(z[0]+value)%16:op==="xor"?z[0]^value:value;
      return number(z);
    });
  }
  function partial(t){
    if(span<=256n){
      const m=list(size,i=>i);
      for(let j=1;j<=Number(t);j++){
        const done=(age+j)%D===0,deliver=j===Number(first);
        if(!done&&!deliver)continue;
        for(let z=0;z<size;z++){
          if(done)m[z]=row[m[z]];
          if(deliver)m[z]=write[m[z]];
        }
      }
      return m;
    }
    const steps=t=>(BigInt(age)+t)/BigInt(D);
    if(first===null||first>t)return repeat(row,steps(t));
    const suffix=repeat(row,steps(t)-steps(first));
    return repeat(row,steps(first)).map(i=>suffix[write[i]]);
  }
  const maps=[],seen=new Map();
  let table=partial(span),head;
  for(;;){
    const key=table.join(",");
    if(seen.has(key)){
      head=seen.get(key);
      break;
    }
    seen.set(key,maps.length);
    maps.push(table);
    table=squared(table);
  }
  return t=>{
    let k=number(x),i=0;
    for(let n=t/span;n;n>>=1n){
      if(n&1n)k=maps[i][k];
      if(++i===maps.length)i=head;
    }
    return sequence(partial(t%span)[k]);
  };
}
function oracle({models,spec:{nodes,wires}},s){
  const runs=models.map(({map,blocks},i)=>{
    const {age,x}=s.parts[i],y=map.decode(x);
    return blocks.map(b=>law(b,y.slice(b.start,b.start+b.matrix.length),nodes[i].rows[0].delay,s,nodes,age));
  });
  return (dt,w)=>{
    const state=copy(s);
    let hit=null;
    if(w){
      const row=nodes[w.node].rows[0],at=BigInt(row.delay-state.parts[w.node].age);
      if(row.emit&&dt>=at){
        dt=at;
        hit={...w,lanes:[],t:s.t+at};
      }
    }
    state.t+=dt;
    for(const [i,p] of state.parts.entries()){
      const row=nodes[i].rows[0],u=BigInt(p.age)+dt,d=BigInt(row.delay);
      p.age=Number(u%d);
      p.rounds+=u/d;
      if(row.emit)p.pulses+=u/d;
      p.x=models[i].map.encode(runs[i].flatMap(f=>f(dt)));
    }
    for(const [j,w] of wires.entries()){
      const select=x=>(x.parts[w.from].pulses+BigInt(w.phase))/BigInt(w.every);
      state.counts[j]+=select(state)-select(s);
    }
    return {state,hit};
  };
}
function check(input,index){
  const {spec,models}=input,p=compile(copy(spec)),law=p.kernel();
  assert(law);
  const proof=law.proof(),checked=p.verifyKernel(copy(proof)),session=p.session({uses:30,reuse:false});
  const runners={kernel:law,verified:checked,automatic:session};
  for(const b of models.flatMap(m=>m.blocks)){
    if(!b.wire)continue;
    if(b.matrix.length===1)stats.single++;
    else {stats.pairs++;if(!(b.matrix[1][0]&1))stats.singular++}
  }
  for(const edit of [a=>a.type="bad",a=>a.program.wires[0].phase++,a=>a.charts[0].O[0][0]^=1,
    a=>a.charts[0].B[0][0]^=1,a=>a.charts[0].blocks[0].map[0]^=1,a=>a.charts[0].blocks[0].k++,
    a=>a.charts[0].blocks[0].d++,a=>a.charts.pop()]){
    const a=law.proof();
    edit(a);
    assert.throws(()=>p.verifyKernel(a));
    stats.tamper++;
  }
  assert.deepEqual(law.proof(),proof);
  const s=p.initial();
  s.t=1n<<111n;
  s.calls=15n;
  s.clocks=123n;
  s.counts=s.counts.map((_,i)=>BigInt(29+i));
  for(let turn=0;turn<2;turn++){
    for(const [i,v] of s.parts.entries()){
      const {delay}=spec.nodes[i].rows[0];
      v.age=turn?random(delay):delay-1;
      v.pulses=(1n<<BigInt(turn?4011:101))+BigInt(5*i+turn);
      v.rounds=v.pulses+123n;
      v.x=v.x.map(()=>random(16));
    }
    const reference=oracle(input,s),copyIn=copy(s);
    const compare=(t,w)=>{
      const expected=reference(t,w);
      if(t<100000n){
        assert.deepEqual(view(p.native(s,t,w)),expected);
        stats.native++;
      }
      if(expected.state.t-s.t>1000000000n)stats.wide++;
      for(const [k,f] of Object.entries(runners)){
        const a=f.advance(s,t,w);
        assert.equal(a.work.route,"kernel");
        assert.deepEqual(view(a),expected);
        stats[k]++;
      }
      assert.deepEqual(s,copyIn);
    };
    const at=BigInt(spec.nodes[0].rows[0].delay-s.parts[0].age);
    for(const t of [0n,1n,2n,17n,437n,4097n,10n**18n+BigInt(index)])compare(t);
    compare(at-1n,watch(0));
    compare(at,watch(0));
    compare(limit-s.t-1n,watch(0));
    const silent=spec.nodes.findIndex(n=>!n.rows[0].emit);
    compare(limit-s.t-1n,silent<0?undefined:watch(silent));
    const first=law.advance(s,349n).state;
    assert.deepEqual(view(session.advance(first,10n**18n-349n)),reference(10n**18n));
    stats.split++;
    if(turn)stats.edits++;
  }
  stats.graphs++;
}
for(let i=0;i<16;i++)check(generate(i),i);
check(longSteps(),16);
const basic={nodes:[machine(2,true,[[1,1]])],wires:[wire(0,0,0,"set",6)]};
const p=compile(basic),s=p.initial(),l=p.kernel();
for(let x=0;x<16;x++){
  s.parts[0].x[0]=x;
  const a=l.advance(s,2n);
  assert.equal(a.state.parts[0].x[0],6);
  assert.notEqual(a.state.parts[0].x[0],7);
  assert.deepEqual(view(a),view(p.native(s,2n)));
  stats.order++;
}
const split=[[2,1,0,0,3],[1,2,0,0,3],[0,0,2,1,3],[0,0,1,2,3]];
const bad=change=>{
  const m=copy(split);
  change(m);
  return {nodes:[machine(1,true,m)],wires:[wire(0,0,0,"add",1),wire(0,0,2,"xor",3)]};
};
assert(compile(bad(()=>{})).kernel());
for(const spec of [
  bad(m=>m[0][2]=8),bad(m=>m[1][2]=8),bad(m=>m[1][3]=4),
  bad(m=>m[0][1]=2),bad(m=>{m[0][3]=1;m[2][1]=1}),
  {nodes:basic.nodes,wires:[...basic.wires,...basic.wires]},
  {nodes:[machine(3,true,[[1,1]]),machine(2,true)],wires:[wire(1,0,0,"add",1)]},
  {nodes:basic.nodes,wires:[{...basic.wires[0],action:{op:"goto",value:0}}]},
  {nodes:[{...basic.nodes[0],rows:basic.nodes[0].rows.concat(basic.nodes[0].rows)}],wires:[]},
  {nodes:bad(()=>{}).nodes,wires:[wire(0,0,0,"xor",1)]}
]){
  const a=compile(spec);
  assert(!a.kernel());
  assert.throws(()=>a.verifyKernel(l.proof()));
  const t=a.initial();
  assert.deepEqual(view(a.advance(t,131n)),view(a.native(t,131n)));
  stats.rejected++;
}
for(const f of [l,p.session()]){
  for(const [t,w] of [[-1n],[3],[limit,watch(0)],[2n,watch(2)],[2n,{node:0,event:"end"}]]){
    assert.throws(()=>f.advance(s,t,w));
    stats.invalid++;
  }
  for(const change of [x=>x.t=-1n,x=>x.counts=[],x=>x.parts[0].age=2,x=>x.parts[0].q=1,
    x=>x.parts[0].x[0]=16,x=>x.parts[0].pulses=1n]){
    const v=copy(s);
    change(v);
    assert.throws(()=>f.advance(v,2n));
    stats.invalid++;
  }
}
{
  const p=compile({nodes:[machine(1,false,[[0,1,0],[1,1,0]]),machine(1000000000,true)],
    wires:[wire(1,0,0,"set",5,1000000000)]});
  const s=p.initial();
  s.parts[0].x=[1,0];
  const t=12000002253n;
  let x=[1,0];
  for(let i=0n;i<t%24n;i++)x=[x[1],x[0]+x[1]&15];
  assert.deepEqual(p.kernel().advance(s,t).state.parts[0].x,x);
  stats.order++;
}
console.log(JSON.stringify(stats));
