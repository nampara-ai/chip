"use strict";
const assert=require("node:assert/strict");
const {execFileSync}=require("node:child_process");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const archive=require("../../continuity/separate/arrival.json");
const {reference}=require("../../continuity/separate/measurements.json");
const Continuity=require("../../continuity/web/continuity.js");
const Dispatch=require("../../dispatch/web/compiler.js");
const Select=require("../web/select.js");
const device=rom=>[{rom,watches:[],publish:0n}];
const reset=()=>[{pc:0,regs:0,flags:0,ram:Array(16).fill(0)}];

function nested(){
  const rom=execFileSync("python3",["-B","-c",
    'import lower,sys;sys.stdout.buffer.write(lower.lower(lower.constants(lower.Path("nested.c").read_text())))'],
    {cwd:path.resolve(__dirname,"../../continuity/separate")});
  return device([...rom]);
}
function arrival(rom,ask){
  const start=reset(),terminal=s=>rom[s[0].pc]===240;
  let lo=-1,hi=0,s=ask(start,hi);
  while(!terminal(s)){
    lo=hi;
    hi=hi?hi*2:1;
    if(hi>2**48)throw Error("arrival budget");
    s=ask(start,hi);
  }
  while(hi-lo>1){
    const mid=Math.floor((hi+lo)/2),next=ask(start,mid);
    if(terminal(next)){s=next;hi=mid}
    else lo=mid;
  }
  return {clock:String(hi),state:s[0],before:ask(start,lo)};
}
function nestOracle(devices){
  const {rows,halt}=reference;
  const cost=rows.map((r,i)=>rows.slice(i).reduce((x,v)=>x+v.ticks,0)/r.initializations);
  assert(cost.every(Number.isSafeInteger));
  const dense=Dispatch.compile(devices,[],"dense");
  return ticks=>{
    let s=reset();
    while(ticks&&s[0].pc!==halt){
      const depth=(s[0].pc-2)/19;
      if(Number.isInteger(depth)&&cost[depth]<=ticks){
        s[0].pc=depth?s[0].pc-13:halt;
        s[0].regs=31;s[0].flags=4;
        s[0].ram.fill(15,0,2*(rows.length-depth));ticks-=cost[depth];
      }else{
        s=dense.run(s,1).states;
        ticks--;
      }
    }
    return s;
  };
}

function panels(){
  const d=nested(),oracle=nestOracle(d),truth=[];
  const located=arrival(d[0].rom,(_,n)=>{
    const states=oracle(n);
    truth.push({n,states});
    return states;
  });
  const dense=Dispatch.compile(d,[],"dense");
  assert.equal(located.clock,archive.clock);
  assert.deepEqual(located.state,archive.state);
  assert.equal(truth.length,archive.queries);
  assert.deepEqual(dense.run(located.before,1).states,[located.state]);
  assert.deepEqual(dense.run([located.state],1).states,[located.state]);
  const entries=[{name:"arrival",devices:d,truth,run:ask=>arrival(d[0].rom,ask)}];
  const series=(name,rom,deadlines,edit)=>{
    const devices=device(rom),direct=Dispatch.compile(devices,[],"dense");
    const requests=deadlines.map((n,i)=>{
      const s=reset();
      s[0].regs=17;
      if(edit)edit(s[0],i);
      return {n,s};
    });
    const truth=requests.map(({n,s})=>({n,states:direct.run(s,n).states}));
    entries.push({name,devices,truth,run:ask=>{for(const {s,n} of requests)ask(s,n)}});
  };
  const counter=[176,17,192,253];
  series("window",counter,Array.from({length:32},(_,i)=>16384+i*16));
  series("edits",counter,Array.from({length:32},(_,i)=>4096+i),
    (s,i)=>{s.ram[0]=i&15;s.regs+=i*256});
  const shift=[176,172,177,28,192,178,242,249,193,179,194,180,195,181,242,248,196,182,197,183,198,163,242,248,199,0,0,0,0,0,0,248];
  series("changing",shift,Array.from({length:6},(_,i)=>2**(i+7)),
    s=>{s.ram=s.ram.map((_,i)=>(i+1)&15)});
  return entries;
}
const policies=["auto","fixed","probe","adaptive"];
function prepare(devices,policy){
  if(policy==="auto")return Continuity.compile(devices,[],"auto",{native:false});
  if(policy==="fixed"){
    const direct=Dispatch.compile(devices,[],"dense");
    const segments=Continuity.compile(devices,[],"segments",{native:false});
    return {run(s,n){
      if(n>=1024)return segments.run(s,n);
      const q=direct.run(s,n);
      q.complete=true;q.status="deadline";
      return q;
    }};
  }
  return Select.compile(devices,[],{native:false,checkpoints:policy==="probe"?0:8});
}
function compare(rows,panel){
  assert.equal(rows.length,panel.truth.length);
  const totals={steps:0,folded:0,rules:0,probes:0,overruns:0,units:0,discarded:0,modes:{}};
  for(let i=0;i<rows.length;i++){
    const {n,states}=panel.truth[i],q=rows[i];
    assert.deepEqual(q.states,states);
    assert.deepEqual(q.hits,[0n]);
    assert.deepEqual(q.counts,[]);
    assert.equal(q.elapsed,n);
    assert.equal(q.status,"deadline");
    assert.equal(q.complete,true);
    const {steps,folded,mode,chronicleSelection:b,reused}=q.work;
    assert.equal(steps+folded,n);
    totals.steps+=steps;totals.folded+=folded;
    totals.rules+=reused||0;
    totals.modes[mode]=(totals.modes[mode]||0)+1;
    if(b?.cap){
      totals.probes++;totals.units+=b.probeUnits;
      if(b.discarded){totals.overruns++;totals.discarded+=b.probeUnits}
    }
  }
  return totals;
}
function trial(panel,policy){
  const rows=[],now=process.hrtime.bigint;
  const start=now(),plan=prepare(panel.devices,policy),loaded=now();
  let first;
  panel.run((s,n)=>{
    const q=plan.run(s,n);
    first??=now();
    rows.push(q);
    return q.states;
  });
  const end=now();
  const totals=compare(rows,panel);
  const stats=plan.info?.().selector;
  if(stats){
    assert.equal(stats.probeUnits,totals.units);
    assert.equal(stats.discardedUnits,totals.discarded);
  }
  const elapsed=Number(end-start),build=Number(loaded-start),initial=Number(first-start);
  return {totals,elapsed,build,initial,probe:stats?.probeNs||0,discarded:stats?.discardedNs||0};
}
const orders=xs=>xs.length?xs.flatMap(x=>orders(xs.filter(y=>y!==x)).map(z=>[x,...z])):[[]];
const design=orders(policies);
function summarize(rows){
  const median=a=>{
    a.sort((x,y)=>x-y);
    return (a[a.length/2-1]+a[a.length/2])/2;
  };
  const results={};
  for(const k of policies){
    const ns=rows.map(r=>r[k].elapsed);
    results[k]={medianNs:median(ns.slice()),p95Ns:ns.slice().sort((a,b)=>a-b)[Math.ceil(.95*ns.length)-1],
      firstNs:median(rows.map(r=>r[k].initial)),buildNs:median(rows.map(r=>r[k].build)),
      pairedAutoRatio:median(rows.map(r=>r.auto.elapsed/r[k].elapsed)),
      wins:rows.filter(r=>r.auto.elapsed>r[k].elapsed).length};
  }
  return results;
}
function validate(rows,n){
  assert.equal(rows.length,n);
  rows.forEach((row,i)=>{
    assert.deepEqual(Object.keys(row),design[i%design.length]);
    for(const x of Object.values(row)){
      assert.deepEqual(Object.keys(x),["elapsed","build","initial","probe","discarded"]);
      assert(Object.values(x).every(v=>Number.isSafeInteger(v)&&v>=0));
      assert(x.build>0&&x.initial>=x.build&&x.elapsed>=x.initial);
      assert(x.probe>=x.discarded&&x.probe<=x.elapsed-x.build);
    }
  });
}
function main(check,file){
  const saved=check==="check"?JSON.parse(fs.readFileSync(file,"utf8")):null;
  const n=saved?saved.repetitions:Number(check||24);
  assert(Number.isSafeInteger(n)&&n>=24&&n%24===0&&n<=240);
  const data={repetitions:n,node:process.version,model:os.cpus()[0].model,panels:{}};
  for(const panel of panels()){
    const {name}=panel,work={},rows=[];
    for(const policy of policies)work[policy]=trial(panel,policy).totals;
    if(saved){
      assert.deepEqual(saved.panels[name].work,work);
      rows.push(...saved.panels[name].rows);
    }else{
      for(let i=-4;i<n;i++){
        const row={};
        for(const policy of design[(i+design.length)%design.length]){
          const {totals,...times}=trial(panel,policy);
          assert.deepEqual(totals,work[policy]);
          row[policy]=times;
        }
        if(i>=0)rows.push(row);
      }
    }
    validate(rows,n);
    const summary=summarize(rows);
    if(saved)assert.deepEqual(saved.panels[name].summary,summary);
    data.panels[name]={work,summary,rows};
  }
  if(saved){
    assert.deepEqual(Object.keys(saved.panels),Object.keys(data.panels));
    console.log(JSON.stringify({panels:Object.keys(data.panels),repetitions:n}));
  }else console.log(JSON.stringify(data));
}
if(require.main===module)main(process.argv[2],process.argv[3]);
module.exports={nested,arrival,panels,trial,summarize,validate};
