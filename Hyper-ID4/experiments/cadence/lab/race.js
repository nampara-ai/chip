"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {execFileSync}=require("node:child_process");
const fs=require("node:fs"),os=require("node:os");
const controls=require("../../foundry/evidence/factory.json").cases;
const trials=10,builds=6,draws=32,names=["repeat","varied","short","watch"];
const serial=v=>JSON.stringify(v,(_,x)=>typeof x==="bigint"?x.toString():x);
const digest=x=>createHash("sha256").update(serial(x)).digest("hex");
const now=()=>process.hrtime.bigint();
const elapsed=t=>Number(now()-t);
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const engine=k=>k?require("../web/cadence.js"):require("../../chronicle/app/factory.js");
const gcd=(a,b)=>b?gcd(b,a%b):a;
function stream(seed,id,kind,round){
  let i=0,bytes;
  return n=>{
    assert(Number.isSafeInteger(n)&&n>0&&n<2**32);
    for(;;){
      if(i%8===0)bytes=createHash("sha256").update(serial([seed,id,kind,round,i])).digest();
      const x=bytes.readUInt32LE(4*(i++%8));
      if(x<2**32-2**32%n)return x%n;
    }
  };
}
function blank(spec){
  return {t:0n,cells:spec.map(c=>({
    q:c.lanes.map(()=>0),turn:0,shipped:c.lanes.map(()=>0n),blocked:c.lanes.map(()=>0n),
    enabled:c.lanes.map(()=>true),packing:true,idle:0n,bus:0
  }))};
}
function make(seed,id){
  if(id<0){
    const {name,spec,edits,delta}=controls[~id];
    const fixed=[{state:blank(spec),commands:edits.map(edit=>({edit,dt:BigInt(delta)}))}];
    return {id,name,spec,fixed,panels:{repeat:[fixed]}};
  }
  const pick=stream(seed,id,"spec",0);
  const group=id%4,n=2**group+1+pick(2**group);
  const lanes=group?n:1+pick(2);
  const period=53+pick(140),used=new Set([period]);
  const spec=[{period,phase:pick(period),lanes:list(lanes,()=>{
    let p;
    do{p=47+pick(306)}while(used.has(p)||gcd(period,p)!==1);
    used.add(p);
    const capacity=[1,15,16,255,256,4095,4096,65535,1+pick(65535),2+pick(127)][pick(10)];
    return {period:p,phase:pick(p),capacity};
  })}];
  function prepare(kind,round){
    const r=stream(seed,id,kind,round);
    function incoming(){
      const s=blank(spec),c=s.cells[0];
      s.t=BigInt(r(2**30))+(r(2)?1n<<BigInt(54+r(138)):0n);
      c.turn=r(lanes);c.bus=r(16);c.idle=BigInt(r(2**20));
      c.q=spec[0].lanes.map(({capacity:k})=>[0,k,k-1,r(k+1)][r(4)]);
      c.shipped=c.q.map(()=>BigInt(r(2**20))<<64n);
      c.blocked=c.q.map(()=>BigInt(r(2**20))<<64n);
      c.enabled=c.q.map(()=>r(4)!==0);
      c.enabled[r(lanes)]=true;
      return s;
    }
    if(kind==="short")return list(8,()=>({state:incoming(),commands:[{dt:BigInt(1+r(period*8))}]}));
    const state=incoming();
    if(kind==="watch"){
      const event=["full","blocked","shipped"][(round+id)%3];
      return [{state,commands:[{dt:BigInt((25+r(376))*period+r(period)),watch:{cell:0,event}}]}];
    }
    const end=BigInt((1800+r(400))*period+r(period));
    const x=end*BigInt(20+r(21))/100n,y=end*BigInt(60+r(21))/100n;
    const gate=r(4)?{cell:0,lane:r(lanes)}:{cell:0};
    const enabled=gate.lane===undefined?true:state.cells[0].enabled[gate.lane];
    return [{state,commands:[{dt:x},{dt:y-x,edit:{...gate,enabled:!enabled}},{dt:end-y,edit:{...gate,enabled}}]}];
  }
  const fixed=[{state:blank(spec),commands:[{dt:BigInt((2000+pick(400))*period+pick(period))}]}];
  const samples=kind=>list(trials+1,i=>prepare(kind,i));
  return {id,name:"draw-"+id,spec,fixed,panels:{repeat:[fixed],varied:samples("varied"),short:samples("short"),watch:samples("watch")}};
}
function run(p,batch){
  const out=[];
  for(const task of batch){
    let s=task.state;
    for(const c of task.commands){
      if(c.edit)s=p.edit(s,c.edit);
      const reply=p.advance(s,c.dt,c.watch);
      out.push(reply);
      s=reply.state;
    }
  }
  return out;
}
const view=(out,k)=>out.map(r=>{
  const s=r.state,hit=r.hit;
  const state=[s.t,s.cells.map(x=>[x.q,x.turn,x.shipped,x.blocked,x.enabled,x.packing,x.idle,x.bus])];
  return [state,hit?[hit.t,hit.cell,hit.event,hit.lanes]:null,k?[r.work.calls,r.work.clocks]:null];
});
function isolated(seed,id,k){
  const {spec,fixed}=make(seed,id),t0=now(),api=engine(k),t1=now();
  const p=api.create(spec),t2=now(),out=run(p,fixed),t3=now();
  return {timings:[Number(t1-t0),Number(t2-t1),Number(t3-t2)],result:digest(view(out,k))};
}
function subprocess(seed,id,k,ref){
  const line=execFileSync(process.execPath,[__filename,"isolated",seed,String(id),String(k)],{encoding:"utf8",timeout:60000});
  const report=JSON.parse(line);
  assert.equal(report.result,digest(view(ref,k)));
  return report.timings;
}
function compare(out,expected,k){
  assert.equal(out.length,expected.length);
  for(let j=0;j<out.length;j++){
    const x=out[j],y=expected[j];
    assert.deepEqual(x.state,y.state);
    assert.deepEqual(x.hit,y.hit);
    assert(Number.isSafeInteger(x.work.blocks)&&x.work.blocks>=0);
    if(k){
      assert.equal(x.work.calls,y.work.calls);
      assert.equal(x.work.clocks,y.work.clocks);
    }
  }
}
function pair(index,f){
  const a=index&1,b=a^1,ret=[];
  ret[a]=f(a);
  ret[b]=f(b);
  return ret;
}
function execute(job,seed,stored){
  const {spec,id,name,panels,fixed}=job,hash=digest(job);
  const actual=stored===undefined;
  const oracle=require("../../foundry/web/factory.js").create(spec);
  const refs=Object.fromEntries(Object.entries(panels).map(([k,batches])=>[k,batches.map(x=>run(oracle,x))]));
  const reference=refs.repeat[0];
  const outputs=digest(Object.values(refs).map(batches=>batches.map(x=>view(x,1))));
  const loaded=actual?pair(id,k=>subprocess(seed,id,k,reference)):stored.loaded;
  const plans=[],cold=[];
  for(let j=0;j<builds;j++){
    const results=[];
    cold.push(pair(j+id,k=>{
      const api=engine(k);
      const t=now(),p=api.create(spec),constructed=now(),answer=run(p,fixed),first=elapsed(constructed);
      results[k]=answer;
      plans[k]=p;
      return [Number(constructed-t),first];
    }));
    results.forEach((x,k)=>compare(x,reference,k));
  }
  const raw={},work={};
  for(const [j,kind] of Object.keys(panels).entries()){
    const times=[],stats={queries:0,hits:0,calls:0n,clocks:0n,blocks:[0,0]};
    for(let t=0;t<=trials;t++){
      const index=kind==="repeat"?0:t;
      const batch=panels[kind][index],expected=refs[kind][index];
      const out=[];
      const ns=pair(id+j+t,k=>{
        const start=now(),answers=run(plans[k],batch),duration=elapsed(start);
        out[k]=answers;
        return duration;
      });
      out.forEach((v,k)=>compare(v,expected,k));
      if(!t)continue;
      for(const y of expected){
        stats.queries++;stats.hits+=Number(!!y.hit);
        stats.calls+=y.work.calls;stats.clocks+=y.work.clocks;
      }
      for(const k of [0,1])for(const r of out[k])stats.blocks[k]+=r.work.blocks;
      times.push(ns);
    }
    raw[kind]=times;work[kind]=stats;
  }
  assert.equal(hash,digest(job));
  const data={loaded,cold:actual?cold:stored.cold,raw:actual?raw:stored.raw};
  const result={name,lanes:spec.map(x=>x.lanes.length),hash,outputs,work,...data};
  const row=JSON.parse(serial(result));
  row.summary=score(row,id);
  if(stored)assert.deepEqual(row,stored);
  return row;
}
function median(values){
  const v=values.slice().sort((a,b)=>a-b);
  return (v[(v.length-1)>>1]+v[v.length>>1])/2;
}
function measurements(matrix,n,m){
  assert(Array.isArray(matrix)&&matrix.length===n);
  for(const row of matrix){
    assert(Array.isArray(row)&&row.length===m);
    assert(row.every(t=>Number.isSafeInteger(t)&&t>0));
  }
}
const sum=a=>a.reduce((x,y)=>x+y,0);
function block(times){
  return [median(times.map(x=>x[0])),median(times.map(x=>x[1])),median(times.map(x=>x[0]/x[1]))];
}
function score(row,id){
  measurements(row.loaded,2,3);
  assert(Array.isArray(row.cold)&&row.cold.length===builds);
  for(const x of row.cold)measurements(x,2,2);
  const summary={process:row.loaded.map(sum),create:[0,1].map(k=>median(row.cold.map(t=>t[k][0]))),
    first:[0,1].map(k=>median(row.cold.map(t=>t[k][1]))),total:block(row.cold.map(pair=>pair.map(sum)))};
  assert.deepEqual(Object.keys(row.raw),id<0?["repeat"]:names);
  for(const k of Object.keys(row.raw)){
    measurements(row.raw[k],trials,2);
    summary[k]=block(row.raw[k]);
  }
  return summary;
}
const geomean=xs=>Math.exp(sum(xs.map(x=>Math.log(x)))/xs.length);
function summarize(rows){
  const blind=rows.slice(controls.length);
  const metrics={};
  for(const k of ["process","total",...names]){
    const ratios=blind.map(row=>k==="process"?row.summary.process[0]/row.summary.process[1]:row.summary[k][2]);
    const drop=ratios.map((_,i)=>geomean(ratios.filter((_,j)=>i!==j)));
    metrics[k]={geomean:geomean(ratios),wins:ratios.filter(x=>x>1).length,losses:ratios.filter(x=>x<1).length,
      ties:ratios.filter(x=>x===1).length,range:[Math.min(...ratios),Math.max(...ratios)],
      leaveOneOut:[Math.min(...drop),Math.max(...drop)],
      strata:list(4,j=>geomean(ratios.filter((_,i)=>i%4===j)))};
  }
  return metrics;
}
function header(){
  const affinity=fs.readFileSync("/proc/self/status","utf8").match(/Cpus_allowed_list:\s*([^\n]+)/)[1].trim();
  return {node:process.version,cpu:os.cpus()[0].model,platform:process.platform,arch:process.arch,affinity,
    threads:process.env.OMP_NUM_THREADS??"unset"};
}
function shape(data,seed){
  assert.equal(data.seed,seed);
  assert.equal(data.version,1);
  assert.equal(data.rows.length,controls.length+draws);
  const {metadata}=data;
  assert.deepEqual(Object.keys(metadata),["node","cpu","platform","arch","affinity","threads"]);
  for(const x of Object.values(metadata))assert(typeof x==="string"&&x.trim());
  assert.equal(metadata.threads,"1");
  assert(/^\d+$/.test(metadata.affinity));
  data.rows.forEach((row,i)=>{
    const id=i-controls.length;
    assert.equal(row.name,id<0?controls[~id].name:"draw-"+id);
    assert.deepEqual(row.summary,score(row,id));
  });
  assert.deepEqual(data.summary,summarize(data.rows));
  assert.equal(data.checksum,digest([metadata,seed,data.rows]));
}
function audit(data,seed){
  shape(data,seed);
  const faults=[
    x=>x.rows.pop(),
    x=>x.rows[0].loaded[0][1]++,
    x=>x.rows.at(-1).cold.pop(),
    x=>x.rows.at(-1).raw.varied.pop(),
    x=>x.rows.at(-1).raw.varied[0][1]=0,
    x=>x.rows.at(-1).raw.short[3][0]=1.5,
    x=>x.rows[4].work.repeat.clocks="0",
    x=>x.rows[3].outputs="",
    x=>x.rows[1].summary.repeat[2]++,
    x=>x.summary.varied.geomean++,
    x=>x.seed+="x"
  ];
  for(const fault of faults){
    const m=structuredClone(data);fault(m);
    assert.throws(()=>shape(m,seed),assert.AssertionError);
  }
  return faults.length;
}
function campaign(seed,stored){
  assert(typeof seed==="string"&&seed.length);
  if(stored)shape(stored,seed);
  const rows=list(controls.length+draws,i=>execute(make(seed,i-controls.length),seed,stored?.rows[i]));
  const metadata=stored?.metadata??header();
  const data={version:1,metadata,seed,rows,summary:summarize(rows),checksum:digest([metadata,seed,rows])};
  if(stored)assert.deepEqual(data,stored);
  const rejected=audit(data,seed);
  return stored?{checked:rows.length,rejected}:data;
}
if(require.main===module){
  const [mode,a,b]=process.argv.slice(2);
  const result=mode==="isolated"?isolated(a,Number(b),Number(process.argv[5])):
    mode==="check"?campaign(b,JSON.parse(fs.readFileSync(a,"utf8"))):campaign(mode);
  console.log(JSON.stringify(result));
}
module.exports={make,campaign};
