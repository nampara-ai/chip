"use strict";
const fs=require("node:fs");
const os=require("node:os");
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {execFileSync}=require("node:child_process");
const Confluence=require("../../confluence/web/confluence.js");
const Weave=require("../web/weave.js");
const methods=["confluence","edge","tight","weave"];
const tracks=["live","flight","pressure","rewind","fork"];
const terms=["total","first","construction","nextFive","lastTwelve"];
const fractions=["steps","built","joined","interior","shared","restored","hops","searches","evicted"];
const peaks=["roots","live","depth"];
const canonical=(_,x)=>typeof x==="bigint"?String(x):x&&typeof x==="object"&&!Array.isArray(x)?
  Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x;
const hash=x=>createHash("sha256").update(JSON.stringify(x,canonical)).digest("hex");
const natural=n=>Number.isSafeInteger(n)&&n>=0;
const key=(g,m)=>g.id+"/"+m;
const map=(arr,f)=>Object.fromEntries(arr.map(v=>[v,f(v)]));
const sum=(a,f)=>a.reduce((v,x)=>v+f(x),0);
const blocks=8;
function load(){
  const cases=JSON.parse(execFileSync("python3",["-B",__dirname+"/inputs.py"],{maxBuffer:4<<20}));
  assert.equal(cases.length,40);
  assert.equal(new Set(cases.map(g=>g.id)).size,40);
  assert.equal(new Set(cases.map(g=>hash(g.board.devices[0].rom))).size,8);
  for(const k of tracks)assert.equal(cases.filter(g=>g.track===k).length,8);
  return cases;
}
function host(){
  const m=fs.readFileSync("/proc/self/status","utf8").match(/Cpus_allowed_list:\s*(\d+)\s*$/m);
  assert(m&&process.env.OMP_NUM_THREADS==="1");
  return {cpu:os.cpus()[0].model,pin:m[1],node:process.version,v8:process.versions.v8,linux:os.release(),omp:"1"};
}
function schedule(cases){
  const list=[];
  for(let trial=-1;trial<blocks;trial++){
    const keys=cases.map(g=>({g,h:hash([g.id,trial])})).sort((a,b)=>a.h<b.h?-1:1);
    for(const {g} of keys){
      const offset=trial+parseInt(hash(g.id).slice(0,4),16)+4;
      for(const i of [0,1,3,2])list.push({g,m:methods[(offset+i)%4],trial});
    }
  }
  return list;
}
function edit(g,i,current,inputs){
  if((g.track==="rewind"||g.track==="fork")&&i>=6)return inputs[i%6];
  const s={...current,ram:current.ram.slice()};
  if(g.track==="pressure"||g.track==="rewind"){
    s.ram[g.passive]=(s.ram[g.passive]+1)&15;
  }else if(g.track==="fork"){
    s.regs=s.regs&65520|i;
    s.flags^=1<<(i%4);
  }else if(i%4===0)s.regs^=1<<((i>>2)%4);
  else if(i%4===1)s.flags^=1<<(s.regs%4);
  else if(i%4===2)s.ram[g.order[0]]=(s.ram[g.order[0]]+1+s.flags%4)&15;
  else s.ram[g.order.at(g.track==="live"?-2:-1)]^=1<<((i>>2)%4);
  return s;
}
function info(p,m){
  const x=p.info(),weave=m!=="confluence";
  const {roots,live,retained,intervals}=x;
  const depth=weave?x.depth:Number(!!x.join);
  assert.equal(x.method,weave?"weave":"confluence");
  assert([roots,live,retained,intervals,depth].every(natural));
  assert.equal(live,retained);
  assert(roots>=1&&depth<roots&&roots<=(weave?m==="tight"?4:8:2));
  assert(live>=intervals&&live<=(weave?m==="tight"?48:4096:8192));
  if(weave){
    assert(live>=roots+intervals);
    assert.equal(x.graph.length,roots);
    assert.equal(x.graph.at(-1).id,x.id);
    assert.equal(sum(x.graph,v=>v.slots),live);
    const nodes=new Map(x.graph.map(a=>[a.id,a]));
    assert.equal(nodes.size,roots);
    for(const item of nodes.values()){
      assert.equal(item.pins,x.graph.filter(a=>a.parent===item.id).length);
      assert.equal(item.depth,item.parent===null?0:1+nodes.get(item.parent).depth);
    }
  }
  return {roots,live,depth,intervals};
}
function check(g,m,j,q){
  const {states,elapsed,hits,counts,work:w}=q,e=g.frames[j].expected;
  const wide=g.track==="flight",weave=m!=="confluence";
  assert.equal(w.mode,weave?"weave":"confluence");
  assert.equal(w.method,w.mode);
  assert.equal(w.steps+w.folded,elapsed);
  assert([elapsed,w.rounds,w.partial,w.steps,w.folded,...counts].every(x=>wide?typeof x==="bigint"&&x>=0n:natural(x)));
  assert.deepEqual(hits,[0n]);
  assert.deepEqual({states,elapsed:String(elapsed),rounds:String(w.rounds),partial:Number(w.partial),
    hits:hits.map(String),counts:counts.map(String)},e);
  assert([w.joined,w.shared,w.restored].every(x=>typeof x==="boolean"));
  assert([w.intervals,w.built].every(natural)&&w.built<=w.intervals);
  if(weave){
    assert.equal(typeof w.interior,"boolean");
    assert([w.evicted,w.hops,w.searches].every(natural));
    assert.equal(w.shared,w.hops>0);
    assert.equal(typeof w.reusedClocks,typeof elapsed);
    assert(w.reusedClocks>=0&&w.reusedClocks<=elapsed);
    if(m==="edge")assert(!w.interior&&!w.searches);
  }
  return {steps:Number(w.steps),built:w.built,joined:Number(w.joined),interior:Number(weave&&w.joined&&w.interior),
    shared:Number(w.shared),restored:Number(w.restored),hops:weave?w.hops:Number(w.shared),
    searches:weave?w.searches:0,evicted:weave?w.evicted:0};
}
function run(g,m,timed=false,trace=false,keep=null,capture=null){
  const {devices,wires}=structuredClone(g.board);
  for(const d of devices)d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const weave=m!=="confluence",engine=weave?Weave:Confluence,policy=weave?"weave":"confluence";
  const options={roots:m==="tight"?4:8,slots:m==="tight"?48:4096,interior:m!=="edge"};
  const wide=g.track==="flight",target=wide?BigInt(g.target):Number(g.target);
  const n=g.frames.length,inputs=Array(n),answers=Array(n),clocks=Array(n+2),states=[];
  let current=structuredClone(g.start);
  assert(!timed||!trace);
  assert.equal(n,18);
  if(timed)clocks[0]=process.hrtime.bigint();
  const p=engine.compile(devices,wires,policy,weave?options:{});
  if(timed)clocks[1]=process.hrtime.bigint();
  for(let i=0;i<n;i++){
    const s=inputs[i]=edit(g,i,current,inputs);
    const r=answers[i]=wide?p.measureBig([s],target):p.measure([s],target);
    current=r.states[0];
    if(timed)clocks[i+2]=process.hrtime.bigint();
    if(trace)states.push(info(p,m));
  }
  const ns=timed?clocks.map(t=>Number(t-clocks[0])):[];
  for(let i=0;i<n;i++)assert.deepEqual(inputs[i],g.frames[i].input);
  assert.equal(new Set(inputs.map(hash)).size,g.distinct);
  assert.equal(hash({devices,wires}),hash(g.board));
  const charges=answers.map((q,i)=>check(g,m,i,q));
  const body={final:info(p,m),replies:hash(answers),inputs:hash(inputs),work:map(fractions,k=>sum(charges,x=>x[k]))};
  const sameStart=inputs.reduce((s,x,i)=>s+Number(i>0&&hash(x)===hash(inputs[i-1])),0);
  const evictions=n-sameStart-body.work.restored-body.final.roots;
  if(weave)assert.equal(evictions,body.work.evicted);
  else body.work.evicted=evictions;
  body.suffix=weave?answers.reduce((acc,r)=>acc+BigInt(r.work.reusedClocks),0n).toString():null;
  if(keep)keep.push(p);
  if(capture)capture.push(answers[0]);
  return {body,ns,states};
}
function synthetic(g,m,trial){
  const t=[0],s=methods.indexOf(m)+1;
  for(let i=1;i<20;i++)t.push(t[i-1]+(i+g.id.length+trial)*s);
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
  assert.equal(row.ns.length,20);
  assert.equal(row.ns[0],0);
  for(let j=1;j<row.ns.length;j++)assert(natural(row.ns[j])&&row.ns[j]>row.ns[j-1]);
  if(m==="confluence")assert.equal(body.suffix,null);
  else assert.match(body.suffix,/^(0|[1-9][0-9]*)$/);
  assert.match(body.replies,/^[0-9a-f]{64}$/);
  assert.equal(body.inputs,hash(g.frames.map(f=>f.input)));
  for(const k of fractions)assert(natural(body.work[k]));
  for(const k of peaks)assert(natural(body.final[k]));
  assert(body.final.roots>=1&&body.final.roots<=(m==="tight"?4:m==="confluence"?2:8));
  assert(body.final.depth<body.final.roots);
  assert(body.final.live<=(m==="tight"?48:m==="confluence"?8192:4096));
  assert(body.work.interior<=body.work.joined&&body.work.joined<=18&&body.work.shared<=18);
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
    calls+=states.length;
    proof[k]={peak:map(peaks,f=>Math.max(...states.map(x=>x[f]))),digest:hash(states)};
  }
  return {calls,inputs:hash(cases),output:hash(ledger.data.plans),proof};
}
function damage(cases,ledger,timed){
  let count=0;
  function reject(f){assert.throws(f,assert.AssertionError);count++}
  for(const g of [cases.at(0),cases.at(-1)])for(const m of methods){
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
    edit((r,b)=>b.final.roots=0);
    edit((r,b)=>b.final.live=999999);
    edit((r,b)=>b.work.shared=19);
    edit((r,b)=>b.work.evicted=-1);
    edit((r,b)=>b.work.built=0.4);
    edit((r,b)=>b.work.interior=20);
    edit((r,b)=>b.inputs="changed");
    edit((r,b)=>b.replies="broken");
    const capture=[];
    const real=run(g,m,false,false,null,capture).body;
    assert.deepEqual(real,ledger.data.plans[key(g,m)]);
    for(const corrupt of [
      q=>q.states[0].pc^=1,q=>q.states[0].regs^=1,q=>q.states[0].flags^=2,
      q=>q.states[0].ram[5]^=1,q=>q.hits[0]^=8n,q=>q.counts[0]++,
      q=>q.elapsed++,q=>q.work.rounds++,q=>q.work.partial++,q=>q.work.folded++
    ]){
      const x=structuredClone(capture[0]);
      corrupt(x);
      reject(()=>check(g,m,0,x));
    }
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
  for(const f of [b=>b.work.built++,b=>b.replies=hash("damaged")]){
    const c=structuredClone(ledger);
    const g=cases[0],body=c.data.plans[key(g,"confluence")];
    f(body);
    for(const row of c.data.rows)if(row.id===g.id&&row.method==="confluence")row.digest=hash(body);
    c.digest=hash(c.data);
    audit(cases,c,timed);
    reject(()=>replay(cases,c,timed));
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
  return {total:v[19],first:v[2],construction:v[1],nextFive:v[7]-v[2],lastTwelve:v[19]-v[7]}[name];
}
function report(cases,ledger,timed){
  audit(cases,ledger,timed);
  const {data}=ledger;
  const detail=Object.fromEntries(cases.map(g=>{
    const times=map(methods,m=>{
      const rows=data.rows.filter(r=>r.id===g.id&&r.method===m&&r.trial>=0);
      assert.equal(rows.length,blocks);
      return map(terms,t=>rows.map(r=>duration(t,r.ns)));
    });
    return [g.id,{medians:map(methods,m=>map(terms,t=>stats(times[m][t]))),
      paired:map(methods,m=>map(terms,t=>median(times[m][t].map((x,i)=>x/times.weave[t][i])))),
      distinct:g.distinct}];
  }));
  function score(items){
    const work=map(methods,m=>{
      const group=items.map(g=>data.plans[key(g,m)]);
      return {...map(fractions,k=>sum(group,x=>x.work[k])),
        suffix:m==="confluence"?null:group.reduce((a,x)=>a+BigInt(x.suffix),0n).toString(),
        slots:sum(group,x=>x.final.live+(m==="confluence"?x.final.roots:0))};
    });
    const clocks=items.reduce((a,g)=>a+g.frames.reduce((b,r)=>b+BigInt(r.expected.elapsed),0n),0n);
    const termsTotal=map(terms,t=>{
      const row=map(methods,m=>sum(items,g=>detail[g.id].medians[m][t].median));
      row.ratio=map(methods,m=>row[m]/row.weave);
      row.paired=map(methods,m=>stats(items.map(g=>detail[g.id].paired[m][t])));
      row.wins=map(methods,m=>items.filter(g=>detail[g.id].paired[m][t]>1).length);
      return row;
    });
    return {n:items.length,clocks:clocks.toString(),work,...termsTotal};
  }
  return {digest:ledger.digest,host:data.machine,runs:data.rows.length,calls:data.rows.length*18,
    faults:damage(cases,ledger,timed),panel:score(cases),tracks:map(tracks,t=>score(cases.filter(g=>g.track===t))),detail};
}
function main(){
  const [mode,file]=process.argv.slice(2),cases=load();
  if(mode==="measure")return collect(cases,true);
  if(mode==="develop"){
    const ledger=collect(cases,false),study=report(cases,ledger,false),check=replay(cases,ledger,false);
    for(const t of terms){
      const row=study.panel[t];
      assert.deepEqual(row.ratio,{confluence:0.25,edge:0.5,tight:0.75,weave:1});
      assert.equal(row.confluence,sum(cases,g=>{
        const n=g.id.length+3.5;
        return {total:190+19*n,first:3+2*n,construction:1+n,nextFive:25+5*n,lastTwelve:162+12*n}[t];
      }));
    }
    return {cases:cases.length,calls:check.calls,faults:study.faults,work:study.panel.work};
  }
  const ledger=JSON.parse(fs.readFileSync(file));
  if(mode==="verify")return report(cases,ledger,true);
  if(mode==="replay")return replay(cases,ledger,true);
  throw Error("mode");
}
if(require.main===module)console.log(JSON.stringify(main()));
module.exports={edit,methods,load,run,key,host,hash,stats,audit};
