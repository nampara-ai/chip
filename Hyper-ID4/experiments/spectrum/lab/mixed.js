"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const Spectrum=require("../web/spectrum.js");
const Axis=require("../../axis/web/axis.js");
const {literal}=require("../../axis/lab/campaign.js");
const seed=process.argv[2];
assert(process.argv.length===3&&/^[0-9a-f]{32}$/i.test(seed),"supply 32 hexadecimal digits");
const json=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
const hash=x=>createHash("sha256").update(json(x)).digest("hex");
const list=(n,f=i=>i)=>Array.from({length:n},(_,i)=>f(i));
const periods=[11,13,17,19,23],L=periods.reduce((x,y)=>x*y),wrap=L*16;
function generate(index){
  let k=0;
  const draw=n=>parseInt(hash(["spectrum-mixed-v1",seed,index,k++]).slice(0,8),16)%n;
  function shuffle(a){
    for(let i=a.length-1;i>0;i--){
      const j=draw(i+1);
      [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  }
  const ring=shuffle(list(5)),every=shuffle(periods.slice()),tie=2+draw(9);
  const matrix=list(5,i=>{
    const row=Array(6).fill(0);
    row[i]=1+2*draw(8);
    row[ring[(ring.indexOf(i)+1)%5]]=2+4*draw(4);
    row[5]=draw(16);
    return row;
  });
  const t=(1n<<BigInt(70+draw(600)))+BigInt(draw(9999));
  const pulses=t-BigInt(draw(999)),rounds=pulses+BigInt(draw(500));
  const start={t,calls:3n*t,clocks:2n*t,counts:list(5,()=>t+BigInt(draw(1234))),
    parts:[{x:list(5,()=>draw(16)),q:0,age:0,pulses,rounds}]};
  const tied=2+index%4,targets=shuffle(list(5));
  const wires=shuffle(every.map((d,i)=>{
    const first=i<tied?tie:1+draw(d);
    const phase=(d-Number((pulses+BigInt(first))%BigInt(d)))%d;
    return {from:0,to:0,event:"pulse",every:d,phase,action:{op:"xor",value:3+8*draw(2),digit:targets[i]}};
  }));
  const spec={nodes:[{kind:"machine",width:5,rows:[{matrix,next:0,delay:1,emit:true}]}],wires};
  const bits=1024+draw(3072);
  const wide=(1n<<BigInt(bits-1))+BigInt("0x"+hash([seed,index,"residue"]));
  return {spec,start,ring,tie,tied,wide,bits};
}
function scalar({spec,start,ring,tie,tied},queries){
  const {wires}=spec,p=start.parts[0],matrix=spec.nodes[0].rows[0].matrix;
  const edits=new Uint32Array(L+1);
  const first=wires.map(({every,phase,action})=>{
    const at=every-Number((p.pulses+BigInt(phase))%BigInt(every));
    const value=action.value<<(4*ring.indexOf(action.digit));
    for(let t=at;t<=L;t+=every)edits[t]^=value;
    return at;
  });
  assert(first.filter(t=>t===tie).length>=tied);
  const [[a,b,c],[d,e,f],[g,h,i],[j,k,l],[m,n,o]]=ring.map((u,r)=>{
    const v=ring[(r+1)%5],row=matrix[u];
    assert.equal(row[u]&1,1);
    assert.equal(row[v]&3,2);
    assert(row.every((x,z)=>!x||z===u||z===v||z===5));
    return [row[u],row[v],row[5]];
  });
  let [x,y,z,u,v]=ring.map(r=>p.x[r]),tick=0;
  const residue=t=>Number(t%BigInt(wrap));
  const layers=[2,4,8,16],snap=new Map();
  const stops=new Set([...queries.map(residue),...layers.map(q=>q*L)]);
  for(const stop of [...stops].sort((x,y)=>x-y)){
    while(tick<stop){
      const edit=edits[1+tick%L],old=x;
      x=((a*x+b*y+c)^edit)&15;
      y=((d*y+e*z+f)^(edit>>4))&15;
      z=((g*z+h*u+i)^(edit>>8))&15;
      u=((j*u+k*v+l)^(edit>>12))&15;
      v=((m*v+n*old+o)^(edit>>16))&15;
      tick++;
    }
    const current=[x,y,z,u,v];
    snap.set(stop,p.x.map((_,r)=>current[ring.indexOf(r)]));
  }
  for(const q of layers){
    assert.deepEqual(snap.get(q*L).map(x=>x%q),p.x.map(x=>x%q),"bit layer failed to close");
  }
  return function at(t){
    const state=structuredClone(start),part=state.parts[0];
    state.t+=t;
    part.pulses+=t;
    part.rounds+=t;
    part.x=snap.get(residue(t));
    assert(part.x);
    for(const [r,w] of wires.entries()){
      const left=t-BigInt(first[r]);
      if(left>=0n)state.counts[r]+=1n+left/BigInt(w.every);
    }
    return {state,hit:null};
  };
}
function subsets({spec,start},proof){
  const pairs=new Set(),p=start.parts[0],matrix=spec.nodes[0].rows[0].matrix;
  const states=list(32,()=>p.x.slice());
  const active=new Set(proof.mixed.active);
  assert.deepEqual(proof.ports.map(a=>a.j),list(5));
  const terms=proof.terms.map(({ids,factor})=>[ids.reduce((m,r)=>m|(1<<r),0),factor]);
  for(let t=1;t<=128;t++){
    const due=spec.wires.map(w=>(p.pulses+BigInt(t+w.phase))%BigInt(w.every)===0n);
    for(const [mask,x] of states.entries()){
      const y=matrix.map(row=>x.reduce((s,v,r)=>s+v*row[r],row[5])%16);
      for(const [r,{action:a}] of spec.wires.entries())if(due[r]&&(mask>>r&1))y[a.digit]^=a.value;
      states[mask]=y;
    }
    assert.deepEqual(states[31],list(5,r=>terms.reduce((s,[m,w])=>s+w*states[m][r],0)&15));
    const diffs=states.map(x=>x.slice());
    for(let b=1;b<32;b*=2)for(let m=0;m<32;m++)if(m&b){
      for(let r=0;r<5;r++)diffs[m][r]=(diffs[m][r]-diffs[m^b][r])&15;
    }
    for(const [m,x] of diffs.entries())if(x.some(Boolean)){
      assert(active.has(m),"omitted nonzero difference");
      if(m.toString(2).split("1").length===3)pairs.add(m);
    }
  }
  assert(pairs.size>0,"missing pair interaction");
  return pairs.size;
}
function exercise(row,c){
  const {spec,start,tie,wide}=c;
  row.stage="axis";
  const parent=Axis.compile(structuredClone(spec)).feedback(structuredClone(start)).info();
  row.axis={accepted:parent.accepted,reason:parent.reason};
  row.stage="spectrum";
  const source=structuredClone(spec),initial=structuredClone(start);
  const plan=Spectrum.compile(source),law=plan.feedback(initial),info=law.info();
  Object.assign(row,{accepted:info.accepted,reason:info.reason,work:info.work,tape:info.tape});
  assert(info.accepted,info.reason);
  const local=info.local[0];
  assert.equal(local.type,"Interactions");
  assert.equal(local.period,BigInt(L));
  const proof=law.proof(),receiver=proof.receivers[0];
  assert.equal(receiver.type,local.type);
  Object.assign(row,{proof:hash(proof),terms:receiver.terms.length,active:receiver.mixed.active.length});
  row.stage="subsets";
  row.pairs=subsets(c,receiver);
  row.stage="verify";
  const imported=plan.verifyFeedback(initial,structuredClone(proof));
  assert(imported.matches(initial));
  assert.deepEqual(imported.proof(),proof);
  for(const mutate of [
    r=>r.mixed.values[0][1]^=1,
    r=>r.terms.find(t=>t.ids.length===2).factor^=1
  ]){
    const damaged=structuredClone(proof);
    mutate(damaged.receivers[0]);
    assert.notDeepEqual(damaged,proof);
    assert.throws(()=>plan.verifyFeedback(initial,damaged),/receiver proof mismatch/);
    row.mutations++;
  }
  row.stage="wrap";
  const small=[0,tie-1,tie,tie+1,128,4093].map(BigInt);
  const base=wide-wide%BigInt(wrap),huge=[wide,base-1n,base,base+1n];
  const oracle=scalar(c,[...small,...huge]);
  row.wrap=true;
  const digest=createHash("sha256");
  function test(t,giant){
    const ref=oracle(t);
    if(!giant)assert.deepEqual(literal(spec,start,t),ref,"literal cross-check");
    const routes={explicit:law.advance,imported:imported.advance,automatic:plan.advance};
    if(!giant)routes.native=plan.native;
    for(const [name,advance] of Object.entries(routes)){
      row.stage=[giant?"giant":"bounded",name,Number(t%BigInt(wrap))];
      const input=structuredClone(start);
      const {state,hit,work}=advance(input,t);
      assert.deepEqual(input,start,"advance input mutation");
      assert.deepEqual({state,hit},ref,"state or hit mismatch");
      if(giant||name==="explicit"||name==="imported")assert.equal(work.route,"feedback");
      if(name==="native")assert.equal(work.skipped,0n);
      digest.update(json([name,t,state,hit,work.route]));
      row.comparisons++;
    }
    if(giant)row.giant++;
    else row.bounded++;
  }
  for(const t of small)test(t,false);
  for(const t of huge)test(t,true);
  assert.deepEqual(source,spec);
  assert.deepEqual(initial,start);
  assert.equal(hash(law.proof()),row.proof);
  assert.equal(hash(c),row.input);
  row.results=digest.digest("hex");
  delete row.stage;
  row.ok=true;
}
const cases=list(12,index=>{
  const row={index,stage:"generate",ok:false,mutations:0,giant:0,bounded:0,comparisons:0};
  try{
    const c=generate(index);
    Object.assign(row,{input:hash(c),tie:c.tie,tied:c.tied,bits:c.bits,residue:Number(c.wide%BigInt(wrap))});
    exercise(row,c);
  }catch(e){row.error=String(e).slice(0,360)}
  return row;
});
const sum=k=>cases.reduce((n,c)=>n+c[k],0);
const failures=cases.filter(c=>!c.ok).length;
console.log(json({seed,graphs:cases.length,periods,L,wrap,accepted:cases.filter(c=>c.accepted).length,failures,
  axisAccepted:cases.filter(c=>c.axis?.accepted).length,axisTapeRefusals:cases.filter(c=>c.axis?.reason==="tape limit").length,
  wraps:cases.filter(c=>c.wrap).length,bounded:sum("bounded"),giant:sum("giant"),mutations:sum("mutations"),
  comparisons:sum("comparisons"),digest:hash([seed,cases]),cases}));
if(failures)process.exitCode=1;
