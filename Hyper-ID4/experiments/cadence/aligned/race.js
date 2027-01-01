"use strict";
const fs=require("node:fs");
const os=require("node:os");
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const Host=require("../../chronicle/app/factory.js");
const Guest=require("../../foundry/web/factory.js");
const Cadence=require("../web/cadence.js");
const Aligned=require("./factory.js");
const historical=require("../../foundry/evidence/factory.json").cases;
const json=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v):v);
const hash=x=>createHash("sha256").update(json(x)).digest("hex");
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const order=[[0,1,2],[2,1,0],[1,2,0],[0,2,1],[2,0,1],[1,0,2]];
const median=xs=>{
  const a=xs.slice().sort((a,b)=>a-b);
  return (a[8]+a[9])/2;
};
function sample(seed,id){
  if(id<0){
    const {spec,delta,name,edits}=historical[~id];
    return {name,spec,dt:BigInt(delta),edits,setup:()=>{}};
  }
  let i=0;
  const pick=m=>Number(BigInt("0x"+hash(["joint",seed,id,i++]))%BigInt(m));
  const d=3+pick(95),clock=period=>({period,phase:pick(period)});
  const multiple=[1,2,3,4,5,6,10,12];
  const spec=seq(2+pick(4),j=>({
    ...clock(d*(j?1+pick(3):1)),
    lanes:seq(2+pick(5),()=>({...clock(d*multiple[pick(multiple.length)]),capacity:1+pick(18)}))
  }));
  const dt=10n**BigInt(8+pick(7))+BigInt(pick(100000));
  return {spec,name:"joint-"+id,dt,edits:[null],setup:s=>{
    s.t=(1n<<BigInt(55+pick(100)))+BigInt(pick(100000));
    for(const [j,x] of s.cells.entries()){
      x.turn=pick(x.q.length);
      x.bus=pick(16);
      if(id%2)x.q=spec[j].lanes.map(l=>pick(l.capacity+1));
      if(id%3===0)x.enabled[pick(x.q.length)]=false;
    }
  }};
}
function run(p,initial,dt,edits){
  let s=initial;
  return edits.map(edit=>{
    if(edit)s=p.edit(s,edit);
    const x=p.advance(s,dt);
    s=x.state;
    return x;
  });
}
function row(seed,id,record){
  const {spec,name,dt,edits,setup}=sample(seed,id);
  const plans=[Host,Cadence,Aligned].map(m=>m.create(spec));
  const start=plans[0].initial();
  setup(start);
  const signature=hash([spec,start,dt,edits]);
  const expected=run(Guest.create(spec),start,dt,edits);
  let output;
  const raw=[];
  for(let trial=0;trial<24;trial++){
    const ns=[];
    output=[];
    for(const k of order[(trial+id+6)%6]){
      const t=process.hrtime.bigint();
      output[k]=run(plans[k],start,dt,edits);
      ns[k]=Number(process.hrtime.bigint()-t);
    }
    for(const [k,answers] of output.entries()){
      assert.equal(answers.length,expected.length);
      for(const [j,x] of answers.entries()){
        const ref=expected[j];
        assert.deepEqual(x.state,ref.state);assert.deepEqual(x.hit,ref.hit);
        if(k)for(const key of ["calls","clocks"])assert.equal(x.work[key],ref.work[key]);
      }
    }
    if(trial>=6){
      const times=record?record.raw[trial-6]:ns;
      assert.equal(times.length,3);
      assert(times.every(t=>Number.isSafeInteger(t)&&t>0));
      raw.push(times);
    }
  }
  assert.equal(signature,hash([spec,start,dt,edits]));
  const profile=k=>output[k].reduce((a,x)=>{
    a.windows+=x.work.windows;a.blocks+=x.work.blocks;
    a.repeated+=x.work.repeatedCellTicks;a.aligned+=x.work.alignedCellTicks??0n;
    return a;
  },{windows:0,blocks:0,repeated:0n,aligned:0n});
  return JSON.parse(json({name,signature,dt,answer:hash(expected.map(x=>[x.state,x.work.calls,x.work.clocks])),
    original:profile(1),candidate:profile(2),raw,medians:seq(3,k=>median(raw.map(x=>x[k]))),
    ratio:seq(2,k=>median(raw.map(x=>x[k]/x[2])))}));
}
function main(seed,record){
  assert(seed&&typeof seed==="string");
  const host=record?.host??{cpu:os.cpus()[0].model,node:process.version,
    pin:fs.readFileSync("/proc/self/status","utf8").match(/Cpus_allowed_list:\s*([^\n]+)/)[1].trim(),
    omp:process.env.OMP_NUM_THREADS};
  assert(/^\d+$/.test(host.pin)&&host.omp==="1");
  const rows=seq(24+historical.length,i=>row(seed,i-historical.length,record?.rows[i]));
  const fresh=rows.slice(historical.length);
  const summary=seq(2,i=>{
    const ratios=fresh.map(x=>x.ratio[i]);
    return {wins:ratios.filter(x=>x>1).length,geomean:Math.exp(ratios.reduce((a,x)=>a+Math.log(x),0)/ratios.length),
      range:[Math.min(...ratios),Math.max(...ratios)]};
  });
  const result={seed,host,rows,summary,admitted:fresh.filter(x=>BigInt(x.candidate.aligned)>0n).length,hash:hash([seed,host,rows])};
  if(record)assert.deepEqual(result,record);
  return record?{checked:rows.length}:result;
}
console.log(json(main(process.argv[2],process.argv[3]?JSON.parse(fs.readFileSync(process.argv[3])):null)));
