"use strict";
const S=require("../web/strata.js");
const {draw,oracle}=require("./depth.js");
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const fs=require("node:fs");
const [mode,seed,file]=process.argv.slice(2);
assert(seed&&["run","check"].includes(mode));
const now=()=>process.hrtime.bigint();
const encode=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?v.toString()+"n":v);
const hash=x=>createHash("sha256").update(encode(x)).digest("hex");
const median=xs=>xs.slice().sort((x,y)=>x-y)[xs.length>>1];
const count=16;
function run(id){
  const g=draw("scale/"+seed,id);
  const p=S.compile(g.spec),s=p.initial();
  for(const [j,x] of s.parts.entries())x.x=g.payload.slice(j,j+1);
  const a=now(),law=p.hierarchy(s),build=Number(now()-a);
  const info=law.info();
  assert(info.accepted&&info.depth===g.perm.length);
  const proof=law.proof();
  const metrics={id,depth:info.depth,periodBits:g.period.toString(2).length,slots:info.cells,
    events:info.signals,encodedBytes:Buffer.byteLength(encode(proof)),law:hash(proof)};
  const samples={build:[build],native:[],orbit:[],fold:[],wide:[],autoFirst:[]};
  const start=100000n+BigInt(71*id);
  const huge=g.first+g.period*(1n<<2033n);
  const digest=createHash("sha256");
  for(let i=-1;i<7;i++){
    const t=start+BigInt(i),u=huge+BigInt(i);
    const refs=[oracle(g,s,t),oracle(g,s,u)];
    digest.update(encode(refs));
    const jobs=[["native",p.native,t],["orbit",p.orbit,t],["fold",law.advance,t],["wide",law.advance,u],["autoFirst",(x,d)=>S.compile(g.spec).advance(x,d),t]];
    for(let j=0;j<jobs.length;j++){
      const [k,method,dt]=jobs[(i+1+j+id)%jobs.length];
      if(mode==="check"&&i>=0&&(k==="native"||k==="orbit"))continue;
      const a=now(),r=method(s,dt),ns=Number(now()-a);
      assert.deepEqual(r.state,refs[Number(dt===u)]);
      assert.equal(r.hit,null);
      if(i>=0)samples[k].push(ns);
    }
  }
  const z=p.session({uses:8}).advance(s,huge+3n);
  assert.equal(z.work.route,"hierarchy");
  assert.deepEqual(z.state,oracle(g,s,huge+3n));
  metrics.digest=digest.digest("hex");
  return {metrics,samples};
}
function summarize(rows){
  const summary=[];
  for(const depth of [4,9,17,33]){
    const xs=rows.filter(r=>r.metrics.depth===depth);
    const geo=f=>+Math.exp(xs.reduce((s,x)=>s+Math.log(f(x.samples)),0)/xs.length).toPrecision(10);
    const ratio=k=>geo(x=>median(x[k])/median(x.fold));
    const best=geo(x=>Math.min(median(x.native),median(x.orbit))/median(x.fold));
    const first=geo(x=>Math.min(median(x.native),median(x.orbit))/median(x.autoFirst));
    const times=Object.fromEntries(Object.keys(xs[0].samples).map(k=>[k,geo(x=>median(x[k]))]));
    summary.push({depth,times,first,vsNative:ratio("native"),vsOrbit:ratio("orbit"),vsBest:best});
  }
  return summary;
}
function verify(data,actual){
  assert.equal(data.seed,seed);
  assert.deepEqual(data.rows.map(x=>x.metrics),actual.map(x=>x.metrics));
  for(const {samples} of data.rows){
    assert.deepEqual(Object.keys(samples).sort(),["autoFirst","build","fold","native","orbit","wide"]);
    for(const [k,a] of Object.entries(samples)){
      assert(Array.isArray(a)&&a.length===(k==="build"?1:7));
      for(const n of a)assert(Number.isSafeInteger(n)&&n>0);
    }
  }
  assert.deepEqual(data.summary,summarize(data.rows));
}
const rows=Array.from({length:count},(_,i)=>run(i));
if(mode==="run"){
  const data={seed,rows,summary:summarize(rows)};
  verify(data,rows);
  console.log(JSON.stringify(data));
}else{
  const data=JSON.parse(fs.readFileSync(file,"utf8"));
  verify(data,rows);
  for(const mutate of [t=>t.rows[2].metrics.periodBits++,t=>t.rows[0].metrics.digest="",t=>t.rows[0].samples.fold.pop(),
    t=>t.rows[1].samples.wide.fill(1),t=>t.summary[2].vsBest*=2]){
    const c=structuredClone(data);mutate(c);assert.throws(()=>verify(c,rows));
  }
  console.log(JSON.stringify({graphs:rows.length,mutations:5}));
}
