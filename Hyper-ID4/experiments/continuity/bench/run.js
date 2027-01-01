"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const {hash,host}=require("../../weave/bench/race.js");
const Prism=require("../../prism/web/prism.js");
const Continuity=require("../web/continuity.js");
const engines=[Prism,Continuity],methods=["prism","continuity"];
const read=file=>JSON.parse(fs.readFileSync(file));
const natural=v=>Number.isSafeInteger(v)&&v>=0;
function schedule(cases){
  const list=[];
  for(let k=-1;k<6;k++){
    const order=cases.map((g,i)=>[hash([k,g.id]),i]).sort(([x],[y])=>x<y?-1:1);
    for(const [,i] of order){
      const first=(parseInt(hash(cases[i].id).slice(0,4),16)+k+2)%2;
      list.push([k,i,first],[k,i,1-first]);
    }
  }
  return list;
}
function edit(g,s,i){
  const r={...s,ram:s.ram.slice()};
  const [a,p,b,q,z]=g.order;
  if(g.family==="mutual")r.ram[g.order[i%2]]^=1<<((i>>1)%4);
  else if(g.track==="erase"){
    r.flags^=1<<(i%4);
    r.regs^=1<<((i>>2)%4);
    r.ram[z]=(r.ram[z]+1+i%15)&15;
  }else if(g.track==="translate")r.ram[i%2?b:a]^=8;
  else if(i%4===0)r.ram[a]^=1;
  else if(i%4===1)r.ram[p]=13+(r.ram[p]-12)%3;
  else if(i%4===2)r.ram[b]^=2;
  else r.ram[q]=11+(r.ram[q]-10)%5;
  return r;
}
function receipt(q,f,m){
  const {elapsed,counts,hits,states,work}=q;
  const {rounds,partial,steps,folded,mode}=work;
  if(m===1)assert.equal(q.complete,true);
  assert.equal(typeof mode,"string");
  assert(mode.length);
  assert.equal(hits.length,1);
  assert.equal(typeof hits[0],"bigint");
  for(const n of [elapsed,...counts,rounds,partial,steps,folded])
    assert(f.method.endsWith("Big")?typeof n==="bigint"&&n>=0n:natural(n));
  assert.equal(steps+folded,elapsed);
  const value={elapsed:String(elapsed),counts:counts.map(String),hits:hits.map(String),states,
    rounds:String(rounds),partial:String(partial)};
  assert.deepEqual(value,f.expected);
  return value;
}
function challenge(q,f,m){
  const damage=[
    r=>r.states[0].pc^=1,r=>r.states[0].flags^=1,r=>r.states[0].regs^=1,r=>r.states[0].ram[11]^=1,
    r=>r.hits[0]^=1n,r=>r.counts[0]++,r=>r.elapsed++,r=>r.work.partial++,r=>r.work.rounds++,
    r=>r.work.steps++,r=>r.work.folded++,r=>r.work.mode=""
  ];
  if(m===1)damage.push(r=>r.complete=false);
  for(const fault of damage){
    const changed=structuredClone(q);
    fault(changed);
    assert.throws(()=>receipt(changed,f,m),assert.AssertionError);
  }
  return damage.length;
}
function run(g,m,timed,controls){
  const {devices,wires}=structuredClone(g.board);
  for(const d of devices)d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const jobs=g.frames.map(f=>[f.method,f.method.endsWith("Big")?BigInt(f.budget):Number(f.budget)]);
  const inputs=Array(24),answers=Array(24),advance=!["clock","ordinary"].includes(g.track);
  const engine=engines[m];
  let current=structuredClone(g.start),first;
  const start=timed?process.hrtime.bigint():0n;
  const p=engine.compile(devices,wires,"auto",{uses:24});
  const setup=timed?process.hrtime.bigint():0n;
  for(let j=0;j<24;j++){
    const s=inputs[j]=edit(g,current,j);
    const q=answers[j]=p[jobs[j][0]]([s],jobs[j][1]);
    current=advance?q.states[0]:s;
    if(!j&&timed)first=process.hrtime.bigint();
  }
  const end=timed?process.hrtime.bigint():0n;
  const times=timed?[setup,first,end].map(t=>Number(t-start)):null;
  const values=answers.map((q,j)=>{
    assert.deepEqual(inputs[j],g.frames[j].input);
    return receipt(q,g.frames[j],m);
  });
  const charges=answers.map(q=>[q.work.mode,String(q.work.steps)]);
  const detected=controls?challenge(answers[23],g.frames[23],m):0;
  return {proof:{answer:hash(values),charges},times,detected};
}
function experiment(panel,task,source){
  assert(["dev","measure","verify"].includes(task));
  const {cases}=panel;
  assert.equal(cases.length,56);
  const ids=cases.map(g=>g.id);
  assert.equal(new Set(ids).size,56);
  const timed=task==="measure";
  const machine=timed?host():task==="verify"?source.data.machine:null;
  const rows=[],proof=Array(cases.length*2).fill(null);
  let detected=0;
  for(const [k,i,m] of schedule(cases)){
    const at=2*i+m;
    let times;
    if(timed||proof[at]===null){
      const r=run(cases[i],m,timed,!timed);
      proof[at]??=r.proof;
      assert.deepEqual(r.proof,proof[at]);
      detected+=r.detected;
      times=r.times;
    }
    if(task==="verify")times=source.data.rows[rows.length].slice(3);
    if(task==="dev")times=[1,4,15].map(x=>x*(m+1)*(k+2));
    assert(times.length===3&&times.every(natural)&&0<times[0]&&times[0]<times[1]&&times[1]<times[2]);
    rows.push([k,i,m,...times]);
  }
  for(let i=0;i<cases.length;i++)assert.equal(proof[2*i].answer,proof[2*i+1].answer);
  const data={machine,ids,methods,inputs:hash(panel),proof,rows};
  const result={digest:hash(data),data};
  if(!timed)assert.equal(detected,1400);
  if(source)assert.deepEqual(result,source);
  return result;
}
const [task,input,ledger]=process.argv.slice(2);
const result=experiment(read(input),task,ledger?read(ledger):null);
if(task!=="verify")console.log(JSON.stringify(result));
else console.log("Matched 112 plans and detected 1400 altered replies");
