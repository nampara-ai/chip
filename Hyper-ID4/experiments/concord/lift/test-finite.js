"use strict";
const assert=require("node:assert/strict");
const {normalize}=require("../../mosaic/web/schema.js");
const {controls}=require("../../lattice/web/clocks.js");
const {Refusal}=require("../../helix/web/clock.js");
const {finite}=require("./finite.js");
const list=(n,f)=>Array.from({length:n},(_,j)=>f(j));
const limits=()=>({steps:32768,space:4000000,work:48000000,tape:262144,lifts:131072});
const machine=(...rows)=>({kind:"machine",width:rows[0].matrix.length,rows});
const row=(matrix,delay=1,next=0,emit=true)=>({matrix,delay,next,emit});
const wire=(from,to,action,every=1,phase=0)=>({from,to,action,every,phase,event:"pulse"});
const initial=p=>({parts:p.nodes.map(n=>({q:0,age:0,pulses:0n,rounds:0n,x:Array(n.width).fill(0)}))});
function build(p,s,i=0,b=limits()){
  const system=controls(p,s,limits(),{groups:[]});
  const law=finite(i,system,p,s,b);
  assert.equal(law.guard,false);
  assert.equal(law.settle,law.info.head+BigInt(4*law.info.a)*law.info.period);
  return law;
}
const stats={tight:0,exhaustive:0,ordered:0,packed:0,refused:0};
function tick(p,v){
  const sent=v.map((z,i)=>{
    const r=p.nodes[i].rows[z.q];
    if(++z.age<r.delay)return false;
    z.x=r.matrix.map(a=>z.x.reduce((t,b,k)=>t+a[k]*b,a.at(-1))%16);
    z.age=0;z.q=r.next;
    if(r.emit)z.pulses++;
    return r.emit;
  });
  for(const {from,to,action:a,phase,every} of p.wires){
    if(!sent[from]||(v[from].pulses+BigInt(phase))%BigInt(every))continue;
    const z=v[to],k=a.digit;
    if(a.op==="goto"){z.age=0;z.q=a.value}
    if(a.op==="set")z.x[k]=a.value;
    if(a.op==="xor")z.x[k]^=a.value;
    if(a.op==="add")z.x[k]=(z.x[k]+a.value)%16;
  }
}
function compare(p,s,law,h,field){
  const v=structuredClone(s.parts),seed=Object.freeze(v[0].x.slice());
  for(let j=0;j<=h;j++){
    assert.deepEqual(law.advance(seed,BigInt(j)),v[0].x);
    tick(p,v);
    stats[field]++;
  }
}
const large=(1n<<4095n)+13n;
{
  const matrix=[[2,0,0,0,0],[0,0,1,0,0],[0,0,0,1,0],[0,1,0,0,1]];
  const p=normalize({nodes:[machine(row(matrix))],wires:[]});
  const s=initial(p),law=build(p,s);
  assert.equal(law.info.a,1);
  assert.equal(law.info.r,3);
  s.parts[0].x=[1,0,0,0];
  compare(p,s,law,150,"tight");
  const state=n=>law.advance(s.parts[0].x,n);
  assert.notDeepEqual(state(3n),state(51n));
  for(let k=1n;k<48n;k++)assert.notDeepEqual(state(4n),state(4n+k));
  assert.deepEqual(state(large),state(4n+(large-4n)%48n));
}
for(let a=0;a<16;a++)for(let v=0;v<16;v++){
  const p=normalize({nodes:[machine(row([[a,7]]))],wires:[wire(0,0,{op:"xor",digit:0,value:v})]});
  const s=initial(p),law=build(p,s);
  for(let x=0;x<16;x++){
    const path=[],pos=new Map();
    let y=x;
    while(!pos.has(y)){
      pos.set(y,path.length);path.push(y);
      y=(a*y+7)%16^v;
    }
    const u=BigInt(pos.get(y)),r=BigInt(path.length)-u;
    for(const t of [0n,1n,4n,16n,17n,large,large+1n]){
      assert.deepEqual(law.advance([x],t),[path[Number(t<u?t:u+(t-u)%r)]]);
      stats.exhaustive++;
    }
  }
}
{
  const A=[[1,1,7],[0,3,11]],B=[[1,0,1],[1,2,5]];
  const nodes=[machine(row(A,2,1),row(B,3,2),row(A,1,1,false)),
    machine(row([],3,1),row([],2,2),row([],3,1)),machine(row([],4))];
  const wires=[wire(1,0,{op:"xor",digit:1,value:5},3,1),
    wire(2,0,{op:"set",digit:0,value:9}),
    wire(2,0,{op:"add",digit:0,value:5}),
    wire(2,0,{op:"goto",value:2},7,3),
    wire(1,0,{op:"xor",digit:0,value:3},2,1)];
  const p=normalize({nodes,wires}),s=initial(p);
  s.parts[0].x=[7,15];s.parts[1].age=2;
  for(let j=0;j<6;j++){
    s.parts[1].rounds=s.parts[1].pulses=(1n<<600n)+BigInt(j);
    s.parts[2].age=j%4;
    const law=build(p,s);
    assert(law.info.head>0n&&law.info.deliveries>0n);
    compare(p,s,law,1201,"ordered");
  }
}
{
  const w=16,M=list(w,i=>list(w+1,j=>i===j?1:2*((i+j)%8)));
  const nodes=[machine(row(M)),machine(row([],1009))];
  const wires=list(4,j=>wire(0,0,{op:"xor",digit:j,value:7}));
  wires.push(wire(1,0,{op:"add",digit:3,value:1}));
  const p=normalize({nodes,wires}),s=initial(p),budget=limits();
  s.parts[0].x=list(w,i=>15-i);
  const law=build(p,s,0,budget);
  assert.equal(law.info.entries,1009n);
  assert.equal(law.info.deliveries,4037n);
  assert.equal(law.info.a,0);
  assert.equal(law.info.r,1);
  const v=structuredClone(s.parts);
  for(let j=1;j<=17153;j++){
    tick(p,v);
    if(j%1009===0||j%1781===0){
      assert.deepEqual(law.advance(s.parts[0].x,BigInt(j)),v[0].x);
      stats.packed++;
    }
  }
  for(const k of ["tape","work","space"]){
    const amount=limits()[k]-budget[k];
    assert.throws(()=>build(p,s,0,{...limits(),[k]:amount-1}),Refusal);
    stats.refused++;
  }
}
{
  const matrix=list(9,i=>list(10,j=>+(i<8?j===i+1:j===0||j===4)));
  const p=normalize({nodes:[machine(row(matrix))],wires:[]}),s=initial(p);
  s.parts[0].x[0]=1;
  const v=structuredClone(s.parts);
  let k=0;
  do{tick(p,v);k++}while(k<=512&&v[0].x.map(y=>y%2).join()!==s.parts[0].x.join());
  assert.equal(k,511);
  assert.throws(()=>build(p,s),/binary period/);
  stats.refused++;
}
console.log(JSON.stringify(stats));
