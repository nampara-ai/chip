"use strict";
const assert=require("node:assert/strict");
const Dispatch=require("../../dispatch/web/compiler.js");

function combine(images,control,point){
  const y=Array(16).fill(0);
  let weight=1;
  for(let i=0;i<16;i++)if(i!==control){
    const k=point[i];
    weight-=k;
    for(let j=0;j<16;j++)y[j]+=k*images[i][j];
  }
  for(let j=0;j<16;j++)y[j]=(y[j]+weight*images[control][j])&15;
  return y;
}

function oracle({devices,wires},s,T,control){
  assert(devices.length===1&&wires.length===0);
  assert(Number.isInteger(control)&&control>=0&&control<16);
  assert(typeof T==="bigint"&&T>=0n);
  const dense=Dispatch.compile(devices,wires,"dense");
  function advance(x,ticks){
    const r=dense.run(x,ticks);
    assert(r.elapsed===ticks&&r.work.steps===ticks&&!r.work.folded&&!r.hits[0]);
    return r.states;
  }
  const {pc,regs,flags}=s[0],seen=new Map();
  let now=0n,x=advance(s,0);
  while(now<T&&!seen.has(x[0].ram[control])){
    seen.set(x[0].ram[control],now);
    let cost=0;
    do{
      assert(++cost<=256);
      x=advance(x,1);now++;
      if(now===T)return x;
    }while(x[0].pc!==pc);
    assert(x[0].regs===regs&&x[0].flags===flags);
  }
  if(now===T)return x;
  const phase=x[0].ram[control],lap=now-seen.get(phase);
  assert(lap>0n&&lap<=4096n);
  const n=(T-now)/lap;
  if(!n)return advance(x,Number(T-now));
  const points=Array.from({length:16},(_,i)=>x[0].ram.map((v,j)=>j===control?phase:Number(i===j)));
  const images=points.map(ram=>{
    const [output]=advance([{pc,regs,flags,ram}],Number(lap));
    assert(output.pc===pc&&output.regs===regs&&output.flags===flags&&output.ram[control]===phase);
    return output.ram;
  });
  assert.deepEqual(combine(images,control,x[0].ram),advance(x,Number(lap))[0].ram);
  let power=points;
  for(const bit of n.toString(2)){
    power=power.map(pt=>combine(power,control,pt));
    if(bit==="1")power=power.map(pt=>combine(images,control,pt));
  }
  const ram=combine(power,control,x[0].ram);
  return advance([{pc,regs,flags,ram}],Number((T-now)%lap));
}

function development(){
  const {build}=require("../web/source.js");
  const {random,sample}=require("../lab/generate.js");
  const rand=random(739214);
  let direct=0,wide=0;
  for(let i=0;i<32;i++){
    const {source,ram}=sample(rand,i,false),a=build(source);
    const s=[{...a.start[0],ram}],saved=structuredClone(s);
    const ref=Dispatch.compile(a.devices,a.wires,"dense");
    const input={devices:a.devices,wires:a.wires};
    for(const n of [0,1,255,256,257,4097,65535+i]){
      assert.deepEqual(oracle(input,s,BigInt(n),source.control),ref.run(s,n).states);
      direct++;
    }
    assert.deepEqual(s,saved);
  }
  for(const double of [true,false]){
    const a=build({entry:234,control:8,step:5,double,body:[["unless",3,["bias",11,7]],["below",4,["wait",2]]]});
    const ref=Dispatch.compile(a.devices,[],"dense"),s=a.start;
    const first=new Map();
    let t=0,x=s;
    while(!first.has(JSON.stringify(x))){
      assert(t<65536);
      first.set(JSON.stringify(x),t++);
      x=ref.run(x,1).states;
    }
    const lead=first.get(JSON.stringify(x));
    for(const bits of [64n,151n,511n,1024n]){
      const deadline=(1n<<bits)+37n;
      const short=lead+Number((deadline-BigInt(lead))%BigInt(t-lead));
      assert.deepEqual(oracle(a,s,deadline,8),ref.run(s,short).states);
      wide++;
    }
  }
  const bad=build({control:4,body:[]},{watches:[{}],publish:1n});
  assert.throws(()=>oracle(bad,bad.start,100000n,4),assert.AssertionError);
  console.log(JSON.stringify({direct,wide}));
}
module.exports={oracle};
if(require.main===module)development();
