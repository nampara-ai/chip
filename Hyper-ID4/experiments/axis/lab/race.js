"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os");
const {createHash}=require("node:crypto");
const {spawnSync}=require("node:child_process");
const A=require("../web/axis.js");
const L=require("../../lattice/web/lattice.js");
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
const groups=["pair","relay","hidden","linked"];
const draws=4;
const sizes={first:3,warm:5,series:3,changed:3,steady:5};
const automatic=["lattice","axis","oldDisabled","disabled"];
const learned=name=>name==="axis"||name==="disabled";
const forced=["native","orbit","oldLaw","law"];
const methods=block=>[...automatic.slice(0,block==="warm"?4:2),...forced];
const routes={native:"N",orbit:"O",anchor:"A",cached:"C",prefix:"P",feedback:"F",mosaic:"M",hierarchy:"H"};
const counters=["requests","trials","declined","anchors","failures","interrupted","raised","deferred","priced","sampledCuts","capped","noSkip","units","anchorChecks"];
const costs=["buildNs","anchorNs","failedNs"];
function draw(group,id){
  let k=0;
  const rand=n=>parseInt(hash(["axis",seed,group==="linked"?"hidden":group,id,k++]).slice(0,8),16)%n;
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
      emit(i,1-i,rand(4)+1,{op,digit,value:1+rand(15)});
    }
  }else if(group==="relay"){
    const options=[5,7,11,13,17,19];
    for(let i=0;i<4;i++){
      const n=1+rand(2),idle=+!i;
      const active=random(n,idle,2+rand(8),true),park=random(n,idle,100+rand(40),false);
      nodes.push({kind:"machine",width:n,rows:i?[park,active]:[active,park]});
    }
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      emit(i,j,1,{op:"goto",value:+!!j});
      emit(i,j,options.splice(rand(options.length),1)[0],{op:"xor",digit:rand(nodes[j].width),value:1+rand(15)});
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
    const options=[43,47,53,59,61,67,71,73];
    for(let i=0;i<4;i++){
      emit(0,0,options.splice(rand(options.length),1)[0],{op:"xor",digit:i,value:[1,3,5,9,11,13][rand(6)]});
    }
  }
  const far=65536+rand(8192);
  return {spec:{nodes,wires},far,edits:range(8,i=>32768+8*rand(4096)+i)};
}
function reset({nodes,wires}){
  return {t:0n,parts:nodes.map(n=>({q:0,age:0,x:Array(n.width).fill(0),rounds:0n,pulses:0n})),counts:wires.map(()=>0n),calls:0n,clocks:0n};
}
function change(spec,j){
  const s=reset(spec);
  s.t=(1n<<121n)+BigInt(j*31);
  s.calls=BigInt(j+3);
  s.clocks=BigInt(11*j+23);
  s.counts=s.counts.map((_,i)=>BigInt(5*i+j));
  s.parts.forEach((p,i)=>{
    const stride=spec.wires.filter(w=>w.from===i).reduce((v,w)=>v*BigInt(w.every),1n);
    p.pulses=stride*BigInt(i+j+1);
    p.rounds=p.pulses+BigInt(3+j);
    p.x=p.x.map((_,d)=>4*((2*i+(i||d?Math.floor(j/4):j)+d)%4)+(j>=6?j-5:0));
  });
  return s;
}
function reference({nodes,wires},origin,dt){
  const {parts,counts}=structuredClone(origin);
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
    for(const [j,w] of wires.entries()){
      if(!marks[w.from]||(parts[w.from].pulses+BigInt(w.phase))%BigInt(w.every))continue;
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
function start(spec,name,width,origin){
  const plan=(["lattice","oldDisabled","oldLaw"].includes(name)?L:A).compile(spec);
  const s=origin??plan.initial();
  let engine;
  if(automatic.includes(name)){
    if(name==="disabled"||name==="oldDisabled")engine=plan.session({reuse:false});
    else engine=width===1?plan:plan.session({uses:width});
  }else if(forced.indexOf(name)>=2)engine=plan.feedback(s);
  else engine={advance:plan[name]};
  return {engine,s};
}
function routesAndStats(out,prior,engine,name,answers){
  const info=engine.info(),trace=answers.map(a=>routes[a.work.route]).join("");
  assert.equal(trace.length,answers.length);
  assert(!/C|P/.test(trace)||name==="axis"||name==="lattice");
  const diff=k=>info[k]-(prior[name]?.[k]??0);
  const counts=counters.slice(0,learned(name)?counters.length:5).map(diff),ns=costs.map(diff);
  assert.equal(counts[0],answers.length);
  for(const [r,k] of Object.entries(routes)){
    assert.equal(info.routes[r]-(prior[name]?.routes[r]??0),trace.split(k).length-1);
  }
  prior[name]=info;
  if(out){
    const record=out[name]??={trace:[],counts:[],ns:[]};
    record.trace.push(trace);
    record.counts.push(counts);
    record.ns.push(ns);
  }
}
function measure(spec,block,jobs,index,accept){
  const steady=block==="steady",warm=block==="warm"||steady,changing=block==="changed"||steady,names=methods(block);
  const ns=Object.fromEntries(names.map(n=>[n,[]])),policy={},plans={},last={};
  if(warm)for(const name of names)plans[name]=start(spec,name,jobs.length,steady?structuredClone(jobs[0].origin):null);
  const n=running||warm?sizes[block]:1;
  for(let r=-1;r<n;r++)for(const name of rotate(names,index+r+1)){
    const queries=steady?[jobs[r+1]]:jobs;
    const input=changing?queries.map(j=>structuredClone(j.origin)):null;
    const a=now();
    const {engine,s}=warm?plans[name]:start(spec,name,jobs.length,input?.[0]);
    const answers=queries.map((j,k)=>engine.advance(input?input[k]:s,j.t));
    const cost=Number(now()-a);
    if(r>=0)ns[name].push(cost);
    const auto=automatic.includes(name);
    if(auto){
      if(changing)for(const v of answers)assert(!["cached","prefix"].includes(v.work.route));
      routesAndStats(r>=0?policy:null,warm?last:{},engine,name,answers);
    }
    const law=forced.indexOf(name)>=2;
    if(law){
      const info=engine.info();
      assert.equal(info.accepted,info.reason==="");
      const key=(changing?"edits":"reset")+"."+name;
      if(!Object.hasOwn(accept,key))accept[key]=info.reason;
      assert.equal(accept[key],info.reason);
    }
    for(const [k,v] of answers.entries()){
      const j=queries[k];
      assert.deepEqual(input?input[k]:s,j.origin);
      assert.deepEqual(v.state,j.answer);
      assert.equal(v.hit,null);
      if(name==="native"){
        assert.equal(v.work.route,"native");
        assert.equal(v.work.cuts,j.cuts);
        assert.equal(v.work.skipped,0n);
      }
      if(law){
        const matched=engine.matches(j.origin);
        if(steady)assert.equal(matched,engine.info().accepted);
        if(matched)assert.equal(v.work.route,"feedback");
      }
    }
  }
  return {ns,policy};
}
function evaluate(group,id,index){
  const {spec,far,edits}=draw(group,id),program=hash(spec);
  const s=reset(spec),first=[reference(spec,s,far)];
  const series=[64,512,4096,Math.floor(far/4)].map(d=>reference(spec,s,d)).concat(first);
  const changed=edits.map((d,j)=>reference(spec,change(spec,j),d));
  const jobs={first,warm:first,series,changed,steady:changed.slice(0,6)},accept={},blocks={};
  assert.equal(new Set(changed.map(j=>encode(j.origin.parts.map(p=>p.x)))).size,changed.length);
  const facts={group,id,program,far,edits,digest:hash([series,changed]),cuts:[...series,...changed].map(j=>j.cuts),accept};
  for(const k of rotate(Object.keys(sizes),index))blocks[k]=measure(spec,k,jobs[k],index,accept);
  assert.equal(hash(spec),program);
  assert.equal(hash([series,changed]),facts.digest);
  return {facts,blocks};
}
const median=a=>a.slice().sort((x,y)=>x-y)[a.length>>1];
function summarize(rows){
  const summary={};
  for(const group of ["all",...groups]){
    const panel=rows.filter(r=>group==="all"||r.facts.group===group);
    for(const b of Object.keys(sizes)){
      function add(key,refs,candidate="axis"){
        const xs=panel.map(r=>{
          const s=r.blocks[b].ns;
          return Math.min(...refs.map(k=>median(s[k])))/median(s[candidate]);
        });
        const geo=Math.exp(xs.reduce((z,x)=>z+Math.log(x),0)/xs.length);
        const losses=panel.flatMap((r,i)=>xs[i]<1?[groups.indexOf(r.facts.group)*draws+r.facts.id]:[]);
        summary[group+"."+b+"."+key]=[Number(geo.toPrecision(12)),xs.filter(x=>x===1).length,losses];
      }
      add("previous",["lattice"]);
      add("direct",["oldLaw"],"law");
      add("native",["native"]);
      add("best",forced);
      if(b==="warm"){
        add("disabled",["oldDisabled"],"disabled");
        add("reuse",["disabled"]);
      }
    }
  }
  return summary;
}
function validate(data,truth){
  const fields=(o,keys)=>assert.deepEqual(Object.keys(o).sort(),keys.slice().sort());
  fields(data,["seed","host","rows","summary"]);
  assert.equal(data.seed,seed);
  fields(data.host,Object.keys(host));
  assert(Object.values(data.host).every(x=>typeof x==="string"&&x.length));
  assert.equal(data.host.threads,"1");
  assert.match(data.host.affinity,/^\d+$/);
  assert(Array.isArray(data.rows)&&data.rows.length===truth.length);
  for(const [i,{facts,blocks}] of data.rows.entries()){
    fields(data.rows[i],["facts","blocks"]);
    assert.deepEqual(facts,truth[i].facts);
    fields(blocks,Object.keys(sizes));
    for(const [b,{ns,policy}] of Object.entries(blocks)){
      const names=methods(b),n=sizes[b];
      fields(blocks[b],["ns","policy"]);
      fields(ns,names);
      fields(policy,names.filter(k=>automatic.includes(k)));
      for(const values of Object.values(ns)){
        assert(Array.isArray(values)&&values.length===n&&values.every(x=>Number.isSafeInteger(x)&&x>0));
      }
      for(const [k,x] of Object.entries(policy)){
        fields(x,["trace","counts","ns"]);
        for(const a of Object.values(x))assert(Array.isArray(a)&&a.length===n);
        const expected=truth[i].blocks[b].policy[k];
        for(let j=0;j<n;j++){
          const c=x.counts[j],p=x.ns[j],w=b==="warm"||b==="steady"?j:0;
          assert.equal(x.trace[j],expected.trace[w]);
          assert.deepEqual(c,expected.counts[w]);
          assert(c.every(v=>Number.isSafeInteger(v)&&v>=0)&&c[2]<=c[1]);
          assert(Array.isArray(p)&&p.length===3&&p.every(v=>Number.isSafeInteger(v)&&v>=0));
          assert(p.reduce((s,v)=>s+v,0)<=ns[k][j]);
          assert(c[1]||!p[0]);
          assert(c[3]||!p[1]);
          assert(c[4]||!p[2]);
        }
      }
    }
  }
  assert.deepEqual(data.summary,summarize(data.rows));
}
const rows=[];
for(const group of groups)for(let id=0;id<draws;id++){
  try{rows.push(evaluate(group,id,rows.length))}
  catch(e){console.error({seed,group,id});throw e}
}
if(running){
  const data={seed,host,rows,summary:summarize(rows)};
  validate(data,rows);
  console.log(encode(data));
}else{
  const data=JSON.parse(fs.readFileSync(file,"utf8"));
  validate(data,rows);
  const damage=[
    d=>d.seed+="x",d=>d.host.threads="2",d=>d.host.affinity="0-3",d=>d.rows.reverse(),d=>d.rows.pop(),
    d=>d.rows[1].facts.edits.reverse(),d=>d.rows[0].facts.digest="",d=>d.rows[4].facts.cuts[1]++,
    d=>d.rows.at(-1).facts.accept["reset.law"]+="!",d=>d.rows[0].blocks.first.ns.axis.pop(),
    d=>d.rows[1].blocks.warm.ns.disabled[2]=0,d=>delete d.rows[1].blocks.warm.ns.oldDisabled,
    d=>d.rows[0].blocks.warm.policy.axis.ns[2][0]=Number.MAX_SAFE_INTEGER,
    d=>d.rows[1].blocks.changed.policy.axis.counts[0][9]++,
    d=>d.rows[2].blocks.series.policy.lattice.trace[1]="NNNNQ",
    d=>d.rows[3].blocks.changed.policy.axis.trace[1]=d.rows[3].blocks.changed.policy.axis.trace[1].replace(/^./,c=>c==="O"?"N":"O"),
    d=>d.rows[0].blocks.changed.ns.axis.fill(2),d=>d.summary["all.changed.previous"][1]++,
    d=>d.rows[3].blocks.steady.policy.axis.trace[1]="C"
  ];
  for(const change of damage){
    const copy=structuredClone(data);
    change(copy);
    assert.throws(()=>validate(copy,rows));
  }
  console.log(encode({verified:rows.length,mutations:damage.length}));
}
