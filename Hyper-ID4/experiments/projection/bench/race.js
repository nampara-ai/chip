"use strict";
const assert=require("node:assert/strict");
const crypto=require("node:crypto");
const fs=require("node:fs");
const os=require("node:os");
const {execFileSync}=require("node:child_process");
const {direct,tick,vector}=require("../../dispatch/tests/yard.js");
const Railway=require("../../dispatch/web/model.js");
const dispatch=require("../../dispatch/web/compiler.js");
const suite=process.argv[2];
assert.ok(["main","short","long"].includes(suite));
const methods=suite==="main"?["direct","whole","parts","dispatch","auto","project"]:
  ["whole","dispatch","auto","reused","project","merged"];
const names={D:"direct",W:"whole",P:"parts",S:"sparse",L:"dense",G:"project.parts",J:"project.whole"};
const codes=Object.fromEntries(Object.entries(names).map(([k,v])=>[v,k]));
const domain=m=>["direct","whole","parts"].includes(m);
const square=[0,1,5,2,4,3];
const horizon=suite==="short"?10000:100000,reuses=suite==="long"?63:5,layouts=suite==="long"?1:65,rounds=7;
const isolatedRounds=suite==="long"?0:rounds-1;
const hash=x=>crypto.createHash("sha256").update(x).digest();
const digest=x=>hash(JSON.stringify(x)).toString("hex");
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const clock=process.hrtime.bigint;

function layout(seed,i){
  let seq=0;
  const draw=n=>Math.floor(n*hash(seed+"/"+i+"/"+seq++).readUInt32LE()/4294967296);
  const d=direct();
  function populate(y){
    y.q.fill(0);
    for(let n=1+draw(15);n;n--)y.q[draw(8)]++;
  }
  if(i){
    populate(d);
    for(let j=0;j<8;j++){
      d.delay[j]=1+draw(12);
      d.open[j]=draw(8)!==0;
    }
    if(i%4===2||i%4===3)d.next[1]=6;
    if(i%4===3||i%4===0)d.next[5]=2;
  }
  const starts=[d];
  while(starts.length<=reuses){
    const y=clone(d);
    populate(y);
    if(starts.some(a=>a.q.every((q,k)=>q===y.q[k])))continue;
    y.left=y.delay.map(draw);
    starts.push(y);
  }
  const board=Railway.board(d.next,d.open,d.visibility);
  const initial=starts.map(vector);
  const wants=starts.map(y=>oracle(y,board));
  return {starts,initial,board,wants,signature:digest(wants.map(canonical))};
}
function canonical(r){
  return [r.elapsed,r.states.map(s=>[s.pc,s.regs,s.flags,s.ram]),r.hits.map(String),r.counts];
}
function oracle(d,board){
  const pending=d.q.slice(),ready=d.left.slice(),sent=Array(8).fill(0),last=Array(8).fill(-1),residual=Array(8).fill(0);
  for(let t=0;t<horizon;t++){
    for(let i=0;i<8;i++){
      if(d.open[i]&&pending[i]&&ready[i]<=t){
        last[i]=t;
        pending[i]--;
        ready[i]=t+d.delay[i];
        sent[i]++;
      }
      residual[i]=pending[i];
    }
    for(let i=0;i<8;i++)if(last[i]===t)pending[d.next[i]]++;
  }
  const states=pending.map((q,i)=>{
    const pulse=last[i]===horizon-1,own=residual[i];
    const flags=(pulse&&own===7?8:0)|(own&8?4:0)|2|(own===0?1:0);
    return {pc:32*horizon%256,regs:(pulse?0x110:0x10)|own,flags,
      ram:[q,Math.max(ready[i]-horizon,0),d.delay[i]-1,+d.open[i],...Array(12).fill(0)]};
  });
  assert.equal(sum(pending),sum(d.q));
  assert.deepEqual(board.wires.map(w=>[w.source,w.target]),d.next.flatMap((j,i)=>d.open[i]?[[i,j]]:[]));
  return {states,hits:Array(8).fill(0n),elapsed:horizon*27,counts:board.wires.map(w=>sent[w.source])};
}
function clone(d){
  return {...d,q:d.q.slice(),left:d.left.slice(),regs:d.regs.slice(),flags:d.flags.slice(),sent:d.sent.slice()};
}
function partition(d){
  const ids=d.q.map((_,i)=>i);
  for(let i=0;i<ids.length;i++)if(d.open[i]){
    const from=ids[d.next[i]],to=ids[i];
    for(let j=0;j<ids.length;j++)if(ids[j]===from)ids[j]=to;
  }
  return Array.from(new Set(ids),id=>ids.flatMap((a,j)=>a===id?[j]:[]));
}
function fold(d,members,n){
  const mark=new Uint8Array(d.q.length),pulse=mark.slice(),before=d.sent.slice();
  const {q,left,next,open,delay,sent,regs,flags}=d;
  for(const i of members)mark[i]=q[i]|left[i]<<4;
  let span=1,base=0,skipped=0,search=true;
  for(let t=1;t<=n;t++){
    for(const i of members){
      const send=Number(open[i]&&left[i]===0&&q[i]>0);
      q[i]-=send;
      pulse[i]=send;
      sent[i]+=send;
      left[i]=send?delay[i]-1:Math.max(0,left[i]-1);
      if(t===n){
        regs[i]=16+256*send+q[i];
        flags[i]=2+Number(q[i]===0)+4*Number(q[i]>=8)+8*Number(send&&q[i]===7);
      }
    }
    for(const i of members)if(pulse[i])q[next[i]]++;
    if(!search||t===n)continue;
    let same=true;
    for(const i of members)if(mark[i]!==((left[i]<<4)|q[i])){same=false;break}
    if(same){
      const period=t-base,extra=Math.floor((n-1-t)/period);
      for(const i of members)sent[i]+=(sent[i]-before[i])*extra;
      skipped=period*extra;
      t+=skipped;
      search=false;
    }else if(t-base===span){
      base=t;span*=2;
      for(const i of members){
        mark[i]=q[i]|left[i]<<4;
        before[i]=sent[i];
      }
    }
  }
  return (n-skipped)*members.length;
}
function build(method,layout,projection){
  const {starts,initial,board}=layout;
  if(!domain(method)){
    const compiler=method==="dispatch"?dispatch:projection;
    const policy=method==="project"?"project":method==="merged"?"whole":"auto";
    const plan=method==="reused"?compiler.compile(board.devices,board.wires,policy,{uses:reuses+1}):
      compiler.compile(board.devices,board.wires,policy);
    return k=>plan.run(initial[k],horizon*27);
  }
  const pieces=method==="direct"?null:method==="parts"?partition(starts[0]):[starts[0].q.map((_,i)=>i)];
  return k=>{
    const y=clone(starts[k]);
    let steps=0;
    if(method==="direct"){
      tick(y,horizon);
      steps=8*horizon;
    }else{
      for(const part of pieces)steps+=fold(y,part,horizon);
      y.beat=horizon;
    }
    return {states:vector(y),hits:Array(8).fill(0n),elapsed:y.beat*27,counts:board.wires.map(w=>y.sent[w.source]),
      work:{steps,folded:8*horizon-steps,compiled:0,mode:method}};
  };
}
function methodAt(round,i,j){
  return methods[(round+i+square[j])%methods.length];
}
function measure(round,i,method,input,projection){
  const answers=new Array(reuses+1),stamps=new Array(reuses+3);
  stamps[0]=clock();
  const run=build(method,input,projection);
  stamps[1]=clock();
  answers[0]=run(0);
  stamps[2]=clock();
  for(let j=0;j<reuses;j++){
    const k=(j+round)%reuses+1;
    answers[k]=run(k);
    stamps[j+3]=clock();
  }
  const work=[0,0,0,0,0,0];
  const modes=[];
  for(const [k,r] of answers.entries()){
    const {states,hits,elapsed,counts}=r;
    assert.deepEqual({states,hits,elapsed,counts},input.wants[k]);
    const counters=[r.work.steps,r.work.compiled??0,r.work.folded];
    assert.ok(counters.every(n=>Number.isSafeInteger(n)&&n>=0));
    const scale=domain(method)?1:27;
    assert.equal(sum(counters),horizon*8*scale);
    for(let n=0;n<3;n++)work[(k?3:0)+n]+=counters[n];
    const mode=r.work.mode==="project"?"project."+r.work.variant:r.work.mode;
    assert.ok(Object.hasOwn(codes,mode));
    modes.push(codes[mode]);
  }
  const span=stamps.slice(1).map((t,k)=>Number(t-stamps[k]));
  return [round,i,method,span,Number(stamps[2]-stamps[0]),Number(stamps.at(-1)-stamps[0]),
    work,modes.join(""),digest(answers.map(canonical))];
}
function rowCheck(row,round,i,m,signature){
  assert.ok(Array.isArray(row));
  const [r,idx,method,span,cold,total,work,modes,witness]=row;
  assert.equal(row.length,9);
  assert.equal(r,round);
  assert.equal(idx,i);
  assert.equal(method,m);
  assert.ok(Array.isArray(span)&&span.length===reuses+2);
  assert.ok([...span,cold,total].every(t=>Number.isSafeInteger(t)&&t>=0));
  assert.equal(span[0]+span[1],cold);
  assert.equal(sum(span),total);
  assert.ok(cold>0&&total>cold);
  assert.ok(Array.isArray(work)&&work.length===6&&work.every(n=>Number.isSafeInteger(n)&&n>=0));
  const scale=domain(method)?1:27;
  for(const start of [0,3]){
    const [steps,compiled,folded]=work.slice(start,start+3);
    assert.equal(steps+compiled+folded,8*horizon*scale*(start?reuses:1));
    assert.ok(steps+compiled>0);
    if(scale===1||method==="dispatch")assert.equal(compiled,0);
    if(method==="direct")assert.equal(folded,0);
  }
  assert.ok(typeof modes==="string"&&modes.length===1+reuses);
  for(const mode of modes){
    if(scale===1)assert.equal(names[mode],method);
    else if(method==="dispatch")assert.equal(names[mode],"sparse");
    else if(method==="merged")assert.ok("LSJ".includes(mode));
    else assert.ok("LSJG".includes(mode));
  }
  assert.equal(work[1]>0,"JG".includes(modes[0]));
  assert.equal(work[4]>0,/[JG]/.test(modes.slice(1)));
  assert.equal(witness,signature);
}
function mutations(row,signature){
  let detected=0;
  function corrupt(edit){
    const bad=structuredClone(row);
    edit(bad);
    assert.throws(()=>rowCheck(bad,row[0],row[1],row[2],signature),assert.AssertionError);
    detected++;
  }
  corrupt(r=>r.pop());
  corrupt(r=>r.push(0));
  corrupt(r=>r[0]++);
  corrupt(r=>r[1]++);
  corrupt(r=>r[2]="unknown");
  for(let j=0;j<reuses+2;j++)corrupt(r=>r[3][j]++);
  corrupt(r=>r[3][2]=-1);
  corrupt(r=>r[3][1]=0.5);
  corrupt(r=>r[4]++);
  corrupt(r=>r[5]++);
  for(let j=0;j<6;j++)corrupt(r=>r[6][j]++);
  corrupt(r=>r[7]="?"+r[7].slice(1));
  corrupt(r=>r[7]=r[7].slice(1));
  corrupt(r=>r[7]=("JG".includes(r[7][0])?"S":"J")+r[7].slice(1));
  corrupt(r=>r[8]="?");
  return detected;
}
function median(xs){
  const a=xs.slice().sort((x,y)=>x-y),k=Math.floor(a.length/2);
  return (a[k]+a[Math.floor((a.length-1)/2)])/2;
}
function stats(v){
  if(v.length===1)return {default:v[0]};
  return {default:v[0],fresh_min:Math.min(...v.slice(1)),fresh_median:median(v.slice(1)),fresh_max:Math.max(...v.slice(1))};
}
const fields=["build","first","cold","warm","trajectory"];
if(suite==="long")fields.push("last32");
function values(row){
  const [,,,spans,cold,total]=row;
  return [spans[0],spans[1],cold,(total-cold)/reuses,total,sum(spans.slice(-32))/32];
}
function report(data,seed,inputs){
  const {rows}=data;
  assert.equal(data.seed,seed);
  assert.equal(data.suite,suite);
  assert.equal(data.beats,horizon);
  assert.equal(data.reuses,reuses);
  assert.equal(data.rounds,rounds);
  assert.deepEqual(data.methods,methods);
  assert.equal(rows.length,rounds*methods.length*inputs.length);
  assert.equal(data.signatures,digest(inputs.map(x=>x.signature)));
  assert.match(data.affinity,/^\d+$/);
  assert.ok(["node","cpu","kernel"].every(k=>typeof data[k]==="string"&&data[k].length>0));
  const buckets=Object.fromEntries(methods.map(m=>[m,inputs.map(()=>[])]));
  const probes=Object.fromEntries(methods.filter(m=>!domain(m)&&m!=="dispatch").map(m=>[m,{}]));
  let n=0,rejected=0;
  for(let r=0;r<rounds;r++)for(const [i,input] of inputs.entries())for(let j=0;j<6;j++){
    const row=rows[n++],m=methodAt(r,i,j);
    rowCheck(row,r,i,m,input.signature);
    if(!r&&!i)rejected+=mutations(row,input.signature);
    if(!r)continue;
    const [,,,,,,work,modes]=row;
    buckets[m][i].push(values(row));
    if(m in probes){
      const p=probes[m];
      p.coldCompiled=(p.coldCompiled||0)+Number(work[1]>0);
      p.warmBatchCompiled=(p.warmBatchCompiled||0)+Number(work[4]>0);
      for(const mode of modes)p[names[mode]]=(p[names[mode]]||0)+1;
    }
  }
  assert.equal(data.isolated.length,isolatedRounds*methods.length);
  const isolated={};
  for(let r=1;r<=isolatedRounds;r++)for(let j=0;j<methods.length;j++){
    const m=methodAt(r,0,j),row=data.isolated[(r-1)*methods.length+j];
    rowCheck(row,r,0,m,inputs[0].signature);
    (isolated[m]??=[]).push(values(row));
  }
  const process_first_default_ns={};
  for(const [method,samples] of Object.entries(isolated)){
    process_first_default_ns[method]=Object.fromEntries(fields.map((field,k)=>[field,median(samples.map(a=>a[k]))]));
  }
  const timing={},paired={},units={};
  for(const m of methods){
    units[m]=[0,1,2,3,4,5].map(j=>median(rows.filter(r=>r[0]&&(r[1]||inputs.length===1)&&r[2]===m).map(r=>r[6][j])));
  }
  for(const [k,field] of fields.entries()){
    const avg=Object.fromEntries(methods.map(m=>[m,buckets[m].map(sets=>{
      assert.equal(sets.length,rounds-1);
      return median(sets.map(r=>r[k]));
    })]));
    timing[field]=Object.fromEntries(methods.map(m=>[m,stats(avg[m])]));
    if(k<2||inputs.length===1)continue;
    paired[field]={};
    for(const target of ["auto","project","reused","merged"].filter(m=>methods.includes(m))){
      const reference=avg[target].slice(1);
      assert.ok(reference.every(t=>t>0));
      const results=paired[field][target]={};
      for(const m of methods)if(m!==target){
        const ratios=avg[m].slice(1).map((v,i)=>v/reference[i]);
        results[m]={medianRatioToTarget:median(ratios),targetWins:ratios.filter(x=>x>1).length,ties:ratios.filter(x=>x===1).length};
      }
    }
  }
  return {rows:n,isolatedRows:data.isolated.length,requests:(n+data.isolated.length)*(1+reuses),rejected,signatures:data.signatures,probes,units,process_first_default_ns,timing_ns:timing,paired};
}
function inputsOf(inputs){
  return hash(JSON.stringify(inputs,(_,x)=>typeof x==="bigint"?String(x):x)).toString("hex");
}
function race(seed,inputs,source){
  const before=inputsOf(inputs);
  const projection=require("../web/projection.js");
  const affinity=fs.readFileSync("/proc/self/status","utf8").match(/^Cpus_allowed_list:\s*(.*)$/m)[1];
  assert.match(affinity,/^\d+$/);
  const metadata={suite,seed,beats:horizon,reuses,rounds,methods,affinity,cpu:os.cpus()[0].model,node:process.version,
    kernel:os.release(),signatures:digest(inputs.map(x=>x.signature))};
  const rows=[];
  for(let r=0;r<rounds;r++)for(const [i,input] of inputs.entries())for(let j=0;j<6;j++)
    rows.push(measure(r,i,methodAt(r,i,j),input,projection));
  assert.equal(inputsOf(inputs),before);
  const isolated=[];
  for(let r=1;r<=isolatedRounds;r++)for(let j=0;j<methods.length;j++){
    const args=[__filename,suite,"isolated",source,String(r),methodAt(r,0,j)];
    isolated.push(JSON.parse(execFileSync(process.execPath,args,{encoding:"utf8"})));
  }
  return {...metadata,isolated,rows};
}
const [mode,source,archive,method]=process.argv.slice(3);
assert.ok(["audit","measure","verify","isolated","replay"].includes(mode));
const seed=fs.readFileSync(source,"utf8").trim();
assert.match(seed,/^[0-9a-f]{64}$/);
if(mode==="isolated"){
  const inputs=layout(seed,0);
  const projection=require("../web/projection.js");
  console.log(JSON.stringify(measure(+archive,0,method,inputs,projection)));
}else{
  const inputs=Array.from({length:mode==="audit"?Math.min(4,layouts):layouts},(_,i)=>layout(seed,i));
  if(mode==="replay"){
    const before=inputsOf(inputs);
    const projection=require("../web/projection.js");
    let count=0;
    for(const [i,input] of inputs.entries())for(const m of methods){
      rowCheck(measure(1,i,m,input,projection),1,i,m,input.signature);
      count+=reuses+1;
    }
    assert.equal(inputsOf(inputs),before);
    console.log(JSON.stringify({requests:count,signatures:digest(inputs.map(x=>x.signature))}));
  }else{
    const data=mode==="verify"?JSON.parse(fs.readFileSync(archive,"utf8")):race(seed,inputs,source);
    const summary=report(data,seed,inputs);
    if(mode==="measure"){
      const {rows,...meta}=data;
      console.log(JSON.stringify(meta).slice(0,-1)+',"rows":[\n'+rows.map(r=>JSON.stringify(r)).join(",\n")+"\n]}");
    }else if(mode==="verify")console.log(JSON.stringify(summary,null,2));
    else console.log(JSON.stringify({rows:summary.rows,requests:summary.requests,rejected:summary.rejected,probes:summary.probes}));
  }
}
