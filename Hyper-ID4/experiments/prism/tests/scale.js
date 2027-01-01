"use strict";
const assert=require("node:assert/strict");
const {compile,Refusal}=require("../web/prism.js");
const {same}=require("../../weighted/tests/deep.js");
const dispatch=require("../../dispatch/web/compiler.js");
function build(count=8){
  const primes=[];
  for(let n=2;n<256;n++)if(primes.every(p=>n%p))primes.push(n);
  const mod=primes.reverse().slice(0,count);
  const rom=[],watches=[],wires=[];
  for(let j=0;j<count;j++){
    const a=2*j,b=a+1;
    rom.push(176+a,17,192+a,226,0,0,j===count-1?0:242,j?248:249);
    const carry=watches.length;
    watches.push({op:[255,192+a],ram:[[a,15,0]]},{pc:[255,j*8+6],ram:[[a,15,mod[j]%16],[b,15,mod[j]>>4]]});
    const wire={source:0,target:0,field:"ram",index:b,digit:b,mode:"add",scale:0,bias:1,trigger:1n<<BigInt(carry)};
    const reset={...wire,trigger:wire.trigger<<1n,mode:"set",bias:0};
    wires.push(wire,reset,{...reset,digit:a});
  }
  const devices=[{rom,watches,publish:0n}];
  const start={pc:0,regs:16,flags:0,ram:Array(16).fill(0)};
  const cycle=mod.reduce((a,p)=>a*BigInt(p),1n);
  function prefix(n){
    const counts=[],values=[];
    let elapsed=BigInt(8*count)*n;
    for(const p of mod){
      const z=BigInt(p),r=n%z,q=n/z,carry=q*(z/16n)+r/16n;
      elapsed-=carry;
      counts.push(carry,q,q);values.push(Number(r));
    }
    return {counts,elapsed,values};
  }
  const scalar=dispatch.compile(devices,wires,"dense");
  function expected(n,extra=0){
    const last=n?n-1n:0n,a=prefix(last),b=prefix(n);
    const before=structuredClone(start);
    for(const [j,r] of a.values.entries()){
      before.ram[2*j]=r&15;before.ram[2*j+1]=r>>4;
    }
    const q=scalar.run([before],Number(b.elapsed-a.elapsed)+extra);
    return {states:q.states,counts:q.counts.map((x,j)=>a.counts[j]+BigInt(x)),hits:q.hits,
      elapsed:a.elapsed+BigInt(q.elapsed)};
  }
  return {mod,cycle,start,prefix,expected,devices,wires,scalar};
}
function run(api={compile,Refusal}){
  const b=build(),p=api.compile(b.devices,b.wires,"prism");
  const s=[b.start],c=p.certificate(s);
  assert.equal(c.components.length,b.mod.length);
  const first=p.measureBig(s,b.cycle);
  assert.deepEqual(first.work.periods,b.mod);
  assert.equal(first.work.built,b.mod.reduce((a,x)=>a+x));
  assert.equal(first.elapsed,b.prefix(b.cycle).elapsed);
  let queries=0,scalar=0,peak=0;
  for(const n of new Set([0n,1n,2n,15n,16n,17n,4095n,4096n,...b.mod.flatMap(p=>[-1,0,1].map(h=>BigInt(p+h))),
    ...[b.cycle,1n<<64n,10n**100n,(1n<<1024n)+b.cycle].flatMap(t=>[t-1n,t,t+1n])])){
    const t=b.prefix(n).elapsed;
    const q=p.measureBig(s,n);
    assert.equal(q.work.built,0);
    same(q,b.expected(n));queries++;
    const len=Number(b.prefix(n+1n).elapsed-t);
    for(const extra of [0,1,2,3,7,11,31,len-1]){
      const r=p.runBig(s,t+BigInt(extra));
      const ref=b.expected(n,extra);
      same(r,ref);
      assert.equal(r.work.rounds,n);assert.equal(r.work.partial,BigInt(extra));
      if(n<=4096n){
        const a=b.scalar.run(s,Number(t)+extra);
        same(r,{...a,counts:a.counts.map(BigInt),elapsed:BigInt(a.elapsed)});
        scalar++;
      }
      peak=Math.max(peak,r.work.probes);queries++;
    }
  }
  const once=p.measureBig(s,1n),later=p.measureBig(s,b.cycle+1n);
  assert.deepEqual(once.states,later.states);
  assert.deepEqual(first.states[0].ram,b.start.ram);
  assert.throws(()=>api.compile(b.devices,b.wires,"prism",{split:false}).measureBig(s,b.cycle),
    e=>e instanceof api.Refusal&&/orbit budget/.test(e.message));
  return {mod:b.mod,rows:first.work.rows,returns:String(b.cycle),clocks:String(first.elapsed),queries,scalar,peak};
}
if(require.main===module)console.log(JSON.stringify(run()));
module.exports={build,run};
