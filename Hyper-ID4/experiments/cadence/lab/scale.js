"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const fs=require("node:fs");
const Host=require("../../chronicle/app/factory.js");
const Foundry=require("../../foundry/web/factory.js");
const Cadence=require("../web/cadence.js");
const {compare,projection}=require("../tests/oracle.js");
const json=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v):v);
const digest=x=>createHash("sha256").update(json(x)).digest("hex");
const vector=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const orders=[[0,1,2],[2,1,0],[1,2,0],[0,2,1],[2,0,1],[1,0,2]];
const now=()=>process.hrtime.bigint();
function median(xs){
  const x=xs.slice().sort((a,b)=>a-b);
  return (x[5]+x[6])/2;
}
function summary(rows){
  const collect=f=>{
    const ratios=rows.map(f);
    return {geomean:Math.exp(ratios.reduce((a,x)=>a+Math.log(x),0)/rows.length),
      wins:ratios.filter(x=>x>1).length,min:Math.min(...ratios),max:Math.max(...ratios)};
  };
  return {overHost:collect(x=>x.overHost),overWindow:collect(x=>x.overWindow),rotations:rows.reduce((a,x)=>a+x.work.rotation,0)};
}
function run(seed,id,stored){
  let j=0;
  const pick=m=>Number(BigInt("0x"+digest([seed,"scale",id,j++]))%BigInt(m));
  const n=2+pick(6),d=31+pick(17),k=n*d,phase=id%2?d-1:pick(d);
  const lanes=vector(n,()=>{
    const period=Math.floor(2*k/5)+pick(Math.floor(2*k/5));
    return {period,phase:pick(period-id%2),capacity:id%2?1+pick(255):1+pick(65535)};
  });
  const c=[{period:d,phase,lanes}];
  const engines=[Host.create(c),Cadence.create(c,{projection:false}),Cadence.create(c)];
  const s=engines[0].initial(),cell=s.cells[0];
  cell.turn=pick(n);cell.bus=pick(16);
  if(!(id%2))cell.q=lanes.map(l=>l.capacity);
  const duration=BigInt(d*32768+pick(d)),long=(1n<<256n)+BigInt(pick(1<<24));
  const source=digest([c,s,duration,long]);
  const reference=Foundry.create(c).advance(s,duration);
  const rest=projection(c,reference.state,long-duration);
  for(const key of ["clocks","calls"])rest.work[key]+=reference.work[key];
  const check=(i,r)=>{
    if(i===0){assert.deepEqual(r.state,reference.state);assert.deepEqual(r.hit,reference.hit)}
    else compare(r,reference);
  };
  const base=engines.map((p,i)=>{
    const r=p.advance(s,duration);
    check(i,r);
    return r.work;
  });
  assert.equal(base[1].rotation,0);
  const raw=vector(12,j=>{
    const values=[],out=[];
    for(const i of orders[(j+id)%orders.length]){
      const start=now();
      out[i]=engines[i].advance(s,duration);
      values[i]=Number(now()-start);
    }
    for(const i of [0,1,2])check(i,out[i]);
    const row=stored?stored.raw[j]:values;
    assert.equal(row.length,3);
    for(const t of row)assert(Number.isSafeInteger(t)&&t>0);
    return row;
  });
  const t=now(),far=engines[2].advance(s,long);
  const ns=stored?stored.ns:Number(now()-t);
  assert(Number.isSafeInteger(ns)&&ns>0);
  compare(far,rest);
  const cut=long/3n;
  const head=engines[2].advance(s,cut),tail=engines[2].advance(head.state,long-cut);
  for(const key of ["clocks","calls"])tail.work[key]+=head.work[key];
  compare(tail,rest);
  assert.equal(digest([c,s,duration,long]),source);
  return JSON.parse(json({id,n,empty:!!(id%2),duration,long,source,answers:digest([reference.state,rest]),
    baseline:base[1],work:base[2],far:far.work,ns,raw,times:vector(3,i=>median(raw.map(r=>r[i]))),
    overHost:median(raw.map(r=>r[0]/r[2])),overWindow:median(raw.map(r=>r[1]/r[2]))}));
}
function campaign(seed,stored){
  assert(typeof seed==="string"&&seed.length>0);
  const rows=vector(16,i=>run(seed,i,stored?.rows[i]));
  const out={seed,rows,summary:summary(rows),checksum:digest([seed,rows])};
  if(stored)assert.deepEqual(stored,out);
  return stored?{verified:rows.length}:out;
}
const [mode,file,seed]=process.argv.slice(2);
console.log(json(mode==="check"?campaign(seed,JSON.parse(fs.readFileSync(file))):campaign(mode)));
