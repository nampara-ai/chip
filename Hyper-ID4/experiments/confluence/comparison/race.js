"use strict";
const fs=require("node:fs");
const os=require("node:os");
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {execFileSync}=require("node:child_process");
const Context=require("../../context/web/context.js");
const Confluence=require("../web/confluence.js");
const canonical=(_,x)=>x&&typeof x==="object"&&!Array.isArray(x)?
  Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x;
const hash=x=>createHash("sha256").update(JSON.stringify(x,canonical)).digest("hex");
const clean=x=>JSON.parse(JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v):v));
const natural=x=>Number.isSafeInteger(x)&&x>=0;
const methods=g=>g.family==="control"?["confluence"]:["confluence","context"];
const key=(g,m)=>g.id+"/"+m;
const rounds=6;
function load(){
  const cases=JSON.parse(execFileSync("python3",["-B",__dirname+"/../../quotient/bench/inputs.py"]));
  assert.equal(cases.length,20);
  assert.equal(new Set(cases.map(g=>hash(g.board.devices[0].rom))).size,cases.length);
  const shared=cases.filter(g=>g.family!=="control");
  assert.equal(shared.length,16);
  return shared;
}
function materialize(g){
  const {devices,wires}=structuredClone(g.board);
  for(const d of devices)d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const requests=g.queries.map(q=>({
    input:[structuredClone(q.state)],n:q.kind.endsWith("Big")?BigInt(q.target):Number(q.target),kind:q.kind
  }));
  return {devices,wires,requests};
}
function preflight(cases){
  for(const g of cases)if(g.family==="control"){
    const {devices,wires,requests}=materialize(g);
    for(const i of [0,6]){
      const p=Context.compile(devices,wires,"context");
      assert.throws(()=>p.certificate(requests[i].input),e=>e instanceof Context.Refusal&&e.message==="handoff budget");
    }
  }
}
function host(){
  const m=fs.readFileSync("/proc/self/status","utf8").match(/Cpus_allowed_list:\s*(\d+)\s*$/m);
  assert(m&&process.env.OMP_NUM_THREADS==="1");
  return {cpu:os.cpus()[0].model,pin:m[1],node:process.version,linux:os.release(),omp:"1"};
}
function schedule(cases){
  const list=[];
  for(let trial=-1;trial<rounds;trial++){
    const keys=cases.map(g=>({g,index:hash([g.id,trial])})).sort((a,b)=>a.index<b.index?-1:1);
    for(const {g} of keys){
      const order=methods(g);
      if((trial+parseInt(hash(g.id)[0],16))&1)order.reverse();
      for(const m of order)list.push({g,m,trial});
    }
  }
  return list;
}
function check(q,r,m){
  const w=r.work,wide=q.kind.endsWith("Big"),integer=x=>wide?typeof x==="bigint"&&x>=0n:natural(x);
  assert.equal(w.mode,m);
  assert.equal(w.method,m);
  assert([r.elapsed,...r.counts,w.rounds,w.partial,w.steps,w.folded].every(integer));
  assert(r.hits.every(v=>typeof v==="bigint"&&v>=0n));
  assert.equal(w.steps+w.folded,r.elapsed);
  const got={states:r.states,counts:r.counts.map(String),hits:r.hits.map(String),
    elapsed:String(r.elapsed),rounds:String(w.rounds),partial:String(w.partial)};
  assert.deepEqual(got,q.expected);
  return {endpoint:hash(got),steps:String(w.steps),folded:String(w.folded),work:hash(clean(w))};
}
function shape(info,m){
  const {builds,reuses,stages,rows}=info;
  assert.equal(info.method,m);
  assert([builds,reuses,stages,rows].every(natural));
  assert.equal(stages,16);
  if(m==="context"){
    assert(natural(info.nodes)&&natural(info.contexts));
    return {stages,rows,builds,reuses,nodes:info.nodes,contexts:info.contexts};
  }
  assert(natural(info.branches)&&natural(info.intervals)&&natural(info.classes)&&natural(info.points));
  assert(typeof info.peak==="bigint"&&info.peak>0n);
  return {stages,rows,builds,reuses,branches:info.branches,classes:info.classes,
    intervals:info.intervals,points:info.points,peak:String(info.peak)};
}
function run(g,m,timed,trace=false){
  const {devices,wires,requests}=materialize(g),n=requests.length;
  const engine=m==="context"?Context:Confluence;
  const answers=Array(n),clocks=Array(n+2),states=[];
  assert(!timed||!trace);
  if(timed)clocks[0]=process.hrtime.bigint();
  const p=engine.compile(devices,wires,m);
  if(timed)clocks[1]=process.hrtime.bigint();
  for(let j=0;j<n;j++){
    const q=requests[j];
    answers[j]=p[q.kind](q.input,q.n);
    if(timed)clocks[j+2]=process.hrtime.bigint();
    if(trace){
      const v=shape(p.info(),m);
      assert.equal(m==="context"?v.contexts:Number(v.peak),g.widths[j===5?1:j===6||j===7?2:0]);
      states.push(v);
    }
  }
  const ns=timed?clocks.map(t=>Number(t-clocks[0])):Array.from({length:n+2},(_,i)=>i);
  const body={final:shape(p.info(),m),answers:answers.map((a,j)=>check(g.queries[j],a,m))};
  assert.deepEqual(clean({devices,wires}),g.board);
  requests.forEach(({input},j)=>assert.deepEqual(input,[g.queries[j].state]));
  return {body,ns,states};
}
function collect(cases,timed){
  const machine=timed?host():{cpu:"synthetic",omp:"1",pin:"0"};
  const plans={},rows=[];
  preflight(cases);
  for(const {g,m,trial} of schedule(cases)){
    const k=key(g,m),prior=plans[k];
    const {body,ns}=timed||!prior?run(g,m,timed):{body:prior,ns:Array.from({length:g.queries.length+2},(_,i)=>i)};
    if(prior)assert.deepEqual(body,prior);else plans[k]=body;
    rows.push({id:g.id,method:m,trial,ns,digest:hash(body)});
  }
  const data={machine,inputs:hash(cases),plans,rows};
  return {data,digest:hash(data)};
}
function inspect(g,m,trial,row,body){
  assert.deepEqual([g.id,m,trial],[row.id,row.method,row.trial]);
  assert.equal(row.digest,hash(body));
  assert.equal(row.ns.length,g.queries.length+2);
  assert.equal(row.ns[0],0);
  for(let j=1;j<row.ns.length;j++)assert(natural(row.ns[j])&&row.ns[j]>row.ns[j-1]);
  assert.equal(body.answers.length,g.queries.length);
  assert.equal(body.final.stages,16);
  assert(natural(body.final.rows)&&body.final.rows>0);
  for(const [i,q] of g.queries.entries()){
    const a=body.answers[i],e=q.expected;
    const digest=hash({states:e.states,counts:e.counts,hits:e.hits,elapsed:e.elapsed,rounds:e.rounds,partial:e.partial});
    assert.equal(a.endpoint,digest);
    assert.match(a.work,/^[a-f0-9]{64}$/);
    for(const v of [a.steps,a.folded])assert.match(v,/^(0|[1-9][0-9]*)$/);
    assert.equal(BigInt(a.steps)+BigInt(a.folded),BigInt(e.elapsed));
  }
}
function audit(cases,ledger){
  const {data,digest}=ledger;
  assert.equal(hash(data),digest);
  assert.equal(hash(cases),data.inputs);
  assert.equal(data.machine.omp,"1");
  assert.match(data.machine.pin,/^[0-9]+$/);
  const keys=cases.flatMap(g=>methods(g).map(m=>key(g,m)));
  assert.deepEqual(Object.keys(data.plans).sort(),keys.sort());
  const list=schedule(cases);
  assert.equal(list.length,data.rows.length);
  for(const [i,{g,m,trial}] of list.entries())inspect(g,m,trial,data.rows[i],data.plans[key(g,m)]);
}
function replay(cases,ledger){
  audit(cases,ledger);
  preflight(cases);
  const proof={};
  let calls=0;
  for(const g of cases)for(const m of methods(g)){
    const k=key(g,m),{body,states}=run(g,m,false,true);
    assert.deepEqual(body,ledger.data.plans[k]);
    calls+=body.answers.length;
    proof[k]={calls:states};
  }
  return {calls,inputs:hash(cases),output:hash(ledger.data.plans),proof};
}
function damage(cases,ledger){
  let count=0;
  function reject(f){assert.throws(f,assert.AssertionError);count++}
  for(const g of [cases.at(0),cases.at(-1)])for(const m of methods(g)){
    const original=ledger.data.rows.find(row=>row.id===g.id&&row.method===m&&row.trial===1);
    function edit(f){
      const row=structuredClone(original),body=structuredClone(ledger.data.plans[key(g,m)]);
      f(row,body);
      row.digest=hash(body);
      reject(()=>inspect(g,m,1,row,body));
    }
    edit(r=>r.trial=0);
    edit(r=>r.id="bad");
    edit(r=>r.method="other");
    edit(r=>r.ns[0]=1);
    edit(r=>r.ns[1]=-1);
    edit(r=>r.ns[2]=r.ns[1]);
    edit(r=>r.ns.pop());
    edit((r,b)=>b.final.rows=0);
    edit((r,b)=>b.answers.pop());
    edit((r,b)=>b.answers[2].endpoint="changed");
    edit((r,b)=>b.answers[0].steps="1"+b.answers[0].steps);
    edit((r,b)=>b.answers[0].folded="1"+b.answers[0].folded);
    edit((r,b)=>b.answers[3].work="broken");
  }
  function corrupt(f,seal=true){
    const c=structuredClone(ledger);
    f(c.data);
    if(seal)c.digest=hash(c.data);
    reject(()=>audit(cases,c));
  }
  corrupt(d=>d.inputs="other");
  corrupt(d=>d.rows.pop());
  corrupt(d=>d.rows.reverse());
  corrupt(d=>d.machine.omp="2");
  corrupt(d=>d.machine.pin="0,1");
  corrupt(d=>d.rows[0].ns[1]++,false);
  corrupt(d=>d.rows[0].digest="other");
  const c=structuredClone(ledger);
  const k=key(cases[0],"confluence"),body=c.data.plans[k];
  body.answers[1].work=hash("altered");
  for(const row of c.data.rows)if(row.id===cases[0].id&&row.method==="confluence")row.digest=hash(body);
  c.digest=hash(c.data);
  audit(cases,c);
  reject(()=>replay(cases,c));
  return count;
}
function median(a){
  assert(a.length&&a.every(Number.isFinite));
  const b=a.toSorted((x,y)=>x-y);
  return (b[(b.length-1)>>1]+b[b.length>>1])/2;
}
function stats(a){
  const mid=median(a);
  return {median:mid,mad:median(a.map(x=>Math.abs(x-mid))),min:Math.min(...a),max:Math.max(...a)};
}
const terms=["total","plan","fresh","warm","rounds","ordinary","ordinaryRounds","ram","registers","warmB","restore"];
function duration(name,v){
  const i=terms.indexOf(name);
  if(name==="total")return v.at(-1);
  if(name==="fresh")return v[2];
  return v[i]-v[i-1];
}
function one(g,data){
  const samples={},paired={},counts={};
  for(const m of methods(g)){
    const offsets=data.rows.filter(r=>r.id===g.id&&r.method===m&&r.trial>=0).map(r=>r.ns);
    assert.equal(offsets.length,rounds);
    samples[m]=Object.fromEntries(terms.map(name=>[name,offsets.map(v=>duration(name,v))]));
    counts[m]=data.plans[key(g,m)].final;
  }
  if(samples.context)for(const k of terms)
    paired[k]=stats(samples.context[k].map((v,i)=>v/samples.confluence[k][i]));
  const times={};
  for(const m of methods(g))
    times[m]=Object.fromEntries(terms.map(k=>[k,stats(samples[m][k])]));
  return {times,paired,counts,epochs:g.epochs,widths:g.widths,hits:g.queries.filter(q=>BigInt(q.expected.hits[0])).length};
}
function report(cases,ledger){
  audit(cases,ledger);
  const {data}=ledger;
  const detail=Object.fromEntries(cases.map(g=>[g.id,one(g,data)]));
  function score(items){
    const records=items.map(g=>detail[g.id]),out={};
    for(const k of terms){
      const row={};
      for(const m of methods(items[0]))row[m]=records.reduce((s,a)=>s+a.times[m][k].median,0);
      if(row.context){
        row.ratio=row.context/row.confluence;
        row.paired=stats(records.map(a=>a.paired[k].median));
        row.wins=records.filter(a=>a.paired[k].median>1).length;
      }
      out[k]=row;
    }
    return out;
  }
  const families=[...new Set(cases.map(g=>g.family))];
  return {digest:ledger.digest,host:data.machine,runs:data.rows.length,
    calls:data.rows.reduce((a,b)=>a+b.ns.length-2,0),faults:damage(cases,ledger),
    common:score(cases.filter(g=>g.family!=="control")),
    families:Object.fromEntries(families.map(f=>[f,score(cases.filter(g=>g.family===f))])),detail};
}
function main(){
  const [mode,file]=process.argv.slice(2);
  const cases=load();
  if(mode==="measure")return collect(cases,true);
  if(mode==="develop"){
    const ledger=collect(cases,false),study=report(cases,ledger),check=replay(cases,ledger);
    return {cases:cases.length,calls:check.calls,faults:study.faults};
  }
  const ledger=JSON.parse(fs.readFileSync(file));
  if(mode==="verify")return report(cases,ledger);
  if(mode==="replay")return replay(cases,ledger);
  throw Error("mode");
}
console.log(JSON.stringify(main()));
