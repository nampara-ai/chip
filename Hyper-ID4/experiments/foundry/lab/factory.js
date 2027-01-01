"use strict";
const assert=require("node:assert/strict");
const os=require("node:os");
const F=require("../web/factory.js");
const H=require("../../chronicle/app/factory.js");
const now=()=>process.hrtime.bigint();
function median(xs){
  const v=xs.slice().sort((a,b)=>a-b);
  return (v[(v.length-1)>>1]+v[v.length>>1])/2;
}
function panel({name,spec,delta,requests,wide},verify=false){
  const compileNs=[],constructNs=[];
  let p,host;
  for(let i=0;i<(verify?1:9);i++){
    let t=now();
    p=F.create(spec);
    compileNs.push(Number(now()-t));
    t=now();
    host=H.create(spec);
    constructNs.push(Number(now()-t));
  }
  const methods=wide?{advance:p.advance,automatic:host.advance}:
    {advance:p.advance,direct:p.direct,automatic:host.advance,scalar:host.scalar};
  const order=Object.keys(methods),times={},work={};
  for(const k of order)times[k]=[];
  const edits=Array.from({length:requests},(_,i)=>i?{cell:(i-1)%spec.length,lane:0,enabled:Math.floor((i-1)/spec.length)%2===1}:null);
  const z=p.initial();
  let expected=null,accounting=null;
  for(let j=-1;j<(verify?0:8);j++)for(let i=0;i<order.length;i++){
    const k=order[(i+j+order.length)%order.length];
    const method=methods[k],results=[];
    let s=z;
    const start=now();
    for(const edit of edits){
      if(edit)s=p.edit(s,edit);
      const r=method(s,delta);
      results.push(r);
      s=r.state;
    }
    const elapsed=Number(now()-start);
    const states=results.map(r=>r.state);
    if(expected)assert.deepEqual(states,expected);
    else expected=states;
    if(j>=0)times[k].push(elapsed);
    if(k==="direct"||k==="advance"){
      const logical=results.map(r=>[r.work.clocks,r.work.calls]);
      if(accounting)assert.deepEqual(logical,accounting);
      else accounting=logical;
    }
    const total={};
    for(const {work:counts} of results){
      for(const [key,value] of Object.entries(counts))total[key]=(total[key]??(typeof value==="bigint"?0n:0))+value;
    }
    if(work[k])assert.deepEqual(total,work[k]);
    else work[k]=total;
  }
  const medians=Object.fromEntries(Object.entries(times).map(([k,v])=>[k,median(v)]));
  return {name,spec,delta,requests,edits,images:p.images.length,rows:p.images.reduce((n,x)=>n+x.rows,0),
    compileNs,constructNs,compileMedianNs:median(compileNs),hostMedianNs:median(constructNs),
    queryNs:times,medianQueryNs:medians,work};
}

function scenarios(){
  return [
    {name:"short",spec:F.demo(),delta:1800n,requests:1},
    {name:"steady",spec:F.demo(),delta:180000n,requests:1},
    {name:"edits",spec:F.demo(4),delta:22500n,requests:8},
    {name:"irregular",spec:[{period:97,phase:6,lanes:[{period:103,phase:45,capacity:17},
      {period:139,phase:11,capacity:4096},{period:223,phase:90,capacity:65535}]}],delta:180000n,requests:1},
    {name:"wide",spec:F.demo(4),delta:1000000000000n,requests:1,wide:true}
  ];
}
const serial=x=>JSON.parse(JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v):v));
function benchmark(){
  const cases=scenarios().map(x=>panel(x));
  return serial({cpu:os.cpus()[0].model,node:process.version,platform:process.platform,arch:process.arch,cases});
}
function samples(xs,n,m){
  assert(Array.isArray(xs)&&xs.length===n);
  for(const x of xs)assert(Number.isSafeInteger(x)&&x>0);
  assert.equal(median(xs),m);
}
function check(report){
  const jobs=scenarios();
  assert.deepEqual(Object.keys(report).sort(),["arch","cases","cpu","node","platform"]);
  for(const k of ["cpu","node","platform","arch"])assert(typeof report[k]==="string"&&report[k].trim().length);
  assert(Array.isArray(report.cases)&&report.cases.length===jobs.length);
  function payload(row){
    const {compileNs,constructNs,compileMedianNs,hostMedianNs,queryNs,medianQueryNs,...rest}=row;
    return rest;
  }
  for(const [i,row] of report.cases.entries()){
    samples(row.compileNs,9,row.compileMedianNs);
    samples(row.constructNs,9,row.hostMedianNs);
    const methods=jobs[i].wide?["advance","automatic"]:["advance","automatic","direct","scalar"];
    assert.deepEqual(Object.keys(row.queryNs).sort(),methods);
    assert.deepEqual(Object.keys(row.medianQueryNs).sort(),methods);
    for(const k of methods)samples(row.queryNs[k],8,row.medianQueryNs[k]);
    assert.deepEqual(payload(row),serial(payload(panel(jobs[i],true))));
  }
  return {checked:jobs.length};
}
module.exports={benchmark,check};
if(require.main===module){
  const result=process.argv[2]==="--check"?check(JSON.parse(require("node:fs").readFileSync(process.argv[3],"utf8"))):benchmark();
  console.log(JSON.stringify(result,null,2));
}
