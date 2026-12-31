"use strict";
const fs=require("node:fs");
const os=require("node:os");
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {execFileSync}=require("node:child_process");
const Quotient=require("../../quotient/web/quotient.js");
const Confluence=require("../web/confluence.js");
const methods=["quotient","memo","confluence"];
const comparators=methods.slice(0,2);
const terms=["total","plan","fresh","warm","rounds","ordinary","ordinaryRounds","ram","registers","warmB","restore"];
const clean=x=>JSON.parse(JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v):v));
const canonical=(_,x)=>x&&typeof x==="object"&&!Array.isArray(x)?
  Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x;
const hash=x=>createHash("sha256").update(JSON.stringify(x,canonical)).digest("hex");
const natural=x=>Number.isSafeInteger(x)&&x>=0;
const key=(g,m)=>g.id+"/"+m;
const rounds=6;
function load(){
  const {sets,cuts}=JSON.parse(execFileSync("python3",["-B",__dirname+"/cuts.py"]));
  const prior=JSON.parse(fs.readFileSync(__dirname+"/../../quotient/bench/ledger.json"));
  assert.equal(prior.digest,hash(prior.data));
  assert.equal(hash(sets),prior.data.inputs);
  assert.equal(sets.length,20);
  assert.equal(new Set(sets.map(g=>hash(g.board.devices[0].rom))).size,sets.length);
  assert.equal(Object.values(cuts).filter(x=>x.join).length,16);
  return sets.map(g=>({...g,oracle:cuts[g.id],parent:prior.data.plans[key(g,"quotient")].answers}));
}
function host(){
  const m=fs.readFileSync("/proc/self/status","utf8").match(/Cpus_allowed_list:\s*(\d+)\s*$/m);
  assert(m&&process.env.OMP_NUM_THREADS==="1");
  return {cpu:os.cpus()[0].model,pin:m[1],node:process.version,v8:process.versions.v8,linux:os.release(),omp:"1"};
}
function schedule(cases){
  const list=[];
  for(let trial=-1;trial<rounds;trial++){
    const keys=cases.map(g=>({g,index:hash([g.id,trial])})).sort((a,b)=>a.index<b.index?-1:1);
    for(const {g} of keys){
      const serial=(trial+parseInt(hash(g.id).slice(0,4),16)+6)%6;
      const order=[...methods];
      if(serial>=3)order.reverse();
      for(let i=0;i<3;i++)list.push({g,m:order[(serial+i)%3],trial});
    }
  }
  return list;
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
function policy(m){
  return m==="quotient"?m:"confluence";
}
function expected(g,m,i){
  const {lengths:[a,b,c],join,needed}=g.oracle;
  const parent=m==="quotient",shared=m==="confluence"&&!!join;
  const edit=shared?needed:b;
  const active=i===6||i===7;
  const first=i<5?a:parent?(i<8?b:a):a+edit;
  const live=first+(i>=6?c:0);
  return {built:[a,0,0,0,0,edit,c,0,parent?a:0][i],joined:shared&&i===5,
    restored:!parent&&i===8,retained:active?c:first,live};
}
function inspectAnswer(g,m,i,a){
  const parent=g.parent[i];
  const e=g.queries[i].expected;
  assert.equal(a.endpoint,hash(e));
  assert.equal(a.endpoint,parent.endpoint);
  assert.match(a.work,/^[a-f0-9]{64}$/);
  if(m==="quotient")assert.equal(a.work,parent.work);
  for(const v of [a.steps,a.folded])assert.match(v,/^(0|[1-9][0-9]*)$/);
  assert.equal(BigInt(a.steps)+BigInt(a.folded),BigInt(e.elapsed));
  const {built,joined,restored}=expected(g,m,i);
  assert.deepEqual([a.built,a.joined,a.restored],[built,joined,restored]);
}
function check(g,m,i,r){
  const w=r.work,q=g.queries[i],wide=q.kind.endsWith("Big"),integer=x=>wide?typeof x==="bigint"&&x>=0n:natural(x);
  assert.equal(w.mode,policy(m));
  assert.equal(w.method,policy(m));
  assert([r.elapsed,...r.counts,w.rounds,w.partial,w.steps,w.folded].every(integer));
  assert(r.hits.every(v=>typeof v==="bigint"&&v>=0n));
  assert.equal(w.steps+w.folded,r.elapsed);
  const got={states:r.states,counts:r.counts.map(String),hits:r.hits.map(String),
    elapsed:String(r.elapsed),rounds:String(w.rounds),partial:String(w.partial)};
  assert.deepEqual(got,q.expected);
  const a={endpoint:hash(got),steps:String(w.steps),folded:String(w.folded),work:hash(clean(w)),
    built:w.built,joined:m==="quotient"?false:w.joined,restored:m==="quotient"?false:w.restored};
  inspectAnswer(g,m,i,a);
  return a;
}
function shape(g,m,i,info){
  const {stages,rows,points,intervals,peak,builds,reuses,classes,branches}=info;
  assert.equal(info.method,policy(m));
  assert([stages,rows,points,intervals,builds,reuses,classes,branches].every(natural));
  assert.equal(stages,16);
  assert.equal(peak,BigInt(g.widths[i===5?1:i===6||i===7?2:0]));
  const {retained,live,joined}=expected(g,m,i);
  if(m!=="quotient"){
    assert.equal(info.retained,retained);
    assert.equal(info.live,live);
    assert.deepEqual(clean(info.join),joined?g.oracle.join:null);
  }else assert.equal(info.intervals,retained);
  return {stages,rows,points,intervals,peak:String(peak),builds,reuses,classes,branches,retained,live};
}
function run(g,m,timed=false,trace=false,keep=null){
  const {devices,wires,requests}=materialize(g),n=requests.length;
  const engine=m==="quotient"?Quotient:Confluence,route=policy(m),options=m==="memo"?{share:false}:{};
  const answers=Array(n),clocks=Array(n+2),states=[];
  assert(!timed||!trace);
  assert.equal(n,9);
  if(timed)clocks[0]=process.hrtime.bigint();
  const p=engine.compile(devices,wires,route,options);
  if(timed)clocks[1]=process.hrtime.bigint();
  for(let j=0;j<n;j++){
    const q=requests[j];
    answers[j]=p[q.kind](q.input,q.n);
    if(timed)clocks[j+2]=process.hrtime.bigint();
    if(trace)states.push(shape(g,m,j,p.info()));
  }
  const ns=timed?clocks.map(t=>Number(t-clocks[0])):[];
  const body={final:shape(g,m,8,p.info()),answers:answers.map((a,j)=>check(g,m,j,a))};
  assert.deepEqual(clean({devices,wires}),g.board);
  requests.forEach(({input},j)=>assert.deepEqual(input,[g.queries[j].state]));
  if(keep)keep.push(p);
  return {body,ns,states};
}
function synthetic(g,m,trial){
  const t=[0],s=methods.indexOf(m)+1;
  for(let i=1;i<terms.length;i++)t.push(t[i-1]+(i+g.id.length+trial)*s);
  return t;
}
function collect(cases,timed){
  const machine=timed?host():{cpu:"synthetic",omp:"1",pin:"0"};
  const plans={},rows=[];
  for(const {g,m,trial} of schedule(cases)){
    const k=key(g,m),prior=plans[k];
    const {body,ns}=timed||!prior?run(g,m,timed):{body:prior};
    if(prior)assert.deepEqual(body,prior);else plans[k]=body;
    rows.push({id:g.id,method:m,trial,ns:timed?ns:synthetic(g,m,trial),digest:hash(body)});
  }
  const data={machine,inputs:hash(cases),plans,rows,measured:timed};
  return {data,digest:hash(data)};
}
function inspect(g,m,trial,row,body){
  assert.deepEqual([g.id,m,trial],[row.id,row.method,row.trial]);
  assert.equal(row.digest,hash(body));
  assert.equal(row.ns.length,terms.length);
  assert.equal(row.ns[0],0);
  for(let j=1;j<row.ns.length;j++)assert(natural(row.ns[j])&&row.ns[j]>row.ns[j-1]);
  assert.equal(body.answers.length,g.queries.length);
  assert.equal(body.final.stages,16);
  assert(natural(body.final.rows)&&body.final.rows>0);
  assert.equal(body.final.live,expected(g,m,8).live);
  assert.equal(body.final.retained,expected(g,m,8).retained);
  for(let i=0;i<body.answers.length;i++)inspectAnswer(g,m,i,body.answers[i]);
}
function audit(cases,ledger,timed){
  const {data,digest}=ledger;
  assert.equal(hash(data),digest);
  assert.equal(hash(cases),data.inputs);
  assert.equal(data.measured,timed);
  assert.equal(data.machine.cpu==="synthetic",!timed);
  assert.equal(data.machine.omp,"1");
  assert.match(data.machine.pin,/^[0-9]+$/);
  const keys=cases.flatMap(g=>methods.map(m=>key(g,m)));
  assert.deepEqual(Object.keys(data.plans).sort(),keys.sort());
  const list=schedule(cases);
  assert.equal(list.length,data.rows.length);
  for(const [i,{g,m,trial}] of list.entries())inspect(g,m,trial,data.rows[i],data.plans[key(g,m)]);
}
function replay(cases,ledger,timed){
  audit(cases,ledger,timed);
  const proof={};
  let calls=0;
  for(const g of cases)for(const m of methods){
    const k=key(g,m),{body,states}=run(g,m,false,true);
    assert.deepEqual(body,ledger.data.plans[k]);
    calls+=body.answers.length;
    proof[k]={calls:states};
  }
  return {calls,inputs:hash(cases),output:hash(ledger.data.plans),proof,
    cuts:Object.fromEntries(cases.map(g=>[g.id,g.oracle]))};
}
function damage(cases,ledger,timed){
  let count=0;
  function reject(f){assert.throws(f,assert.AssertionError);count++}
  for(const g of [cases[0],cases.find(x=>!x.oracle.join)])for(const m of methods){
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
    edit((r,b)=>b.final.live++);
    edit((r,b)=>b.answers.pop());
    edit((r,b)=>b.answers[2].endpoint="changed");
    edit((r,b)=>b.answers[0].steps="1"+b.answers[0].steps);
    edit((r,b)=>b.answers[0].folded="1"+b.answers[0].folded);
    edit((r,b)=>b.answers[3].work="broken");
    edit((r,b)=>b.answers[5].built++);
    edit((r,b)=>b.answers[5].joined=!b.answers[5].joined);
    edit((r,b)=>b.answers[8].restored=!b.answers[8].restored);
  }
  function corrupt(f,seal=true){
    const c=structuredClone(ledger);
    f(c.data);
    if(seal)c.digest=hash(c.data);
    reject(()=>audit(cases,c,timed));
  }
  corrupt(d=>d.inputs="other");
  corrupt(d=>d.rows.pop());
  corrupt(d=>d.rows.reverse());
  corrupt(d=>d.machine.omp="2");
  corrupt(d=>d.machine.pin="0,1");
  corrupt(d=>d.rows[0].ns[1]++,false);
  corrupt(d=>d.rows[0].digest="other");
  corrupt(d=>d.measured=!timed);
  const c=structuredClone(ledger);
  const g=cases[0],body=c.data.plans[key(g,"confluence")];
  body.answers[1].work=hash("altered");
  for(const row of c.data.rows)if(row.id===g.id&&row.method==="confluence")row.digest=hash(body);
  c.digest=hash(c.data);
  audit(cases,c,timed);
  reject(()=>replay(cases,c,timed));
  const j=run(g,"confluence",false,true).states[5];
  for(const f of [a=>a.source.counts[1]="0",a=>a.donor.clocks="0",a=>a.state.flags^=1]){
    const join=structuredClone(g.oracle.join);
    f(join);
    reject(()=>shape(g,"confluence",5,{...j,method:"confluence",peak:BigInt(j.peak),join}));
  }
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
function duration(name,v){
  const i=terms.indexOf(name);
  if(name==="total")return v.at(-1);
  if(name==="fresh")return v[2];
  return v[i]-v[i-1];
}
const map=(keys,fn)=>Object.fromEntries(keys.map(k=>[k,fn(k)]));
const sum=(items,fn)=>items.reduce((s,a)=>s+fn(a),0);
function one(g,data){
  const samples={},paired={},times={},work={};
  for(const m of methods){
    const offsets=data.rows.filter(r=>r.id===g.id&&r.method===m&&r.trial>=0).map(r=>r.ns);
    assert.equal(offsets.length,rounds);
    samples[m]=map(terms,k=>offsets.map(v=>duration(k,v)));
    times[m]=map(terms,k=>stats(samples[m][k]));
    const {answers,final}=data.plans[key(g,m)];
    work[m]={built:sum(answers,a=>a.built),edit:answers[5].built,restore:answers[8].built,
      joins:sum(answers,a=>Number(a.joined)),resumes:sum(answers,a=>Number(a.restored)),live:final.live};
  }
  for(const m of comparators)
    paired[m]=map(terms,k=>stats(samples[m][k].map((v,i)=>v/samples.confluence[k][i])));
  return {times,paired,work,hits:g.queries.filter(q=>BigInt(q.expected.hits[0])).length};
}
function report(cases,ledger,timed){
  audit(cases,ledger,timed);
  const {data}=ledger;
  const detail=Object.fromEntries(cases.map(g=>[g.id,one(g,data)]));
  function score(items){
    const records=items.map(g=>detail[g.id]);
    const work=map(methods,m=>map(Object.keys(records[0].work[m]),k=>sum(records,r=>r.work[m][k])));
    const termsTotal=map(terms,k=>{
      const row=map(methods,m=>sum(records,a=>a.times[m][k].median));
      row.ratio=map(comparators,m=>row[m]/row.confluence);
      row.paired=map(comparators,m=>stats(records.map(a=>a.paired[m][k].median)));
      row.wins=map(comparators,m=>records.filter(a=>a.paired[m][k].median>1).length);
      return row;
    });
    return {n:items.length,work,...termsTotal};
  }
  const families=[...new Set(cases.map(g=>g.family))];
  return {digest:ledger.digest,host:data.machine,runs:data.rows.length,
    calls:sum(data.rows,b=>b.ns.length-2),faults:damage(cases,ledger,timed),
    panel:score(cases),common:score(cases.filter(g=>g.family!=="control")),
    quiet:score(cases.filter(g=>g.family!=="public")),
    families:map(families,f=>score(cases.filter(g=>g.family===f))),detail};
}
function main(){
  const [mode,file]=process.argv.slice(2);
  const cases=load();
  if(mode==="measure")return collect(cases,true);
  if(mode==="develop"){
    const ledger=collect(cases,false),study=report(cases,ledger,false),check=replay(cases,ledger,false);
    for(const k of terms){
      const row=study.panel[k];
      assert.deepEqual(row.ratio,{quotient:1/3,memo:2/3});
      const value=sum(cases,g=>{
        const s=g.id.length+2.5;
        return k==="total"?55+10*s:k==="fresh"?3+2*s:terms.indexOf(k)+s;
      });
      assert.equal(row.quotient,value);
    }
    return {cases:cases.length,calls:check.calls,faults:study.faults,work:study.panel.work};
  }
  const ledger=JSON.parse(fs.readFileSync(file));
  if(mode==="verify")return report(cases,ledger,true);
  if(mode==="replay")return replay(cases,ledger,true);
  throw Error("mode");
}
if(require.main===module)console.log(JSON.stringify(main()));
module.exports={methods,load,run,key,host,hash,stats,audit};
