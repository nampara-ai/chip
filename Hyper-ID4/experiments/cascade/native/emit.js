"use strict";
const assert=require("node:assert/strict");
const {cases,build,force}=require("../../weighted/nonlinear/cases.js");
const {oracle}=require("../../weighted/nonlinear/oracle.js");
const {compile}=require("../web/cascade.js");
const line=(...values)=>process.stdout.write(values.join(" ")+"\n");
const put=s=>[s.pc,s.regs,s.flags,s.ram.reduceRight((m,d)=>m*16n+BigInt(d),0n)];
function write(board,cert){
  const d=board.devices[0],w=board.wires;
  assert.equal(board.devices.length,1);
  assert.equal(d.rom.length,256);
  line(cert.entry,cert.regs,cert.stages.length,d.watches.length,w.length,d.publish);
  line(...d.rom);
  for(const watch of d.watches){
    assert.deepEqual(Object.keys(watch),["op"]);
    line(...watch.op);
  }
  for(const q of w){
    line(q.source,q.target,["set","xor","add"].indexOf(q.mode),["reg","ram","flags","pc"].indexOf(q.field),
      q.index,q.digit,q.scale,q.bias,q.trigger);
  }
  for(const s of cert.stages){
    line(s.pc,s.digit);
    assert.equal(s.rows.length,16);
    for(const r of s.rows){
      assert.equal(r.counts.length,w.length);
      line(r.next,Number(r.more),r.cost,r.reg,r.flags,...r.counts);
    }
  }
}
function request(s,o,kind,value){
  const q=kind?o.at(BigInt(value)):o.clock(value);
  assert.deepEqual(q.hits,[0n]);
  return [...put(s),value,q.elapsed,q.rounds,q.partial,...put(q.states[0]),...q.counts];
}
function checks(b){
  const s=b.start,o=oracle(b,s),a=[],m=[];
  for(let j=1;j<=16;j++){
    const start=force(b,j),v=oracle(b,start);
    const t=v.at(1n).elapsed;
    for(let k=0;k<=t+1;k++)a.push(request(start,v,0,k));
    m.push(request(start,v,1,1));
  }
  m.push(request(s,o,1,0));
  for(let k=0;k<=40;k++){
    for(const delta of [-1,0,1]){
      const n=2**k+delta;
      if(n>2**40)continue;
      m.push(request(s,o,1,n));
      const t=o.at(BigInt(n)).elapsed;
      for(const dt of [-1,0,1])if(t+dt>=0)a.push(request(s,o,0,t+dt));
    }
  }
  a.push(request(s,o,0,2**48));
  return [[0,0,a],[0,1,m]];
}
function samples(b,id){
  const groups=[];
  let random=id+1;
  function rnd(n){
    random=(Math.imul(1664525,random)+1013904223)>>>0;
    return Math.floor(random*n/4294967296);
  }
  const inputs=Array.from({length:32},()=>{
    const s={pc:b.start.pc,regs:(b.start.regs&65520)|rnd(16),flags:rnd(16),ram:Array.from({length:16},()=>rnd(16))};
    return [s,oracle(b,s)];
  });
  for(const kind of [0,1])for(const bits of [12,16,kind?40:48]){
    const cap=2**bits;
    const rows=inputs.map(([s,o],i)=>request(s,o,kind,i?cap-rnd(cap/2):cap));
    groups.push([bits,kind,rows]);
  }
  return groups;
}
function powers(b,p){
  const o=oracle(b,b.start),split=n=>[BigInt.asUintN(64,n),n>>64n];
  line(...put(b.start));
  for(let k=0n;k<=64n;k++){
    const n=1n<<k,v=o.schedule(n),q=p.measureBig([b.start],n);
    assert.equal(q.elapsed,v.clocks);
    assert.deepEqual(q.counts,v.visits);
    const s=structuredClone(b.start),old=o.schedule(n-1n);
    for(let j=0;j<b.stages.length;j++){
      const order=b.stages[j].digit,m=v.visits[j],table=o.tables[j];
      s.ram[order]=table.digits[Number(m%16n)];
      if(m!==old.visits[j]){
        s.regs=(s.regs&65520)|s.ram[order];
        s.flags=table.flags[Number((m-1n)%16n)+1];
      }
    }
    assert.deepEqual(q.states,[s]);
    line(...split(v.clocks),...put(s),...v.visits.flatMap(split));
  }
}
const deploy=process.argv[2]==="deploy";
const ids=deploy?[Number(process.argv[3])]:cases.map((_,j)=>j);
line(ids.length);
for(const id of ids){
  const b=build(cases[id],id);
  const p=compile(b.devices,b.wires,"cascade"),c=p.certificate([b.start]);
  write(b,c);
  if(!deploy){
    powers(b,p);
    const groups=[...checks(b),...samples(b,id)];
    line(groups.length);
    for(const [bits,kind,rows] of groups){
      line(bits,kind,rows.length);
      for(const row of rows)line(...row);
    }
  }
}
