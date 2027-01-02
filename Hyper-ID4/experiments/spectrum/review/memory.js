"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const S=require("../web/spectrum.js");
const {panel,profiles,reference}=require("../transfer/check.js");
const {hidden}=require("../../axis/lab/campaign.js");
const fs=require("node:fs");
const json=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?v+"n":v);
const digest=x=>createHash("sha256").update(json(x)).digest("hex");
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
function memory(w,matrices,resets){
  let basis=list(w,i=>1<<i);
  const ranks=[w];
  while(basis.length){
    const pivots=Array(w).fill(0),span=[];
    function add(x){
      while(x){
        const i=31-Math.clz32(x);
        if(!pivots[i]){
          pivots[i]=x;
          span.push(x);
          break;
        }
        x^=pivots[i];
      }
    }
    for(const M of matrices)for(const x of basis){
      let out=0;
      for(let i=0;i<w;i++){
        let bit=0;
        for(let j=0;j<w;j++)bit^=(x>>j)&M[i][j]&1;
        out|=bit<<i;
      }
      add(out);
      for(const k of resets)if(out&(1<<k))add(1<<k);
    }
    ranks.push(span.length);
    assert(span.length<=basis.length);
    if(span.length===basis.length)return {ranks};
    basis=span;
  }
  return {ranks,depth:ranks.length-1};
}
function certificate(program){
  if(program.nodes.length!==1||program.nodes[0].kind!=="machine"||program.wires.some(a=>a.action.op==="goto"))return;
  const {width,rows}=program.nodes[0];
  return memory(width,rows.map(r=>r.matrix),program.wires.filter(w=>w.action.op==="set").map(w=>w.action.digit));
}
function trial(p,state,t){
  const c=certificate(p.program);
  if(c?.depth===undefined)return {c};
  const s=p.native(state,0n).state,node=p.program.nodes[0],part=s.parts[0];
  assert(typeof t==="bigint"&&t>=0n&&s.t+t<1n<<4096n);
  let ticks=0n,steps=0n,pulses=0n,i=part.q;
  do{
    const row=node.rows[i];
    ticks+=BigInt(row.delay);
    pulses+=BigInt(+row.emit);
    i=row.next;
    if(++steps>BigInt(node.rows.length))return {c};
  }while(i!==part.q);
  const retained=(BigInt(4*c.depth)+steps-1n)/steps;
  const laps=t/ticks-retained,n=laps>0n?laps:0n;
  if(n){
    for(const [j,w] of p.program.wires.entries()){
      const count=part.pulses+BigInt(w.phase),d=BigInt(w.every);
      s.counts[j]+=(count+n*pulses)/d-count/d;
    }
    part.rounds+=n*steps;
    part.pulses+=n*pulses;
    s.t+=n*ticks;
    part.x.fill(0);
  }
  const tail=t-n*ticks;
  if(tail>1000000000n)return {c};
  const out=p.native(s,tail);
  assert.equal(out.work.skipped,0n);
  return {c,tail,state:out.state};
}
function exhaustive(){
  let systems=0;
  const matrices=list(16,m=>list(2,i=>list(2,j=>m>>(2*i+j)&1)));
  for(const a of matrices)for(const b of matrices)for(let mask=0;mask<4;mask++){
    const v=memory(2,[a,b],[0,1].filter(i=>mask>>i&1));
    let images=new Set([0,1,2,3]),depth;
    for(let k=1;k<=2;k++){
      const next=new Set();
      for(const x of images)for(const M of [a,b]){
        const [l,h]=M.map(r=>((x%2)*r[0]+(x>>1)*r[1])%2);
        for(let m=0;m<4;m++)if(!(m&~mask))next.add((2*h+l)&~m);
      }
      images=next;
      if(images.size===1){depth=k;break}
    }
    assert.equal(v.depth,depth);
    systems++;
  }
  return systems;
}
const seed=process.argv[2];
assert(seed==="development"||/^[0-9a-f]{32}$/.test(seed));
const cases=[];
for(const [index,depths] of profiles.entries())for(const c of panel(index,depths,seed)){
  const p=S.compile(c.spec),rec={index,gain:c.gain,width:c.spec.nodes[0].width};
  cases.push(rec);
  const short=trial(p,c.start,c.near),long=trial(p,c.start,c.far);
  rec.chain=long.c;
  rec.accepted=!!long.state;
  if(long.state){
    assert.deepEqual(short.state,reference(c,c.near));
    assert.deepEqual(long.state,reference(c,c.far,0));
    rec.tail=long.tail;
    rec.endpoint=digest(long.state);
  }
}
const old={};
for(const [key,path] of [["axis","../axis/evidence/SEED"],["spectrum","evidence/SEED"]]){
  const prior=fs.readFileSync(path,"utf8").trim();
  old[key]=list(8,i=>certificate(S.compile(hidden(prior,40+i).spec).program));
}
console.log(json({seed,systems:exhaustive(),cases,accepted:cases.filter(c=>c.accepted).length,old}));
