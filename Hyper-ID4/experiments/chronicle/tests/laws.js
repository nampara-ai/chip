"use strict";
const assert=require("node:assert/strict");
const {build,parse,evolve}=require("../web/source.js");
const {compile,Refusal}=require("../web/engine.js");
const {verify,discover,InvalidLaw}=require("../web/check.js");
const dense=require("../../dispatch/web/compiler.js");
const {sample,random}=require("../lab/generate.js");
const F=require("../web/fabric.js");
function check(x,y){
  assert.deepEqual(x.states,y.states);
  assert.equal(x.elapsed,y.elapsed);
  assert.deepEqual(x.hits,y.hits);
  assert.deepEqual(x.counts,y.counts);
  assert.equal(x.complete,true);
  assert.equal(x.status,x.hits.some(Boolean)?"published":"deadline");
  assert.equal(x.work.steps+x.work.folded,x.elapsed);
}
function campaign(seed,draws,held){
  const rand=random(seed);
  let totals={draws,deadlines:0,splits:0,edits:0,wide:0,wideClock:0,public:0,sourceChecks:0,detected:0,direct:0,transient:0,bridges:0};
  const rows=[];
  for(let i=0;i<draws;i++){
    const {source,ram,observation}=sample(rand,i,held),m=parse(source);
    const a=build(source,observation),c=compile(a.devices,[],a.proof,{native:false}),d=dense.compile(a.devices,[],"dense");
    const s=[{...a.start[0],ram}],desc=c.describe(s);
    if(desc.lead)totals.transient++;
    if(desc.clock.direct)totals.direct++;
    const found=discover(a.devices,[],s);
    assert(found);totals.detected++;
    const deadlines=[0,1,2,255,256,257,1234,20000+rand(20000)];
    for(const {cost,first} of a.proof.rows)if(first)deadlines.push(first-1,first,first+1,cost);
    for(const t of new Set(deadlines)){
      const x=c.run(s,t),y=d.run(s,t);
      check(x,y);
      if(t>0)assert.equal(x.work.mode,"law");
      if(x.hits[0])totals.public++;
      totals.deadlines++;
    }
    for(let v=0;v<16;v++){
      const r=ram.slice();r[m.control]=v;
      const y=evolve(m,r);
      const z=a.proof.rows[v];
      const full=dense.compile([{...a.devices[0],publish:0n}],[],"dense").run([{...s[0],ram:r}],z.cost);
      assert.deepEqual(full.states,[{...s[0],ram:y}]);totals.sourceChecks++;
    }
    const count=2+rand(48),answer=c.measure(s,count);
    check(answer,d.run(s,answer.elapsed));
    if(!answer.hits[0])assert.equal(answer.work.rounds,count);
    const first=c.run(s,1+rand(16));
    if(!first.hits[0]){
      const t=10000+rand(5000);
      const full=d.run(s,t);
      const tail=c.run(first.states,t-first.elapsed);
      check(tail,d.run(first.states,t-first.elapsed));
      assert.equal(tail.elapsed+first.elapsed,full.elapsed);
      assert.deepEqual(tail.states,full.states);
      totals.splits++;
      const edit=structuredClone(first.states);
      edit[0].ram[rand(16)]^=1+rand(15);
      check(c.run(edit,2013),d.run(edit,2013));totals.edits++;
    }
    totals.bridges+=c.info().bridges;
    if(desc.first===null){
      const w=(1n<<BigInt(65+rand(320)))+BigInt(rand(5000)),a1=c.runBig(s,w);
      assert.deepEqual(a1.states,require("./wide.js").oracle(a,s,w,m.control));
      const add=BigInt(500+rand(8000)),a2=c.runBig(s,w+add);
      assert.deepEqual(a2.states,d.run(a1.states,Number(add)).states);totals.wide++;
      const at=c.measureBig(s,w);
      assert.deepEqual(c.runBig(s,at.elapsed).states,at.states);
      assert.equal(c.runBig(s,at.elapsed-1n).work.rounds,w-1n);
      totals.wideClock++;
    }
    const r=c.run(s,50000);
    rows.push({control:m.control,entry:m.entry,step:m.step,double:m.double,elapsed:r.elapsed,
      hits:String(r.hits[0]),state:r.states[0],first:desc.first===null?null:Number(desc.first),
      width:Number(desc.clock.width),d:Number(desc.clock.d),lead:desc.lead});
  }

  return {seed,held,totals,rows};
}
function negative(){
  let rejected=0;
  const a=build({entry:233,control:7,body:[["add",5,9],["unless",3,["copy",0,5]]]},{watches:[{ram:[[7,15,9]]}],publish:1n});
  const {devices,proof,start}=a;
  const bad=(change,d=devices)=>{
    const b=structuredClone(proof);
    change(b);
    assert.throws(()=>compile(d,[],b),InvalidLaw);rejected++;
  };
  for(let i=0;i<16;i++){
    for(const name of ["read","write","cost","next","first"])bad(p=>p.rows[i][name]^=1);
    bad(p=>p.rows[i].mask=p.rows[i].mask==="1"?"0":"1");
    for(let j=0;j<16;j++)bad(p=>p.rows[i].matrix[(i+j)%15][j]^=1);
  }
  bad(p=>p.version++);
  bad(p=>p.rows.pop());
  bad(p=>p.binding.publish="0");
  bad(p=>p.guard.flags=4);
  bad(p=>p.guard.regs^=1);
  bad(p=>p.control=8);
  const dev=structuredClone(devices);
  dev[0].rom[proof.guard.pc]^=3;
  bad(()=>{},dev);
  bad(p=>p.binding.rom=dev[0].rom,dev);
  const w=structuredClone(devices);
  w[0].watches[0].ram[0][2]^=1;
  bad(p=>p.binding.watches=w[0].watches,w);
  assert.throws(()=>verify(devices,[{}],proof),InvalidLaw);rejected++;
  const y=compile(devices,[],proof),expected=y.run(start,10000);
  devices[0].rom.fill(0);proof.rows[0].next=12;
  y.certificate().rows[0].next=14;
  check(y.run(start,10000),expected);
  const example=build({control:5,body:[["sub",0,1]]}),s=example.start;
  const limited=compile(example.devices,[],example.proof,{powerBits:2});
  assert.throws(()=>limited.runBig(s,1n<<56n),Refusal);
  assert.throws(()=>limited.run(s,2**49),RangeError);
  assert.throws(()=>limited.measureBig(s,-1n),RangeError);
  const first=limited.run(s,1).states;
  assert.throws(()=>limited.stream(first),Refusal);
  first[0].flags^=1;
  const ref=dense.compile(example.devices,[],"dense");
  check(limited.run(first,63),ref.run(first,63));
  const data=build({control:1,body:[["add",0,1]]},{watches:[{ram:[[0,15,1]]}],publish:1n});
  assert.throws(()=>verify(data.devices,[],data.proof),InvalidLaw);
  check(compile(data.devices,[]).run(data.start,321),dense.compile(data.devices,[],"dense").run(data.start,321));
  return rejected;
}
function pulse(){
  const a=build({control:5,step:3,body:[["below",4,["add",1,2]]]}),p=compile(a.devices,[],a.proof);
  const clock=p.stream(a.start),second=F.compose(clock,F.divider(7n,3n));
  const f=F.compile({size:1,wires:[{clock,digit:0,mode:"add",value:3},{clock:second,digit:0,mode:"xor",value:8}]});
  let checks=0;
  for(const t of [1n,63n,100n,1234n,1n<<63n,(1n<<511n)+17n]){
    const r=p.runBig(a.start,t),n=r.work.rounds,z=f.run([5],0n,t);
    assert.deepEqual(z.counts,[n,(n+3n)/7n]);
    assert.equal(z.ram[0],Number((5n+3n*n)&15n)^Number(((n+3n)/7n%2n)*8n));
    assert.equal(p.measureBig(a.start,n+1n).elapsed,clock.next(t));checks++;
  }
  return checks;
}
if(require.main===module){
  const data=campaign(739214,32,false);
  assert(data.totals.wide&&data.totals.public&&data.totals.transient&&data.totals.bridges&&data.totals.direct>0);
  console.log(JSON.stringify({...data.totals,rejected:negative(),pulse:pulse()}));
}
module.exports={campaign,negative,pulse};
