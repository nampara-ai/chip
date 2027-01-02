"use strict";
const assert=require("node:assert/strict");
const {compile}=require("./phase.js");
const tally={bounded:0,wide:0,rejected:0,wrap:0,automatic:0};
const top=(1n<<4096n)-1n;
function declaration(op,value){
  return {nodes:[{kind:"machine",width:1,rows:[{emit:true,delay:1,next:0,matrix:[[1,1]]}]}],
    wires:[{from:0,to:0,event:"pulse",every:1,phase:0,action:{op,value,digit:0}}]};
}
for(const op of ["add","xor","set"])for(let value=0;value<16;value++){
  const spec=declaration(op,value),p=compile(spec),law=p.phase();
  assert(law.accepted);
  const verified=p.verifyPhase(law.proof());
  const mutations=[
    r=>r.T[0][0]^=1,r=>r.O[0][0]^=1,r=>r.B[0][0]^=1,r=>r.steps++,r=>r.wire++
  ];
  for(const change of mutations){
    const claim=law.proof();
    change(claim.groups[0][0]);
    assert.throws(()=>p.verifyPhase(claim),/phase mismatch/);
    tally.rejected++;
  }
  const change=x=>{
    const y=(x+1)%16;
    return op==="add"?(y+value)%16:op==="xor"?y^value:value;
  };
  const powers=[Array.from({length:16},(_,i)=>change(i))];
  for(let j=0;j<4095;j++){
    const a=powers[j];
    powers.push(a.map(v=>a[v]));
  }
  const session=p.session({uses:16,reuse:false});
  for(let v=0;v<16;v++){
    const s=p.initial();
    s.parts[0].x=[v];
    const old=structuredClone(s);
    for(const t of [0n,1n,2n,15n,16n,17n,257n]){
      assert.deepEqual(law.advance(s,t).state,p.native(s,t).state);
      tally.bounded++;
    }
    const t=top-BigInt(v);
    let wanted=v;
    for(let j=0;j<4096;j++)if(j>=4||!(v>>j&1))wanted=powers[j][wanted];
    const expected={t,counts:[t],parts:[{x:[wanted],rounds:t,pulses:t,q:0,age:0}],calls:0n,clocks:0n};
    assert.deepEqual(verified.advance(s,t).state,expected);
    assert.deepEqual(session.advance(s,t).state,expected);
    tally.wide++;
    tally.automatic++;
    if(op==="add"&&!value)tally.wrap++;
    assert.deepEqual(s,old);
    assert.throws(()=>law.advance(s,top+1n),/time overflow/);
  }
}
const spec=declaration("xor",3);
spec.nodes[0].rows[0].delay=1000000000;
spec.wires[0].every=1000000000;
spec.wires[0].phase=999999999;
const a=compile(spec),s=a.initial(),l=a.phase();
s.parts[0].age=999999999;
const d=10n**18n;
for(const t of [d-1n,d,d+1n,d+2n,2n*d,2n*d+1n]){
  const q=l.advance(s,t),f=q.state;
  const rounds=(t+999999999n)/1000000000n;
  const events=(rounds+999999999n)/1000000000n;
  assert.equal(f.parts[0].x[0],Number((rounds-1n)%16n)+(events%2n?2:1) & 15);
  assert.equal(f.parts[0].rounds,rounds);
  assert.equal(f.counts[0],events);
  assert.deepEqual(l.advance(s,t,{node:0,event:"pulse"}).state,a.native(s,1n).state);
  tally.wide++;
}
console.log(JSON.stringify(tally));
