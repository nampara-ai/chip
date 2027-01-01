"use strict";
const assert=require("node:assert/strict");
const {host,hash,edit,stats}=require("../../weave/bench/race.js");
const {read,schedule}=require("./race.js");
const Weave=require("../../weave/web/weave.js");
const Steward=require("../web/steward.js");
const choices=["scalar","steward","auto","prior"];
const by=(items,f)=>Object.fromEntries(items.map(k=>[k,f(k)]));
const sum=(a,f)=>a.reduce((n,x)=>n+f(x),0);
function run(g,m,timed){
  const {devices,wires}=structuredClone(g.board);
  for(const d of devices)d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const engine=m==="prior"?Weave:Steward,mode=m==="prior"?"auto":m;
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
  let path="";
  for(const [i,q] of answers.entries()){
    const {states,elapsed,hits,counts,work:w}=q;
    assert.deepEqual(inputs[i],g.frames[i].input);
    assert.deepEqual({states,elapsed,counts,hits:hits.map(String),rounds:w.rounds,partial:w.partial},g.frames[i].expected);
    assert.equal(elapsed,w.steps+w.folded);
    assert(["dense",m==="prior"?"weave":"steward"].includes(w.mode));
    if(m==="scalar")assert.equal(w.mode,"dense");
    if(m==="steward")assert.equal(w.mode,"steward");
    path+=w.mode==="dense"?"s":"c";
  }
  return {elapsed,path,digest:hash([g.id,m,path,inputs,answers])};
}
function collect(set,timed){
  const machine=timed?host():null,rows=[],commits=Array(set.length*4).fill(null);
  for(const [i,j,t] of schedule(set)){
    const k=i*4+j;
    let ns=(j+1)*(t+2);
    if(timed||!commits[k]){
      const {digest,elapsed}=run(set[i],choices[j],timed);
      if(timed)ns=elapsed;
      commits[k]??=digest;
      assert.equal(commits[k],digest);
    }
    rows.push([i,j,t,ns]);
  }
  const data={machine,choices,inputs:hash(set),ids:set.map(g=>g.id),rows,commits};
  return {digest:hash(data),data};
}
function validate(set,ledger,timed){
  const d=ledger.data;
  assert.equal(ledger.digest,hash(d));
  assert.deepEqual(d.choices,choices);
  assert.deepEqual(d.ids,set.map(g=>g.id));
  assert.equal(d.inputs,hash(set));
  if(timed){
    assert.equal(d.machine.omp,"1");
    assert.match(d.machine.pin,/^[0-9]+$/);
  }else assert.equal(d.machine,null);
  assert.equal(d.commits.length,set.length*4);
  const list=schedule(set);
  assert.equal(d.rows.length,list.length);
  for(const [k,r] of d.rows.entries()){
    assert.deepEqual(r.slice(0,3),list[k]);
    assert(r.length===4&&Number.isSafeInteger(r[3])&&r[3]>0);
  }
}
function replay(set,data){
  return set.map((g,i)=>by(choices,m=>{
    const {digest,path}=run(g,m,false);
    assert.equal(digest,data.commits[4*i+choices.indexOf(m)]);
    return path;
  }));
}
function report(set,ledger,timed){
  validate(set,ledger,timed);
  const data=ledger.data,paths=replay(set,data);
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
    return {episodes:ids.length,requests:sum(ids,i=>set[i].uses),best,ns,compare};
  }
  const panel={all:group(set.map((_,i)=>i))};
  for(const horizon of [1,8,64,512,4096])for(const count of [1,16]){
    const ids=set.flatMap((g,i)=>g.target===horizon&&g.uses===count?[i]:[]);
    assert.equal(ids.length,8);
    panel[horizon+"."+count]=group(ids);
  }
  const faults=[d=>d.rows.pop(),d=>d.rows[0][3]=0,d=>d.rows.reverse(),d=>d.ids.pop(),d=>d.inputs="bad"];
  for(const corrupt of faults){
    const d=structuredClone(data);
    corrupt(d);
    assert.throws(()=>validate(set,{data:d,digest:hash(d)},timed),assert.AssertionError);
  }
  const broken=structuredClone(data);
  broken.commits[0]=hash("damaged");
  validate(set,{data:broken,digest:hash(broken)},timed);
  assert.throws(()=>replay(set,broken),assert.AssertionError);
  return {digest:ledger.digest,calls:sum(set,g=>g.uses)*4*9,paths,panel,faults:faults.length+1};
}
const [action,source,file]=process.argv.slice(2),set=read(source);
assert.equal(set.length,80);
if(action==="measure")console.log(JSON.stringify(collect(set,true)));
else if(action==="verify")console.log(JSON.stringify(report(set,read(file),true)));
else if(action==="dev"){
  const ledger=collect(set,false),result=report(set,ledger,false);
  assert.equal(result.panel.all.best,440);
  assert.equal(result.panel.all.compare.auto.relative,3);
  assert.equal(result.panel.all.compare.auto.positive,880);
  console.log(JSON.stringify({ledger,result}));
}else throw Error("action");
