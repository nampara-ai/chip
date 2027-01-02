"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os");
const {createHash}=require("node:crypto");
const {spawnSync}=require("node:child_process");
const S=require("../web/residue.js");
const A=require("../../spectrum/web/spectrum.js");
const [mode,seed,file]=process.argv.slice(2);
assert(seed&&((mode==="run"&&!file)||(mode==="check"&&file)));
const running=mode==="run";
const affinity=fs.readFileSync("/proc/self/status","utf8").match(/^Cpus_allowed_list:\s+(.*)$/m)[1];
if(running){
  assert.match(affinity,/^\d+$/);
  assert.equal(process.env.OMP_NUM_THREADS,"1");
}
const host={cpu:os.cpus()[0].model,node:process.version,os:os.release(),affinity,threads:process.env.OMP_NUM_THREADS,
  cxx:spawnSync(process.env.CXX||"g++",["--version"],{encoding:"utf8"}).stdout.split("\n")[0]};
const encode=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v):v);
const hash=x=>createHash("sha256").update(encode(x)).digest("hex");
const range=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const now=()=>process.hrtime.bigint();
const rotate=(a,n)=>a.map((_,i)=>a[(i+n)%a.length]);
const shared=["pair","hidden","singular","linked"];
const groups=shared.concat("memory"),draws=4;
const trials=6,blocks=["short","long","changed","steady"];
const automatic=["spectrum","residue","disabled"];
const methods=[...automatic,"oldLaw","law","native"];
const metrics={
  previous:[["spectrum"],"residue"],
  direct:[["oldLaw"],"law"],
  native:[["native"],"residue"],
  explicit:[["native"],"law"],
  probe:[["disabled"],"residue"],
  best:[["native","oldLaw","law"],"residue"]
};
const routes={native:"N",orbit:"O",anchor:"A",cached:"C",prefix:"P",feedback:"F",mosaic:"M",hierarchy:"H"};
const counters=["requests","trials","declined","anchors","failures","interrupted","raised","deferred","priced","sampledCuts","capped","noSkip","units","anchorChecks"];
const probes=["probeTrials","probeDeclined","probeUnits","probeReuses","probeBuilds","probeDeferred"];
const costs=["buildNs","anchorNs","failedNs"];
const pricing=["cold","shared","repriced"];
function draw(group,id){
  let k=0;
  const rand=n=>parseInt(hash(["residue-race-v1",seed,group==="pair"?group:"oblique",id,k++]).slice(0,8),16)%n;
  const nodes=[],wires=[];
  const emit=(from,to,every,action)=>wires.push({from,to,event:"pulse",every,phase:rand(every),action});
  const random=(n,next,delay,emit)=>({next,delay,emit,matrix:range(n,()=>range(n+1,()=>rand(16)))});
  if(group==="pair"){
    const a=rand(9)+2,b=2+(a-1+rand(8))%9;
    for(const d of [a,b]){
      const n=2+rand(7);
      nodes.push({kind:"machine",width:n,rows:[random(n,1,d,true),random(n,0,13+rand(28),false)]});
    }
    for(let i=0;i<2;i++){
      emit(i,1-i,1,{op:"goto",value:0});
      const op=["add","set","xor"][rand(3)],digit=rand(nodes[1-i].width);
      emit(i,1-i,i?rand(4)+1:rand(3)+4,{op,digit,value:1+rand(15)});
    }
  }else{
    const odd=()=>1+2*rand(8),u=range(4,odd),v=range(3,odd);
    const dot=v.reduce((s,x,j)=>s+x*u[j],0);
    v.push(range(16,i=>i).find(x=>!((x*u[3]+dot)&15)));
    const matrix=range(8,()=>Array(9).fill(0));
    for(let i=0;i<4;i++){
      matrix[i][i]=2*rand(8);
      matrix[i][i+4]=odd();
      matrix[i+4][i]=odd();
      matrix[i+4][i+4]=2*rand(8);
      matrix[i][8]=rand(16);
      matrix[i+4][8]=rand(16);
    }
    if(group==="singular")matrix[4][0]=matrix[4][0]*2%16;
    if(group==="memory")for(let i=0;i<4;i++){
      matrix[i][i+4]=2*matrix[i][i+4]&15;
    }
    for(const r of matrix){
      const z=u.reduce((s,x,j)=>s+r[j+4]*x,0);
      for(let j=0;j<4;j++)r[j+4]=(r[j+4]-v[j]*z)&15;
    }
    for(let j=0;j<9;j++){
      const z=v.reduce((s,x,i)=>s+matrix[i+4][j]*x,0);
      for(let i=0;i<4;i++)matrix[i+4][j]=(matrix[i+4][j]+u[i]*z)&15;
    }
    if(group==="linked")for(let i=0;i<4;i++)matrix[i][(i+1)%4]=1;
    const delay=3+rand(4);
    nodes.push({kind:"machine",width:8,rows:[{next:0,delay,emit:true,matrix}]});
    const options=[53,59,61,67,71,73,79,83];
    for(let i=0;i<4;i++){
      emit(0,0,options.splice(rand(options.length),1)[0],{op:"xor",digit:i,value:[1,3,5,9,11,13][rand(6)]});
    }
  }
  return {spec:{nodes,wires},deadlines:range(7,i=>16384+8*rand(2048)+i)};
}
function reset({nodes,wires}){
  return {t:0n,parts:nodes.map(n=>({q:0,age:0,x:Array(n.width).fill(0),rounds:0n,pulses:0n})),counts:wires.map(()=>0n),calls:0n,clocks:0n};
}
function change(spec,j,shift=false){
  const s=reset(spec);
  s.t=(1n<<121n)+BigInt(j*31);
  s.calls=BigInt(j+3);
  s.clocks=BigInt(11*j+23);
  s.counts=s.counts.map((_,i)=>BigInt(5*i+j));
  s.parts.forEach((p,i)=>{
    const stride=spec.wires.filter(w=>w.from===i).reduce((v,w)=>v*BigInt(w.every),1n);
    p.pulses=stride*BigInt(i+j+1)+BigInt(shift?j:0);
    p.rounds=p.pulses+BigInt(3+j);
    p.x=p.x.map((_,d)=>4*((2*i+(i||d?Math.floor(j/4):j)+d)%4)+(shift?j%4:0));
  });
  return s;
}
function reference({nodes,wires},origin,dt){
  const {parts,counts}=structuredClone(origin);
  const residues=wires.map(w=>Number((parts[w.from].pulses+BigInt(w.phase))%BigInt(w.every)));
  const marks=[];
  let cuts=0;
  for(let t=0;t<dt;t++){
    let busy=false;
    for(let i=0;i<nodes.length;i++){
      const p=parts[i],row=nodes[i].rows[p.q];
      marks[i]=false;
      if(++p.age<row.delay)continue;
      p.age=0;p.q=row.next;p.rounds++;busy=true;
      const x=p.x;
      p.x=row.matrix.map(a=>{
        let v=a[x.length];
        for(let j=0;j<x.length;j++)v+=a[j]*x[j];
        return v%16;
      });
      if(row.emit){p.pulses++;marks[i]=true}
    }
    if(!busy)continue;
    cuts++;
    for(let j=0;j<wires.length;j++){
      const w=wires[j];
      if(!marks[w.from]||++residues[j]!==w.every)continue;
      residues[j]=0;
      counts[j]++;
      const p=parts[w.to],{op,value,digit}=w.action;
      if(op==="goto"){p.age=0;p.q=value}
      else if(op==="add")p.x[digit]=(p.x[digit]+value)%16;
      else if(op==="set")p.x[digit]=value;
      else if(op==="xor")p.x[digit]^=value;
      else assert.fail(op);
    }
  }
  for(const [i,w] of wires.entries()){
    const selected=x=>(x.pulses+BigInt(w.phase))/BigInt(w.every);
    assert.equal(counts[i]-origin.counts[i],selected(parts[w.from])-selected(origin.parts[w.from]));
  }
  const t=BigInt(dt);
  return {t,origin,cuts,answer:{...origin,t:origin.t+t,counts,parts}};
}
function start(spec,name,jobs){
  const p=(name==="spectrum"||name==="oldLaw"?A:S).compile(spec);
  if(name==="native")return {advance:p.native};
  if(automatic.includes(name)){
    const opts={uses:jobs.length,reuse:false};
    if(name==="disabled")opts.probe=false;
    return p.session(opts);
  }
  const f=p.feedback(jobs[0].origin);
  return {...f,advance:(s,t)=>f.matches(s)?f.advance(s,t):p.native(s,t)};
}
function policy(info,prior,name,answers){
  const trace=answers.map(a=>routes[a.work.route]).join("");
  assert.equal(trace.length,answers.length);
  assert(!/C|P/.test(trace));
  const delta=k=>info[k]-(prior?.[k]??0);
  const counts=counters.concat(probes,name==="spectrum"?[]:pricing).map(delta);
  const ns=costs.concat("probeNs").map(delta);
  assert.equal(counts[0],answers.length);
  const cold=counts[20]??0;
  assert(cold<=counts[11]&&counts[11]<=cold+counts[8]&&cold+counts[8]<=counts[0]);
  if(name==="disabled"){
    assert(counts.slice(counters.length,counters.length+probes.length).every(x=>!x));
    assert(!cold&&!counts[22]);
  }
  for(const [k,c] of Object.entries(routes))assert.equal(info.routes[k]-(prior?.routes[k]??0),trace.split(c).length-1);
  return {trace,counts,ns};
}
function measure(spec,block,jobs,index){
  const steady=block==="steady",all={};
  for(const k of methods){
    all[k]={ns:[],trace:[],counts:[],spent:[]};
    if(steady)all[k].plan=start(spec,k,jobs);
  }
  const n=running||steady?trials:1;
  for(let r=-1;r<n;r++)for(const k of rotate(methods,index+r+1)){
    const rec=all[k],requests=steady?[jobs[r+1]]:jobs;
    const input=requests.map(j=>structuredClone(j.origin));
    const a=now();
    const engine=steady?rec.plan:start(spec,k,jobs);
    const answers=requests.map((j,pos)=>engine.advance(input[pos],j.t));
    const dt=Number(now()-a);
    const auto=automatic.includes(k),law=!auto&&k!=="native";
    const info=k==="native"?null:engine.info();
    const result=auto?policy(info,steady?rec.prior:null,k,answers):{trace:answers.map(x=>routes[x.work.route]).join("")};
    if(auto)rec.prior=info;
    if(law){
      assert.equal(info.accepted,info.reason==="");
      const entry=[info.reason,info.steps,info.work,info.lifts,info.space,info.tape];
      if(!rec.entry)rec.entry=entry;
      else assert.deepEqual(entry,rec.entry);
    }
    for(const [j,y] of answers.entries()){
      const q=requests[j];
      assert.deepEqual(input[j],q.origin);
      assert.deepEqual(y.state,q.answer);
      assert.equal(y.hit,null);
      if(k==="native")assert.equal(y.work.route,"native");
      if(y.work.route==="native"){
        assert.equal(y.work.cuts,q.cuts);
        assert.equal(y.work.skipped,0n);
      }
      if(law){
        const ok=engine.matches(q.origin);
        assert.equal(ok,info.accepted&&(block!=="changed"||j===0));
        assert.equal(y.work.route,ok?"feedback":"native");
      }
    }
    if(r<0)continue;
    rec.ns.push(dt);
    if(steady||!r){
      rec.trace.push(result.trace);
      if(auto)rec.counts.push(result.counts);
    }else{
      assert.equal(result.trace,rec.trace[0]);
      if(auto)assert.deepEqual(result.counts,rec.counts[0]);
    }
    if(auto)rec.spent.push(result.ns);
  }
  const out={};
  for(const k of methods){
    const {ns,trace,entry,counts,spent}=all[k];
    out[k]={ns,trace:trace.join("")};
    if(entry)out[k].entry=entry;
    if(counts.length)Object.assign(out[k],{counts,spent});
  }
  return out;
}
function evaluate(group,id,index){
  const {spec,deadlines}=draw(group,id),program=hash(spec);
  const short=deadlines.slice(0,4).map((dt,j)=>reference(spec,change(spec,j),dt));
  const steady=deadlines.map((dt,j)=>reference(spec,change(spec,j),dt*8));
  const long=steady.slice(0,4),changed=long.map((x,j)=>j?reference(spec,change(spec,j,true),deadlines[j]*8):x);
  const jobs={short,long,changed,steady},digest=hash(jobs);
  for(const v of Object.values(jobs)){
    assert.equal(new Set(v.map(y=>encode(y.origin.parts.map(p=>p.x)))).size,v.length);
  }
  const facts={group,id,program,deadlines,digest,cuts:[...short,...steady].map(j=>j.cuts)};
  for(let j=0;j<changed.length;j++)assert.equal(changed[j].cuts,long[j].cuts);
  const results={};
  for(const b of rotate(blocks,index))results[b]=measure(spec,b,jobs[b],index+blocks.indexOf(b));
  assert.equal(hash(jobs),digest);
  assert.equal(hash(spec),program);
  return {facts,results};
}
function median(v){
  const s=v.slice().sort((a,b)=>a-b);
  return (s[trials/2-1]+s[trials/2])/2;
}
function summarize(rows){
  const scores={};
  for(const group of groups.concat("shared","all"))for(const bucket of blocks.concat("paid")){
    const selected=bucket==="paid"?blocks.slice(0,3):[bucket];
    for(const [name,[refs,target]] of Object.entries(metrics)){
      const ratios=[],losses=[];
      for(const [j,row] of rows.entries())if(group==="all"||group==="shared"&&shared.includes(row.facts.group)||row.facts.group===group)for(const b of selected){
        const ns=k=>median(row.results[b][k].ns);
        const r=Math.min(...refs.map(ns))/ns(target);
        ratios.push(r);
        if(r<1)losses.push(j*blocks.length+blocks.indexOf(b));
      }
      const geo=Math.exp(ratios.reduce((s,r)=>s+Math.log(r),0)/ratios.length);
      scores[[group,bucket,name].join(".")]=[Number(geo.toPrecision(12)),ratios.filter(r=>r===1).length,losses];
    }
  }
  return scores;
}
function validate(data,truth){
  const fields=(o,keys)=>assert.deepEqual(Object.keys(o).sort(),keys.slice().sort());
  const valid=v=>Number.isSafeInteger(v)&&v>=0;
  fields(data,["seed","rows","host","scores"]);
  assert.equal(data.seed,seed);
  fields(data.host,Object.keys(host));
  assert(Object.values(data.host).every(x=>typeof x==="string"&&x.length));
  assert.equal(data.host.threads,"1");
  assert.match(data.host.affinity,/^\d+$/);
  assert(Array.isArray(data.rows)&&data.rows.length===truth.length);
  for(const [i,{facts,results}] of data.rows.entries()){
    fields(data.rows[i],["facts","results"]);
    assert.deepEqual(facts,truth[i].facts);
    fields(results,blocks);
    for(const [b,out] of Object.entries(results)){
      fields(out,methods);
      for(const [name,t] of Object.entries(out)){
        const ref=truth[i].results[b][name];
        fields(t,Object.keys(ref));
        assert.equal(t.trace,ref.trace);
        assert(Array.isArray(t.ns)&&t.ns.length===trials&&t.ns.every(v=>valid(v)&&v>0));
        if(ref.entry)assert.deepEqual(t.entry,ref.entry);
        if(ref.counts){
          assert.deepEqual(t.counts,ref.counts);
          assert(Array.isArray(t.spent)&&t.spent.length===trials);
          for(const [j,ns] of t.spent.entries()){
            const c=t.counts[b==="steady"?j:0];
            assert(c.every(valid)&&c[2]<=c[1]);
            assert(Array.isArray(ns)&&ns.length===4&&ns.every(valid));
            assert(ns.reduce((a,v)=>a+v,0)<=t.ns[j]);
            assert(ns.every((v,p)=>!v||c[[1,3,4,14][p]]));
          }
        }
      }
    }
  }
  assert.deepEqual(data.scores,summarize(data.rows));
}
const rows=[];
for(const group of groups)for(let id=0;id<draws;id++){
  try{rows.push(evaluate(group,id,rows.length))}
  catch(e){console.error({seed,group,id});throw e}
}
if(running){
  const data={seed,host,rows,scores:summarize(rows)};
  validate(data,rows);
  console.log(encode(data));
}else{
  const data=JSON.parse(fs.readFileSync(file,"utf8"));
  validate(data,rows);
  const damage=[
    d=>d.seed+="x",d=>d.host.threads="2",d=>d.host.affinity="0-3",d=>d.rows.reverse(),d=>d.rows.pop(),
    d=>d.rows[1].facts.deadlines.reverse(),d=>d.rows[0].facts.digest="",d=>d.rows[4].facts.cuts[1]++,
    d=>d.rows.at(-1).results.short.oldLaw.entry[0]+="!",d=>d.rows[0].results.long.spectrum.ns.pop(),
    d=>d.rows[1].results.short.disabled.ns[2]=0,d=>delete d.rows[1].results.long.native,
    d=>d.rows[0].results.changed.residue.spent[2][0]=Number.MAX_SAFE_INTEGER,
    d=>d.rows[1].results.changed.spectrum.counts[0][9]++,
    d=>d.rows[2].results.long.residue.counts[0][14]++,d=>d.rows[2].results.long.law.trace+="F",
    d=>d.rows[3].results.changed.residue.trace=d.rows[3].results.changed.residue.trace.replace(/^./,c=>c==="O"?"N":"O"),
    d=>d.rows[0].results.changed.residue.ns.fill(2),d=>d.scores["all.paid.previous"][1]++,
    d=>d.rows[3].results.steady.residue.trace="CCCCCC",d=>d.rows.at(-1).facts.program="",
    d=>d.rows[1].results.long.spectrum.spent[0].pop(),d=>d.scores["shared.long.previous"][0]*=1.01,
    d=>d.rows.at(-1).results.long.disabled.counts[0][14]++,
    d=>d.rows[4].results.short.residue.counts[0][20]++,
    d=>d.rows.at(-1).results.changed.residue.counts[0][22]++
  ];
  for(const change of damage){
    const copy=structuredClone(data);
    change(copy);
    assert.throws(()=>validate(copy,rows));
  }
  console.log(encode({verified:rows.length,mutations:damage.length}));
}
