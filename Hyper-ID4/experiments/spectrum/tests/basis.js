"use strict";
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {hidden}=require("../../axis/lab/campaign.js");
const {compile}=require("../../axis/web/axis.js");
const {controls}=require("../../lattice/web/clocks.js");
const {coordinates}=require("../../axis/web/coordinates.js");
const {reduce,reduceTerm,solve,project,certify}=require("../web/basis.js");
const seq=(n,f=i=>i)=>Array.from({length:n},(_,i)=>f(i));
const room=()=>({work:48000000,tape:262144,space:4000000,lifts:131072,steps:32768});
const stats={systems:0,projections:0,observations:0,paired:0,commutant:0,observers:0,signed:0,refusals:0};
function elimination(){
  const a=[0,2,5,8];
  for(const m of a)for(const n of a)for(const p of a)for(const q of a){
    const values=new Set();
    const target=(x,y)=>((m*x+n*y)&15)*16+((p*x+q*y)&15);
    for(let x=0;x<16;x++)for(let y=0;y<16;y++)values.add(target(x,y));
    for(let j=0;j<256;j++){
      const v=solve([[m,n,j>>4],[p,q,j&15]],2,1,room());
      assert.equal(!!v,values.has(j));
      if(v)assert.equal(target(v[0][0],v[1][0]),j);
      stats.systems++;
    }
  }
  const s=solve([[2,0,2,4],[0,4,4,8],[0,0,0,1]],2,2,room());
  assert.equal(s,undefined);
}
function projections(){
  function mul(a,b){
    return [
      (a[0]*b[0]+a[1]*b[2])%16,(a[0]*b[1]+a[1]*b[3])%16,
      (a[2]*b[0]+a[3]*b[2])%16,(a[2]*b[1]+a[3]*b[3])%16
    ];
  }
  function rank(a){
    return ((a[0]*a[3]-a[1]*a[2])&1)+Number(a.some(x=>x%2));
  }
  for(let j=0;j<65536;j++){
    const x=seq(4,i=>j>>4*i&15),t=mul(x,x),four=mul(t,t),eight=mul(four,four);
    const p=project([x.slice(0,2),x.slice(2)],room()).flat();
    assert.deepEqual(mul(p,p),p);
    assert.deepEqual(mul(p,x),mul(x,p));
    assert.deepEqual(mul(p,eight),eight);
    assert.equal(rank(p),rank(t));
    stats.projections++;
  }
  const n=13;
  const x=seq(n,r=>seq(n,j=>r<8?+(j===(r+1)%8):r<12?+(j===r+1):0));
  const p=project(x,room());
  assert.deepEqual(p,seq(n,r=>seq(n,j=>+(r<8&&j===r))));
}
const mv=(A,x)=>A.map(r=>x.reduce((s,v,i)=>s+v*r[i],0)%16);
const step=(r,x)=>mv(r.matrix,x.concat(1));
function event(x,j,op,v){
  if(op==="xor")x[j]^=v;
  if(op==="set")x[j]=v;
  if(op==="add")x[j]=(x[j]+v)%16;
}
function audit(home,terms,wires,x,result){
  const signed=!result,w=x.length;
  const components=signed?terms.filter(t=>t.ids.length).map(t=>{
    const b=reduceTerm(home,t.ids,wires,w,room());
    assert(b);
    return {...b,...t};
  }):result.active.map((t,j)=>({block:result.blocks[j],row:result.rows[j],...t}));
  for(const c of components){
    assert(c.block.O.length<w);
    c.y=mv(c.block.O,x);
    if(!signed&&result.method==="observers")continue;
    const bad=structuredClone(c.block);
    bad.B[bad.digits[0]][0]=0;
    assert.throws(()=>certify(home,bad,room()),RangeError);
    stats.refusals++;
  }
  const which=signed?"signed":result.method;
  stats[which]++;
  let base=x;
  function compare(){
    for(const {y,block:{O}} of components)if(!signed)assert.deepEqual(y,mv(O,x));
    let recombined;
    if(!signed)recombined=result.combine(result.rank<w?base:null,components.map(c=>c.y));
    else{
      recombined=base.slice();
      for(const {y,block:{O,B},factor} of components){
        const b=mv(O,base);
        const z=mv(B,y.map((v,i)=>(v+16-b[i])%16));
        for(let i=0;i<w;i++)recombined[i]=(recombined[i]+factor*z[i])%16;
      }
    }
    assert.deepEqual(recombined,x);
    stats.observations++;
  }
  compare();
  for(let i=0;i<36;i++){
    const k=i%home.ops.length;
    x=step(home.ops[k],x);base=step(home.ops[k],base);
    for(const c of components)c.y=step(c.row.ops[k],c.y);
    compare();
    if(!home.ops[k].emit)continue;
    for(const [id,{action:a}] of wires.entries())if((id+i)%5!==0){
      event(x,a.digit,a.op,a.value);
      for(const c of components)if(c.ids.includes(id)){
        const d=c.block.digits.indexOf(a.digit);
        assert(d>=0);
        event(c.y,d,a.op,a.value);
      }
      compare();
    }
  }
}
function history(){
  const seed=readFileSync(__dirname+"/../../axis/evidence/SEED","utf8").trim();
  for(let i=0;i<48;i++){
    const c=hidden(seed,i),p=compile(c.spec),budget=room();
    const system=controls(p.program,c.start,budget,{groups:[]});
    const {terms}=coordinates(0,system,p.program,c.start,budget);
    if(terms.length===1)continue;
    const w=c.place.length,home=system.sources[0];
    const r=reduce(home,terms,c.spec.wires,w,budget);
    audit(home,terms,c.spec.wires,c.start.parts[0].x.slice(),r);
  }
  assert.equal(stats.paired+stats.commutant+stats.observers+stats.signed,40);
  for(const key of ["paired","commutant","observers","signed"])assert(stats[key]>0);
}
elimination();projections();history();
console.log(JSON.stringify(stats));
