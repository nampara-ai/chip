"use strict";
const {direct,tick,vector,compile}=require("./yard.js");
const Railway=require("../web/model.js");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const crypto=require("node:crypto");
const os=require("node:os");

const methods=["direct","whole","parts","auto"];
const hash=x=>crypto.createHash("sha256").update(x).digest();
const seed=fs.readFileSync(process.argv[2],"utf8").trim();
assert.match(seed,/^[0-9a-f]{64}$/);
const horizon=100000;
function layout(i){
  const d=direct();
  if(!i)return d;
  let seq=0;
  const draw=n=>Math.floor(n*hash(seed+"/"+i+"/"+seq++).readUInt32LE()/4294967296);
  d.q.fill(0);
  for(let n=1+draw(15);n;n--)d.q[draw(8)]++;
  for(let j=0;j<8;j++){
    d.delay[j]=1+draw(12);
    d.open[j]=draw(8)!==0;
  }
  if(i%4===2||i%4===3)d.next[1]=6;
  if(i%4===3||i%4===0)d.next[5]=2;
  return d;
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
function run(method,input,beats){
  const {d,board,initial}=input;
  if(method==="auto"){
    const plan=compile(board.devices,board.wires);
    const r=plan.run(initial,beats*27);
    const sent=Array(8).fill(0);
    for(const [i,w] of board.wires.entries())sent[w.source]=r.counts[i];
    return [r.states,sent,r.elapsed/27,r.work.steps,r.work.groups];
  }
  const y=clone(d);
  let executed=0,count=1;
  if(method==="direct"){
    tick(y,beats);
    executed=8*beats;
  }else{
    const pieces=method==="whole"?[y.q.map((_,i)=>i)]:partition(y);
    count=pieces.length;
    for(const a of pieces)executed+=fold(y,a,beats);
    y.beat=beats;
  }
  return [vector(y),y.sent,y.beat,executed,count];
}
function prepare(i){
  const d=layout(i);
  const input={d,board:Railway.board(d.next,d.open,d.visibility),initial:vector(d)};
  const wish=run("direct",input,horizon).slice(0,3);
  const digest=hash(JSON.stringify(wish)).toString("hex");
  return {input,wish,digest};
}
function measure(){
  const records=[];
  const inputs=Array.from({length:65},(_,i)=>prepare(i));
  const now=process.hrtime.bigint;
  for(let trial=0;trial<6;trial++)for(const [i,{input,wish,digest}] of inputs.entries()){
    for(let k=0;k<4;k++){
      const method=methods[(k+i+trial)%4],begin=now();
      const result=run(method,input,horizon);
      const ns=Number(now()-begin);
      assert.deepEqual(result.slice(0,3),wish);
      records.push([i,trial,method,ns,result[3],result[4],digest]);
    }
  }
  return {seed,methods,horizon,cpu:os.cpus()[0].model,node:process.version,
    affinity:fs.readFileSync("/proc/self/status","utf8").match(/^Cpus_allowed_list:\s*(.*)$/m)[1],records};
}
function median(xs){
  const a=xs.slice().sort((x,y)=>x-y),j=Math.floor(a.length/2);
  return (a[j]+a[Math.floor((a.length-1)/2)])/2;
}
function report(data){
  assert.equal(data.seed,seed);
  assert.equal(data.horizon,horizon);
  assert.deepEqual(data.methods,methods);
  assert.equal(data.records.length,6*65*4);
  const seen=Object.fromEntries(methods.map(m=>[m,[]]));
  const counts=[];
  for(let i=0;i<65;i++){
    const {input,wish,digest}=prepare(i);
    const parts=partition(input.d).length;
    counts.push(parts);
    for(const [j,m] of methods.entries()){
      const r=run(m,input,horizon);
      assert.deepEqual(r.slice(0,3),wish);
      if(j>=2)assert.equal(r[4],parts);
      const times=[];
      for(let trial=0;trial<6;trial++){
        const idx=(trial*65+i)*4+((j-i-trial)&3);
        const row=data.records[idx],ns=row[3];
        assert.ok(Number.isSafeInteger(ns)&&ns>0);
        assert.deepEqual(row,[i,trial,m,ns,r[3],r[4],digest]);
        if(trial)times.push(ns);
      }
      seen[m].push(median(times));
    }
  }
  const results={samples:data.records.length,layouts:counts.length,groups:[Math.min(...counts),Math.max(...counts)]};
  for(const m of methods){
    const [original,...rest]=seen[m],ratios=rest.map((t,i)=>t/seen.auto[i+1]);
    results[m]={default_ns:original,min_ns:Math.min(...rest),median_ns:median(rest),max_ns:Math.max(...rest),
      fasterThanAuto:ratios.filter(x=>x<1).length,ties:ratios.filter(x=>x===1).length,
      medianRatioToAuto:median(ratios)};
  }
  return results;
}
if(process.argv[3])console.log(JSON.stringify(report(JSON.parse(fs.readFileSync(process.argv[3]))),null,2));
else{
  const {records,...meta}=measure();
  console.log(JSON.stringify(meta).slice(0,-1)+',"records":[\n'+records.map(r=>JSON.stringify(r)).join(",\n")+"\n]}");
}
