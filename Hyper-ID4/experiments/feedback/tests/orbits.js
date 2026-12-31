"use strict";
const assert=require("node:assert/strict");
const dense=require("../../dispatch/web/compiler.js");
const engine=require("../web/feedback.js");
const {same}=require("../../weighted/tests/deep.js");
const word=(q,n,co)=>({states:[q],elapsed:n,hits:[0n],counts:co});
function example(id){
  let seed=(id*1009+853)>>>0;
  function draw(n){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return Math.floor(n*seed/4294967296);
  }
  const sample=a=>a[draw(a.length)],map=Array.from({length:16},(_,k)=>(id+3*k)&15);
  const entry=draw(256),ram=map.map(()=>draw(16)),rom=Array(256),watches=[],wires=[];
  const state={pc:entry,ram,regs:(draw(4096)<<4)|draw(16),flags:draw(16)};
  state.regs=(state.regs&0xf00f)|sample([4,8,12])*16|sample([0,4,8,12])*256;
  const group=id%3===1;
  for(let j=0;j<4;j++){
    const digit=map[j],gate=group&&j%2===0?229:213;
    const op=group?(j%2===0?17:sample([17,32+1,0x32,0x80])):sample([17,17,33,0x70,0x80,0x32]);
    const code=[176+digit,op,192+digit,j===3?0:gate,j===3?244:j?248:252,0,0,0];
    for(let i=0;i<256;i+=32)for(let k=0;k<8;k++)rom[(entry+i+8*j+k)&255]=code[k];
    watches.push({op:[255,192+digit]});
    const link={source:0,target:0,trigger:1n<<BigInt(j),digit,mode:"add",field:"reg",index:0,scale:0,bias:0};
    wires.push(link);
    if(group?j%2:j){
      const target=map[group?j-1:j===3?0:draw(j)];
      for(let h=0;h<1+id%4;h++){
        const mode=sample(["add","xor","set"]);
        wires.push({...link,digit:target,field:h%2?"ram":"reg",index:h%2?digit:0,
          mode,scale:sample([1,2,3,-4]),bias:(id%5?4:1)*draw(4)});
      }
    }
    if(id%2)ram[digit]=4*draw(4);
    if(id%7===0)ram[digit]=0;
  }
  const publish=id%5===0;
  const op=sample([192+map[draw(4)],248,244,252,176+map[draw(4)]]);
  watches.push({op:[255,op]});
  return {devices:[{rom,watches,publish:publish?16n:0n}],wires,state,entry};
}
function reference(b){
  const p=dense.compile(b.devices,b.wires,"dense"),records=[],index=new Map(),ram=new Map();
  let current=b.state,clocks=0,counts=b.wires.map(()=>0),ramPeriod,publicReply;
  for(;;){
    const key=[current.pc,current.regs,current.flags,...current.ram].join(","),rkey=current.ram.join(","),n=records.length;
    const q=word(current,clocks,counts);
    records.push(q);
    assert(n<=32768);
    if(!ramPeriod&&ram.has(rkey))ramPeriod=n-ram.get(rkey);
    ram.set(rkey,n);
    if(index.has(key)){
      const start=index.get(key);
      return {p,records,start,length:n-start,ramPeriod,clocks};
    }
    index.set(key,n);
    let steps=0;
    do{
      const u=p.run([current],1);
      current=u.states[0];clocks++;steps++;
      counts=counts.map((v,i)=>v+u.counts[i]);
      if(u.hits[0]){
        publicReply={states:[current],elapsed:clocks,hits:u.hits,counts};
        const whole=!((current.pc^b.entry)&31);
        return {p,records,publicReply,whole,steps,clocks};
      }
    }while((current.pc^b.entry)&31);
  }
}
function check(lib,b,r,stats){
  const p=lib.compile(b.devices,b.wires),s=[b.state];
  const bounds=p.bounds(s),o=p.orbit(s);
  assert(["renewal","groups"].includes(bounds.method));
  stats[bounds.method]++;
  if(bounds.owner<3)stats.stalls++;
  if(o.pcFactor>1n)stats.shifts++;
  if(o.prefix>0n)stats.tails++;
  stats.steps+=r.clocks;
  function eq(got,want,n,rem){
    same(got,want);
    const w=got.work;
    assert.equal(w.rounds,n);
    assert.equal(w.partial,rem);
    assert.equal(w.folded+w.steps,got.elapsed);
    assert(w.steps<=256&&w.probes<=23);
    if(w.method==="renewal"){
      assert(w.inspected<=530);
      stats.maxInspected=Math.max(stats.maxInspected,w.inspected);
    }else stats.maxProbes=Math.max(stats.maxProbes,w.probes);
    stats.replies++;
  }
  const huge=(1n<<512n)+BigInt(r.clocks);
  let low=0n,high=0n;
  for(let j=0;j<r.records.length;j++){
    const q=r.records[j];
    if(j<5||j+1===r.records.length||j%37===1){
      eq(p.measure(s,j),q,j,0);
      eq(p.run(s,q.elapsed),q,j,0);
    }
    const value=BigInt(q.elapsed)*bounds.degree-BigInt(j)*bounds.rate;
    assert(value>=bounds.low&&value<=bounds.high);
    if(value<low)low=value;
    if(value>high)high=value;
  }
  if(r.publicReply){
    const a=r.publicReply;
    const n=r.records.length;
    assert.equal(o.firstPublicRound,BigInt(n));
    assert.equal(bounds.firstPublicRound,BigInt(n));
    const q={...a,elapsed:BigInt(a.elapsed),counts:a.counts.map(BigInt)};
    const k=BigInt(n-1+Number(r.whole)),part=BigInt(r.whole?0:r.steps);
    eq(p.runBig(s,huge),q,k,part);
    eq(p.measureBig(s,huge),q,k,part);
    eq(p.runBig(s,q.elapsed),q,k,part);
    stats[r.whole?"atReturn":"inside"]++;
    return;
  }
  if(bounds.method==="renewal"){assert.equal(low,bounds.low);assert.equal(high,bounds.high)}
  assert.equal(o.ramPeriod,BigInt(r.ramPeriod));
  assert.equal(o.prefix,BigInt(r.start));
  assert.equal(o.period,BigInt(r.length));
  const first=r.records[r.start],last=r.records.at(-1);
  assert.equal(o.clocks,BigInt(last.elapsed-first.elapsed));
  assert.equal(o.prefixClocks,BigInt(first.elapsed));
  assert.equal(o.clocks*bounds.degree,o.period*bounds.rate);
  assert.deepEqual(o.counts,last.counts.map((v,i)=>BigInt(v-first.counts[i])));
  for(const n of [huge,o.prefix+o.period,o.prefix+o.period*19n+1n]){
    const copies=(n-o.prefix)/o.period;
    const t=r.records[Number(n-copies*o.period)];
    const expected=word(t.states[0],BigInt(t.elapsed)+copies*o.clocks,t.counts.map((v,i)=>BigInt(v)+copies*o.counts[i]));
    eq(p.measureBig(s,n),expected,n,0n);
    eq(p.runBig(s,expected.elapsed),expected,n,0n);
    for(const k of [1,3]){
      const u=r.p.run(t.states,k);
      const next=word(u.states[0],expected.elapsed+BigInt(k),u.counts.map((v,i)=>expected.counts[i]+BigInt(v)));
      eq(p.runBig(s,next.elapsed),next,n,BigInt(k));
    }
  }
  stats.cycles++;
}
function tally(){
  return {groups:0,renewal:0,cycles:0,tails:0,atReturn:0,inside:0,stalls:0,shifts:0,
    maxInspected:0,maxProbes:0,steps:0,replies:0};
}
if(require.main===module){
  const stats=tally();
  for(let id=0;id<900;id++){
    const b=example(id);
    try{check(engine,b,reference(b),stats)}catch(e){console.log(id,stats,b);throw e}
  }
  for(const n of Object.values(stats))assert(n>0);
  console.log(JSON.stringify(stats));
}
module.exports={example,reference,check,tally};
