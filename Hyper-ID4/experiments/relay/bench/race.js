"use strict";
const assert=require("node:assert/strict");
const {host,hash,edit,stats}=require("../../weave/bench/race.js");
const {read,schedule}=require("../../steward/bench/race.js");
const baseline=require("../../steward/bench/burst.json");
const Steward=require("../../steward/web/steward.js");
const Relay=require("../web/relay.js");
const choices=["scalar","steward","auto","prior"];
const by=(items,f)=>Object.fromEntries(items.map(k=>[k,f(k)]));
const sum=(a,f)=>a.reduce((n,x)=>n+f(x),0);
function validate(g,m,inputs,answers){
  let path="";
  assert.equal(answers.length,g.frames.length);
  for(const [i,q] of answers.entries()){
    const {states,elapsed,hits,counts,work:w}=q;
    assert.deepEqual(inputs[i],g.frames[i].input);
    assert.deepEqual(hits,[0n]);
    assert.deepEqual({states,elapsed,counts,hits:hits.map(String),rounds:w.rounds,partial:w.partial},g.frames[i].expected);
    assert.equal(elapsed,w.steps+w.folded);
    assert(["dense","steward"].includes(w.mode));
    assert.equal(w.selection.mode,w.mode);
    assert.equal(w.selection.dense,w.mode==="dense");
    assert([w.steps,w.folded].every(x=>Number.isSafeInteger(x)&&x>=0));
    if(w.mode==="dense")assert.equal(w.steps,elapsed);
    if(m==="scalar")assert.equal(w.mode,"dense");
    if(m==="steward")assert.equal(w.mode,"steward");
    path+=w.mode==="dense"?"s":"c";
  }
  return path;
}
function run(g,m,timed){
  const {devices,wires}=structuredClone(g.board);
  for(const d of devices)d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const engine=m==="auto"?Relay:Steward,mode=m==="prior"?"auto":m;
  const options={uses:g.uses},answers=Array(g.uses),inputs=Array(g.uses);
  let state=structuredClone(g.start);
  const t=timed?process.hrtime.bigint():0n;
  const plan=engine.compile(devices,wires,mode,options);
  for(let i=0;i<g.uses;i++){
    const s=inputs[i]=edit(g,i,state,inputs);
    const r=answers[i]=plan.measure([s],g.target);
    state=r.states[0];
  }
  const elapsed=timed?Number(process.hrtime.bigint()-t):null;
  const path=validate(g,m,inputs,answers);
  return {elapsed,path,digest:hash([g.id,mode,path,inputs,answers]),answers,inputs};
}
function collect(set,timed){
  const machine=timed?host():null,rows=[],proof=Array(set.length*4).fill(null);
  for(const [i,j,t] of schedule(set)){
    const k=i*4+j;
    let ns=(j+1)*(t+2);
    if(timed||!proof[k]){
      const {digest,elapsed}=run(set[i],choices[j],timed);
      if(timed)ns=elapsed;
      proof[k]??=digest;
      assert.equal(proof[k],digest);
    }
    rows.push([i,j,t,ns]);
  }
  const data={machine,choices,inputs:hash(set),ids:set.map(g=>g.id),rows,trace:hash(proof)};
  return {digest:hash(data),data};
}
function audit(set,ledger,timed){
  const d=ledger.data;
  assert.equal(ledger.digest,hash(d));
  assert.deepEqual(d.choices,choices);
  assert.deepEqual(d.ids,set.map(g=>g.id));
  assert.equal(d.inputs,hash(set));
  if(timed){
    assert.equal(d.machine.omp,"1");
    assert.match(d.machine.pin,/^[0-9]+$/);
  }else assert.equal(d.machine,null);
  const list=schedule(set);
  assert.equal(d.rows.length,list.length);
  for(const [k,r] of d.rows.entries()){
    assert.deepEqual(r.slice(0,3),list[k]);
    assert(r.length===4&&Number.isSafeInteger(r[3])&&r[3]>0);
  }
}
function replay(set,d){
  const proof=[];
  let faults=0;
  const paths=set.map((g,i)=>by(choices,m=>{
    const {digest,path,answers,inputs}=run(g,m,false);
    proof.push(digest);
    if(d.inputs===baseline.data.inputs&&m!=="auto"){
      const j=m==="prior"?2:choices.indexOf(m);
      assert.equal(digest,baseline.data.commits[4*i+j]);
    }
    if(i%10===9)for(const corrupt of [
      r=>r.states[0].ram[3]^=1,r=>r.states[0].flags^=1,r=>r.states[0].pc^=1,r=>r.states[0].regs^=1,
      r=>r.elapsed++,r=>r.hits[0]^=1n,r=>r.counts[0]++,r=>r.work.partial++,r=>r.work.rounds++,r=>r.work.steps++,
      r=>r.work.selection.dense=!r.work.selection.dense
    ]){
      const damaged=structuredClone(answers);
      corrupt(damaged.at(-1));
      assert.throws(()=>validate(g,m,inputs,damaged),assert.AssertionError);
      faults++;
    }
    return path;
  }));
  assert.equal(hash(proof),d.trace);
  return {paths,faults};
}
function summarize(set,data,paths){
  const series=set.map((_,i)=>by(choices,m=>data.rows.filter(
    r=>r[0]===i&&r[1]===choices.indexOf(m)&&r[2]>=0).map(r=>r[3])));
  const costs=series.map(r=>by(choices,m=>stats(r[m]).median));
  function group(ids){
    const ns=by(choices,m=>sum(ids,i=>costs[i][m]));
    const base=i=>Math.min(costs[i].scalar,costs[i].steward);
    const best=sum(ids,base);
    const compare=by(["auto","prior"],m=>{
      const winner=i=>costs[i].scalar<=costs[i].steward?"scalar":"steward";
      const ratios=ids.map(i=>stats(series[i][m].map((x,t)=>x/series[i][winner(i)][t])).median);
      const path=ids.map(i=>paths[i][m]);
      const right=ids.filter(i=>paths[i][m][0]===(winner(i)==="scalar"?"s":"c")).length;
      return {relative:ns[m]/best,excess:ns[m]-best,positive:sum(ids,i=>Math.max(0,costs[i][m]-base(i))),
        paired:stats(ratios),wins:ratios.filter(x=>x<1).length,firstCorrect:right,
        mixed:path.filter(p=>p.includes("s")&&p.includes("c")).length,dense:path.join("").split("s").length-1};
    });
    const matched=ids.map(i=>stats(series[i].prior.map((x,t)=>x/series[i].auto[t])).median);
    const direct={speedup:ns.prior/ns.auto,paired:stats(matched),wins:matched.filter(x=>x>1).length};
    return {episodes:ids.length,requests:sum(ids,i=>set[i].uses),best,ns,compare,direct};
  }
  const panel={all:group(set.map((_,i)=>i))};
  for(const horizon of [1,8,64,512,4096])for(const count of [1,16]){
    const ids=set.flatMap((g,i)=>g.target===horizon&&g.uses===count?[i]:[]);
    assert.equal(ids.length,8);
    panel[horizon+"."+count]=group(ids);
  }
  return panel;
}
function report(set,ledger,timed){
  audit(set,ledger,timed);
  const {data}=ledger,{paths,faults}=replay(set,data);
  const changes=[d=>d.rows.pop(),d=>d.rows[0][3]=0,d=>d.rows.reverse(),d=>d.ids.pop(),d=>d.inputs="bad"];
  for(const corrupt of changes){
    const d=structuredClone(data);
    corrupt(d);
    assert.throws(()=>audit(set,{data:d,digest:hash(d)},timed),assert.AssertionError);
  }
  return {digest:ledger.digest,calls:sum(set,g=>g.uses)*4*9,paths,panel:summarize(set,data,paths),
    faults:faults+changes.length};
}
const [action,source,file]=process.argv.slice(2),set=read(source);
assert.equal(set.length,80);
assert.equal(new Set(set.map(g=>hash(g.board.devices[0].rom))).size,8);
if(action==="measure")console.log(JSON.stringify(collect(set,true)));
else if(action==="verify")console.log(JSON.stringify(report(set,read(file),true)));
else if(action==="dev"){
  const ledger=collect(set,false),result=report(set,ledger,false);
  assert.equal(result.panel.all.best,440);
  assert.equal(result.panel.all.compare.auto.relative,3);
  assert.equal(result.panel.all.compare.auto.positive,880);
  assert.equal(result.panel.all.direct.speedup,4/3);
  console.log(JSON.stringify({ledger,result}));
}else throw Error("action");
