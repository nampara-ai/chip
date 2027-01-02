"use strict";
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {hidden,clock}=require("../../axis/lab/campaign.js");
const S=require("../web/spectrum.js");
const {coordinates}=require("../../axis/web/coordinates.js");
const {controls}=require("../../lattice/web/clocks.js");
const {allocation}=require("../web/feedback.js");
const {kernel}=require("../web/interactions.js");
const pop=m=>m.toString(2).split("1").length-1;
const json=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?v+"n":v);
const {createHash}=require("node:crypto");
const key=s=>readFileSync(s,"utf8").trim();
function direct(spec,s,{at,mask,delta}){
  const coefficients=Array(delta.length).fill(0);
  const {rows}=spec.nodes[0];
  let checked=0;
  for(let m=0;m<=mask;m++){
    if(m&~mask)continue;
    const p=structuredClone(s.parts[0]);
    for(let t=0n;t<at;t++){
      const row=rows[p.q];
      if(++p.age<row.delay)continue;
      p.age=0;
      p.q=row.next;
      const x=p.x.concat(1);
      p.x=row.matrix.map(r=>r.reduce((acc,b,k)=>acc+b*x[k],0)%16);
      if(!row.emit)continue;
      p.pulses++;
      for(const [j,w] of spec.wires.entries()){
        if(!(m&(1<<j))||(p.pulses+BigInt(w.phase))%BigInt(w.every))continue;
        assert.equal(w.action.op,"xor");
        p.x[w.action.digit]^=w.action.value;
      }
    }
    const sign=pop(m)%2===pop(mask)%2?1:-1;
    for(const [i,x] of p.x.entries())coefficients[i]+=sign*x;
    checked++;
  }
  assert.equal(checked,2**pop(mask));
  assert.deepEqual(coefficients.map(x=>x&15),delta);
  assert(delta.some(Boolean));
  return checked;
}
function examine(seed,index){
  const c=hidden(seed,index),{start,spec}=c,p=S.compile(spec),w=spec.wires.length;
  const b=allocation({}),sys=controls(p.program,start,b,{groups:[]});
  const plan=coordinates(0,sys,p.program,start,b);
  const law=kernel(plan,p.program.wires,b);
  assert.equal(plan.terms.length,1);
  assert(!spec.wires.some(x=>x.action.op==="goto"));
  const runs=Array.from({length:2**w},(_,mask)=>{
    const select=(_,i)=>mask&(1<<i);
    return {p:S.compile({...spec,wires:spec.wires.filter(select)}),s:{...start,counts:start.counts.filter(select)}};
  });
  const witnesses={},seen=new Set(),h=createHash("sha256");
  const {arrival}=clock(c);
  let at=0n,degree=0;
  for(let t=1;t<=24;t++){
    const next=arrival(Math.ceil(Math.max(...c.moduli)*t/6));
    const values=runs.map(run=>{
      const y=run.p.native(run.s,next-at);
      assert.equal(y.work.skipped,0n);
      run.s=y.state;
      return y.state.parts[0].x.slice();
    });
    at=next;
    h.update(json([at,values]));
    const original=values.at(-1).slice();
    for(let i=1;i<values.length;i*=2)for(let m=0;m<values.length;m++)if(m&i){
      values[m]=values[m].map((a,k)=>(a-values[m^i][k])&15);
    }
    assert.deepEqual(original,original.map((_,i)=>values.reduce((a,v)=>a+v[i],0)&15));
    for(const [m,v] of values.entries())if(v.some(Boolean)){
      if(law)assert(law.active.includes(m));
      seen.add(m);
      const order=pop(m);
      if(order>degree){
        degree=order;
        witnesses[order]={at,mask:m,delta:v};
      }
    }
  }
  const literal=direct(spec,start,witnesses[degree]);
  return {index,w,degree,literal,seen:seen.size,witnesses,upper:law?Math.max(...law.active.map(pop)):w,
    covers:law?.terms.length??1,digest:h.digest("hex")};
}
const record={};
for(const [panel,path] of [["axis","../axis/evidence/SEED"],["spectrum","evidence/SEED"]]){
  record[panel]=Array.from({length:8},(_,j)=>examine(key(path),40+j));
}
console.log(json(record));
