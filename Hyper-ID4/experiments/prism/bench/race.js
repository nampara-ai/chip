"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {hash,host,stats}=require("../../weave/bench/race.js");
const Relay=require("../../relay/web/relay.js");
const Prism=require("../web/prism.js");
const methods=["relay","auto","prism","noErase","noSymmetry","noSplit"];
const ablations={prism:{},noErase:{erase:false},noSymmetry:{symmetry:false},noSplit:{split:false}};
const tracks=["window","erase","translate","rotate","clock"];
const families=["independent","feedback"];
const natural=x=>Number.isSafeInteger(x)&&x>=0;
const by=(a,f)=>Object.fromEntries(a.map(k=>[k,f(k)]));
const sum=(a,f)=>a.reduce((s,v)=>s+f(v),0);
const read=f=>JSON.parse(fs.readFileSync(f));
const total=24;
function schedule(cases){
  const result=[];
  for(let t=-1;t<6;t++){
    const order=cases.map(({id},i)=>({i,tag:hash([id,t])})).sort((x,y)=>x.tag<y.tag?-1:1);
    for(const {i} of order){
      const shift=parseInt(hash(cases[i].id).slice(0,4),16)+t+6;
      for(const offset of [0,1,5,2,4,3])result.push([i,(shift+offset)%6,t]);
    }
  }
  return result;
}
function edit(g,state,i){
  const [a,p,b,q,z]=g.order,s={...state,ram:state.ram.slice()};
  if(g.track==="erase"){
    s.flags^=1<<(i%4);
    s.regs^=1<<((i>>2)%4);
    s.ram[z]=(s.ram[z]+1+i%15)&15;
  }else if(g.track==="translate")s.ram[i%2?b:a]^=8;
  else if(i%4===0)s.ram[a]^=1;
  else if(i%4===1)s.ram[p]=13+(s.ram[p]-12)%3;
  else if(i%4===2)s.ram[b]^=2;
  else s.ram[q]=11+(s.ram[q]-10)%5;
  return s;
}
function check(g,m,answers,inputs){
  const wide=g.track!=="window",modern=Object.hasOwn(ablations,m)||m==="prismAuto";
  assert.equal(answers.length,total);
  const fields=["dense","partial","steps","built","reused","suffix","probes","profiles","components","erased","rank"];
  const work=by(fields,()=>0);
  for(let i=0;i<total;i++){
    const {states,counts,hits,elapsed,work:w}=answers[i];
    assert.deepEqual(inputs[i],g.frames[i].input);
    assert.deepEqual(hits,[0n]);
    for(const x of [elapsed,w.rounds,w.partial,w.steps,w.folded,...counts])
      assert(wide?typeof x==="bigint"&&x>=0n:natural(x));
    assert.deepEqual({states,hits:hits.map(String),counts:counts.map(String),elapsed:String(elapsed),
      rounds:String(w.rounds),partial:String(w.partial)},g.frames[i].expected);
    assert.equal(elapsed,w.steps+w.folded);
    work.steps+=Number(w.steps);
    work.partial+=Number(w.partial>0);
    if(w.mode==="dense"){
      assert(m==="auto"||m==="prismAuto");
      assert.equal(w.steps,elapsed);
      work.dense++;
    }else if(modern){
      assert.equal(w.mode,"prism");
      for(const key of ["built","reused","suffix","profiles","components","erased","rank","coupled"])assert(natural(w[key]));
      assert(w.components>0&&w.rank>=w.coupled);
      assert.equal(w.steps,w.partial);
      assert.equal(w.evicted,0);
      assert.equal(w.retained,work.built+w.built);
      assert(w.reused<=w.components);
      assert.equal(w.profiles,work.profiles+w.components-w.reused);
      assert(natural(w.probes));
      assert.equal(w.probes>0,g.track==="clock");
      assert.equal(w.periods.length,w.components);
      assert(w.periods.every(p=>natural(p)&&p>0));
      assert.equal(w.suffix,m==="noErase"?0:2-Number(g.id.split(".")[1])%2);
      if(m==="noErase")assert.equal(w.erased,0);
      else{
        const size=m==="noSymmetry"?16:8;
        const periods=m==="noSplit"?[120]:g.family==="feedback"?[5,size,3*size]:[3,5,size,size];
        assert.equal(w.rank,m==="noSymmetry"?0:2);
        assert.equal(w.erased,12);
        assert.deepEqual(w.periods.toSorted((x,y)=>x-y),periods);
        assert.equal(w.rows,sum(periods,v=>v));
      }
      for(const k of ["built","reused","suffix","probes"])work[k]+=w[k];
      for(const k of ["profiles","components","erased","rank"])work[k]=Math.max(work[k],w[k]);
    }else{
      assert.equal(w.mode,"steward");
      assert(natural(w.built));
      work.built+=w.built;
    }
  }
  return work;
}
function run(g,m,timed){
  const {devices,wires}=structuredClone(g.board);
  for(const d of devices)d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const modern=Object.hasOwn(ablations,m)||m==="prismAuto";
  const engine=modern?Prism:Relay;
  const policy=m==="prismAuto"||m==="auto"?"auto":modern?"prism":"steward";
  const options={uses:total,...ablations[m]};
  const answers=Array(total),inputs=Array(total);
  const method=g.track==="clock"?"runBig":g.track==="window"?"measure":"measureBig";
  const target=method==="measure"?Number(g.target):BigInt(g.target);
  const budgets=Array.from({length:total},(_,i)=>method==="runBig"?target+BigInt(7*i):target);
  let state=structuredClone(g.start),first;
  const t=timed?process.hrtime.bigint():0n;
  const plan=engine.compile(devices,wires,policy,options);
  const setup=timed?process.hrtime.bigint():0n;
  for(let i=0;i<total;i++){
    const s=inputs[i]=edit(g,state,i);
    const q=answers[i]=plan[method]([s],budgets[i]);
    state=g.track==="clock"?s:q.states[0];
    if(i===0&&timed)first=process.hrtime.bigint();
  }
  const ns=timed?[setup,first,process.hrtime.bigint()].map(x=>Number(x-t)):[];
  const work=check(g,m,answers,inputs);
  return {digest:hash([m,g.id,inputs,answers]),ns,work,answers,inputs};
}
function collect(panel,timed){
  const {cases}=panel,rows=[],proof=Array(cases.length*6).fill(null);
  const machine=timed?host():null;
  for(const [i,j,t] of schedule(cases)){
    const pos=6*i+j;
    let ns=[1,3,10].map(x=>x*(j+1)*(t+2));
    if(timed||!proof[pos]){
      const r=run(cases[i],methods[j],timed);
      if(timed)ns=r.ns;
      proof[pos]??=r.digest;
      assert.equal(proof[pos],r.digest);
    }
    rows.push([i,j,t,...ns]);
  }
  const data={machine,methods,inputs:hash(panel),ids:cases.map(g=>g.id),rows,proof:hash(proof)};
  return {digest:hash(data),data};
}
function audit(panel,ledger,timed){
  const {data}=ledger;
  assert.equal(ledger.digest,hash(data));
  assert.equal(data.inputs,hash(panel));
  assert.deepEqual(data.methods,methods);
  assert.deepEqual(data.ids,panel.cases.map(g=>g.id));
  assert.match(data.proof,/^[0-9a-f]{64}$/);
  if(timed){
    assert.equal(data.machine.omp,"1");
    assert.match(data.machine.pin,/^[0-9]+$/);
  }else assert.equal(data.machine,null);
  const scheduleRows=schedule(panel.cases);
  assert.equal(data.rows.length,scheduleRows.length);
  for(const [k,row] of data.rows.entries()){
    assert.deepEqual(row.slice(0,3),scheduleRows[k]);
    assert(row.length===6&&row.slice(3).every(natural));
    assert(0<row[3]&&row[3]<row[4]&&row[4]<row[5]);
  }
}
function replay(cases,data){
  let faults=0;
  const signatures=[];
  const work=cases.map((g,i)=>by(methods,m=>{
    const r=run(g,m,false);
    signatures.push(r.digest);
    const edits=[
      q=>q.states[0].ram[4]^=1,q=>q.states[0].pc^=1,q=>q.states[0].flags^=1,q=>q.states[0].regs^=1,
      q=>q.counts[0]++,q=>q.hits[0]^=1n,q=>q.elapsed++,q=>q.work.steps++,q=>q.work.rounds++,
      q=>q.work.partial++,q=>q.work.mode="incorrect"
    ];
    if(Object.hasOwn(ablations,m))edits.push(
      q=>q.work.suffix++,q=>q.work.periods[0]=0,q=>q.work.probes=-1,q=>q.work.coupled=q.work.rank+1,
      q=>q.work.profiles++,q=>q.work.reused++,q=>q.work.built++
    );
    if(g.track==="clock")for(const mutate of edits){
      const clone=structuredClone(r.answers);
      mutate(clone.at(-1));
      assert.throws(()=>check(g,m,clone,r.inputs),assert.AssertionError);
      faults++;
    }
    return r.work;
  }));
  assert.equal(data.proof,hash(signatures));
  const control=cases.map(g=>{
    const a=run(g,"prismAuto",false),b=run(g,"prismAuto",false);
    assert.equal(a.digest,b.digest);
    return a.work;
  });
  return {work,faults,control};
}
const windows={setup:r=>r[3],cold:r=>r[4],reuse:r=>r[5]-r[4],total:r=>r[5]};
function summarize(panel,ledger,timed){
  audit(panel,ledger,timed);
  const {data}=ledger,{cases}=panel;
  const {work,faults,control}=replay(cases,data);
  const edits=[d=>d.rows.pop(),d=>d.rows.reverse(),d=>d.ids.pop(),d=>d.inputs="",d=>d.proof="invalid",
    d=>d.rows[0][4]=d.rows[0][3],d=>d.rows[0][5]=1.5,d=>d.rows[0][3]=-1,d=>d.methods.reverse()];
  for(const mutate of edits){
    const d=structuredClone(data);
    mutate(d);
    assert.throws(()=>audit(panel,{data:d,digest:hash(d)},timed),assert.AssertionError);
  }
  const bad=structuredClone(ledger);
  bad.data.rows[0][5]++;
  assert.throws(()=>audit(panel,bad,timed),assert.AssertionError);
  const times=cases.map((g,i)=>by(methods,m=>{
    const rows=data.rows.filter(r=>r[0]===i&&r[1]===methods.indexOf(m)&&r[2]>=0);
    assert.equal(rows.length,6);
    return by(Object.keys(windows),k=>rows.map(windows[k]));
  }));
  const groups=by(["all",...families,...tracks],name=>{
    const ids=cases.flatMap((g,i)=>name==="all"||g.family===name||g.track===name?[i]:[]);
    const charge=by(methods,m=>by(Object.keys(work[0][m]),k=>sum(ids,i=>work[i][m][k])));
    const stages=by(Object.keys(windows),k=>{
      const ns=by(methods,m=>sum(ids,i=>stats(times[i][m][k]).median));
      const comparison=by(methods,m=>{
        const ratios=ids.map(i=>stats(times[i][m][k].map((v,j)=>v/times[i].prism[k][j])).median);
        return {speedup:ns[m]/ns.prism,paired:stats(ratios),wins:ratios.filter(x=>x>1).length};
      });
      return {ns,comparison};
    });
    const prismAuto=by(Object.keys(control[0]),k=>sum(ids,i=>control[i][k]));
    return {episodes:ids.length,work:charge,prismAuto,...stages};
  });
  return {digest:ledger.digest,machine:data.machine,roms:panel.roms,reference:panel.stats,
    faults:faults+edits.length+1,calls:data.rows.length*total,work,control,groups};
}
if(require.main===module){
  const [task,source,file]=process.argv.slice(2),panel=read(source);
  assert.equal(panel.cases.length,40);
  assert.equal(new Set(panel.cases.map(g=>g.id)).size,40);
  assert.equal(new Set(panel.roms).size,8);
  if(task==="measure")console.log(JSON.stringify(collect(panel,true)));
  else if(task==="verify")console.log(JSON.stringify(summarize(panel,read(file),true)));
  else if(task==="dev"){
    const ledger=collect(panel,false),summary=summarize(panel,ledger,false);
    const all=summary.groups.all;
    assert.deepEqual(Object.values(all.total.ns),methods.map((m,j)=>40*45*(j+1)));
    assert.equal(all.reuse.comparison.noSplit.speedup,2);
    console.log(JSON.stringify({ledger,summary}));
  }else throw Error("unknown command");
}
module.exports={run,methods};
