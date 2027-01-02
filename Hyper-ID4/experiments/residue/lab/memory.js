"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const R=require("../web/residue.js");
const S=require("../../spectrum/web/spectrum.js");
const list=(n,f=i=>i)=>Array.from({length:n},(_,i)=>f(i));
const encode=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
const hash=x=>createHash("sha256").update(encode(x)).digest("hex");
const identity=w=>list(w,i=>list(w,j=>+(i===j)));
const product=(A,B)=>A.map(r=>list(B.length,j=>r.reduce((s,x,i)=>s+x*B[i][j],0)%2));
const lap=node=>node.rows.reduce((a,r)=>a+r.delay,0);
const ceiling=(1n<<4096n)-1n;
const seed=process.argv[2];
assert(process.argv.length===3&&/^[0-9a-f]{32}$/.test(seed));

function generate(index){
  let k=0;
  const draw=n=>parseInt(hash(["residue-phase-memory-v1",seed,index,k++]).slice(0,8),16)%n;
  const shuffle=a=>{
    for(let i=a.length-1;i>0;i--){
      const j=draw(i+1);
      [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  };
  const mode=index<8?"fixed":index<16?"permuted":index<24?"dense":index<27?"invertible":"tight";
  const digit=()=>draw(16),width=4+draw(7),N=3+draw(3),strict=draw(N);
  function basis(q){
    const B=identity(width),C=identity(width);
    if(q&&["permuted","dense"].includes(mode)){
      const indices=shuffle(list(width-1,i=>i+1));
      for(let i=1;i<width;i++){
        const j=indices[i-1];
        [B[i],B[j]]=[B[j],B[i]];
        for(const row of C)[row[i],row[j]]=[row[j],row[i]];
      }
      if(mode==="dense")for(let z=0;z<width*4;z++){
        const i=1+draw(width-1),j=1+((i+draw(width-2))%(width-1));
        assert.notEqual(i,j);
        B[i]=B[i].map((v,l)=>v^B[j][l]);
        for(const row of C)row[j]^=row[i];
      }
    }
    assert.deepEqual(product(B,C),identity(width));
    assert.deepEqual(C[0],identity(width)[0]);
    assert.deepEqual(B.map(r=>r[0]),identity(width)[0]);
    return {B,C};
  }
  const bases=list(N,basis);
  const rows=list(N,q=>{
    const next=(q+1)%N,drop=q===strict&&mode!=="invertible";
    const T=list(width,i=>list(width,j=>j>i?0:j===i?+!drop:i===j+1&&drop?1:draw(2)));
    const U=product(product(bases[next].B,T),bases[q].C);
    const matrix=U.map(r=>r.map(a=>a+2*draw(8)).concat(digit()));
    if(mode==="tight")matrix.forEach((r,i)=>{
      for(let j=0;j<width;j++)r[j]=drop?(j===(i+width-1)%width?(i?1:2):0):+(i===j);
    });
    if(mode!=="tight"){
      const binary=matrix.map(r=>r.slice(0,width).map(v=>v%2));
      assert.deepEqual(product(product(bases[next].C,binary),bases[q].B),T);
    }
    return {matrix,next,delay:2+draw(4),emit:!!draw(2)};
  });
  const q=mode==="tight"?(strict+1)%N:draw(N);
  rows[q].emit=true;
  const age=index%2&&mode!=="tight"?1+draw(rows[q].delay-1):0;
  const tie=rows[q].delay-age;
  const nodes=[{kind:"machine",width,rows}],parts=[];
  function part(n,q,age){
    const pulses=(1n<<BigInt(77+draw(470)))+BigInt(draw(800));
    return {x:list(n.width,digit),pulses,rounds:pulses+BigInt(draw(65)),q,age};
  }
  parts.push(part(nodes[0],q,age));
  for(let i=1;i<=4;i++){
    const d=1+draw(3),n=2+draw(4),j=draw(n),a=draw(4);
    const rows=list(n,r=>({next:(r+1)%n,emit:r===j,delay:r===j?a+tie:1+draw(6),
      matrix:identity(d).map(row=>row.concat(digit()))}));
    nodes.push({kind:"machine",width:d,rows});
    parts.push(part(nodes[i],j,a));
  }
  const periods=shuffle(mode==="tight"?[1009,1013,1019,1021,1031]:[79,83,89,97,101]);
  const wires=[];
  function add(from,op,digit,value,first){
    const every=periods[from],u=parts[from].pulses+BigInt(mode==="tight"?every:first);
    const phase=(every-Number(u%BigInt(every)))%every;
    wires.push({from,event:"pulse",every,phase,to:0,action:{op,digit,value}});
  }
  add(1,mode==="invertible"?"xor":"set",0,digit(),1);
  add(1,"add",0,1+draw(15),1);
  for(const i of [0,2,3,4])add(i,"xor",1+draw(width-1),[3,5,6,9,10,12][draw(6)],i===0?1:1+draw(periods[i]));
  shuffle(wires);
  const t=(1n<<BigInt(64+draw(200)))+BigInt(draw(1000));
  const start={parts,t,calls:t*2n,clocks:t*3n,counts:wires.map(()=>t+BigInt(draw(71)))};
  if(index>=28){
    const D=4+draw(5),f=1+draw(D-1),odd=()=>2*draw(8)+1;
    const row={delay:D,emit:true,next:0,matrix:[[odd(),odd(),digit()],[0,2*odd()%16,odd()]]};
    nodes[0]={kind:"machine",width:2,rows:[row]};
    nodes[1].rows=nodes[1].rows.slice(0,2).map((row,j)=>({...row,next:1-j,emit:j===0,delay:j?D-f:f}));
    for(const j of [0,1])parts[j]=part(nodes[j],0,0);
    for(const wire of wires){
      if(wire.from===1){
        wire.every=1;
        wire.phase=0;
      }else{
        wire.action.digit=1;
        const u=parts[wire.from].pulses+50n;
        wire.phase=(wire.every-Number(u%BigInt(wire.every)))%wire.every;
      }
    }
    const step=BigInt(D),target=(1n<<BigInt(788+draw(3307)))+BigInt("0x"+hash([seed,index,"at"]));
    const boundary=BigInt(f)+step*((target-BigInt(f))/step);
    return {index,mode:"forced",spec:{nodes,wires},start,span:8*D,tie:f,step,boundary};
  }
  const span=4*width*lap(nodes[0]);
  const delay=mode==="tight"?(periods[1]-1)*lap(nodes[1]):0;
  const first=BigInt(tie+delay),step=BigInt(periods[1]*lap(nodes[1]));
  const target=(1n<<BigInt(788+draw(3307)))+BigInt("0x"+hash([seed,index,"at"]));
  const boundary=first+step*((target-first)/step);
  return {index,mode,spec:{nodes,wires},start,span,tie,step,boundary};
}

function ticks(spec,input,n,watch){
  const state=structuredClone(input);
  for(let t=0;t<n;t++){
    state.t++;
    const pulse=[];
    state.parts.forEach((a,i)=>{
      const row=spec.nodes[i].rows[a.q];
      if(++a.age<row.delay)return;
      const x=a.x.concat(1);
      a.x=row.matrix.map(r=>r.reduce((s,v,j)=>s+v*x[j],0)%16);
      a.age=0;
      a.q=row.next;
      a.rounds++;
      if(row.emit){a.pulses++;pulse[i]=true}
    });
    spec.wires.forEach(({from,every,phase,action},i)=>{
      if(!pulse[from]||(state.parts[from].pulses+BigInt(phase))%BigInt(every))return;
      state.counts[i]++;
      const {op,digit:d,value:v}=action,x=state.parts[0].x;
      if(op==="add")x[d]=(x[d]+v)%16;
      else if(op==="set")x[d]=v;
      else if(op==="xor")x[d]^=v;
      else assert.fail();
    });
    if(watch&&pulse[watch.node])return {state,hit:{...watch,t:state.t,lanes:[]}};
  }
  return {state,hit:null};
}

function cut(spec,s,t,fill){
  const state=structuredClone(s);
  state.t+=t;
  for(const [i,a] of state.parts.entries()){
    const n=spec.nodes[i],L=BigInt(lap(n)),cycles=t/L;
    const M=n.rows.length,q=a.q;
    let remain=Number(t%L)+a.age;
    const emitted=n.rows.filter(row=>row.emit).length;
    a.rounds+=cycles*BigInt(M);
    a.pulses+=cycles*BigInt(emitted);
    if(i>0)for(const row of n.rows)for(let j=0;j<n.width;j++){
      a.x[j]=(a.x[j]+row.matrix[j][n.width]*Number(cycles%16n))%16;
    }
    let j=0;
    while(remain>=n.rows[a.q].delay){
      const r=n.rows[a.q];
      remain-=r.delay;
      a.rounds++;
      if(r.emit)a.pulses++;
      if(i>0)a.x=a.x.map((v,k)=>(v+r.matrix[k][n.width])%16);
      a.q=r.next;
      j++;
    }
    assert(j<=M&&a.q===(q+j)%M);
    a.age=remain;
  }
  for(const [j,w] of spec.wires.entries()){
    const count=x=>(x.parts[w.from].pulses+BigInt(w.phase))/BigInt(w.every);
    state.counts[j]+=count(state)-count(s);
  }
  state.parts[0].x.fill(fill);
  return state;
}

function exact(c,s,t){
  const delta=t-BigInt(c.span);
  if(delta<=0n)return ticks(c.spec,s,Number(t));
  const compute=fill=>ticks(c.spec,cut(c.spec,s,delta,fill),c.span);
  const a=compute(0),b=compute(15);
  assert.deepEqual(a,b);
  const check=cut(c.spec,s,t,0);
  check.parts[0].x=a.state.parts[0].x.slice();
  assert.deepEqual(check,a.state);
  return a;
}

function exercise(c,r){
  const {mode,spec,start,span,tie,boundary}=c,control=mode==="invertible";
  const source=structuredClone(spec),s=structuredClone(start),p=R.compile(source);
  const g=p.feedback(s),a=g.info(),claim=g.proof(),prior=S.compile(spec).feedback(start);
  const row=a.local[0],positive=row?.type==="Memory";
  Object.assign(r,{input:hash([spec,start,boundary]),mode,width:spec.nodes[0].width,span,tie,
    bits:boundary.toString(2).length,prior:prior.cost().accepted,priorReason:prior.cost().reason,
    accepted:a.accepted,reason:a.reason,memory:positive,proof:hash(claim)});
  const answers=createHash("sha256");
  const check=(label,out,y)=>{
    assert.deepEqual({state:out.state,hit:out.hit},y,label);
    if(label==="native")assert.equal(out.work.skipped,0n);
    if(label==="feedback"||label==="imported")assert.equal(out.work.route,"feedback");
    answers.update(encode([label,y,out.work.route]));
    r.comparisons++;
  };
  let imported;
  if(a.accepted){
    assert(g.matches(s));
    imported=p.verifyFeedback(s,claim);
    assert.deepEqual(imported.proof(),claim);
    assert.equal(positive,!control);
  }else{
    assert.equal(claim,null);
    assert(control,a.reason);
  }
  if(positive){
    const m=claim.receivers[0];
    assert.equal(m.type,"Memory");
    assert(m.depth>0&&m.retain>=m.depth);
    assert(m.period>262144n);
    Object.assign(r,{depth:m.depth,retain:m.retain,rows:m.rows,deliveries:m.deliveries});
    for(const change of [b=>b.depth--,b=>b.retain--,b=>b.required[0]^=1]){
      const bad=structuredClone(claim);
      change(bad.receivers[0]);
      assert.throws(()=>p.verifyFeedback(s,bad),/receiver proof mismatch/);
      r.mutants++;
    }
    const view=p.probe(s);
    assert(view.cost().accepted&&view.matches(s));
    const probed=view.feedback(s);
    assert(probed.cost().accepted);
    assert.deepEqual(probed.proof().receivers[0],m);
    check("feedback",probed.advance(s,boundary),exact(c,s,boundary));
    const refused=p.feedback(s,{tape:1});
    assert(!refused.cost().accepted);
    assert.equal(refused.proof(),null);
  }
  const watch={node:1,event:"pulse"};
  function bounded(n,w,entry=s){
    const y=ticks(spec,entry,n,w),t=BigInt(n);
    if(!w&&!control)assert.deepEqual(exact(c,entry,t),y);
    check("native",p.native(entry,t,w),y);
    check("auto",p.advance(entry,t,w),y);
    if(a.accepted&&(!control||g.matches(entry))){
      check("feedback",g.advance(entry,t,w),y);
      check("imported",imported.advance(entry,t,w),y);
    }
    r.bounded++;
    return y;
  }
  for(const n of [0,tie-1,tie+1,span-1,span,span+1,3*span+13])bounded(n);
  const edge=bounded(tie),stop=bounded(tie,watch);
  assert.deepEqual(stop.state,edge.state);
  assert.equal(stop.hit.t,start.t+BigInt(tie));
  assert.deepEqual(bounded(tie+1,watch),stop);
  assert.equal(bounded(tie-1,watch).hit,null);
  if(mode!=="tight"&&!control){
    const reversed={nodes:spec.nodes,wires:spec.wires.slice().reverse()};
    const y=ticks(reversed,start,tie);
    assert.notEqual(edge.state.parts[0].x[0],y.state.parts[0].x[0]);
    r.order=true;
  }
  if(control){
    const alt=structuredClone(s);
    alt.parts[0].x[0]^=1;
    assert.notDeepEqual(bounded(3*span+13,undefined,alt).state.parts[0].x,
      ticks(spec,s,3*span+13).state.parts[0].x);
    r.survives=true;
  }else{
    if(mode==="tight"){
      const alt=structuredClone(s);
      alt.parts[0].x[0]=(alt.parts[0].x[0]+1)%16;
      const before=bounded(span-1,undefined,alt).state.parts[0].x;
      const baseline=ticks(spec,s,span-1).state.parts[0].x;
      assert.equal((before.at(-1)-baseline.at(-1))&15,8);
      assert.deepEqual(bounded(span,undefined,alt).state,ticks(spec,s,span).state);
      r.tight=true;
    }
    if(mode==="forced"){
      const d=spec.nodes[0].rows[0].delay;
      const y=bounded(5*d),bad=cut(spec,s,BigInt(d),0);
      const premature=ticks(spec,bad,4*d);
      assert.equal((y.state.parts[0].x[0]-premature.state.parts[0].x[0])&15,8);
      bounded(5*d+tie-1);
      bounded(5*d+tie);
      r.premature=true;
    }
    for(const t of [boundary-1n,boundary,boundary+1n,ceiling-s.t]){
      const y=exact(c,s,t);
      check("feedback",g.advance(s,t),y);
      check("imported",imported.advance(s,t),y);
      check("auto",p.advance(s,t),y);
      if(prior.cost().accepted)check("feedback",prior.advance(start,t),y);
      r.giant++;
    }
    check("feedback",g.advance(s,boundary,watch),stop);
    assert.throws(()=>g.advance(s,ceiling-s.t+1n),/time overflow/);
    const expected=exact(c,s,boundary);
    const predecessor=exact(c,s,boundary-1n).state;
    assert.deepEqual(ticks(spec,predecessor,1),expected);
    const wrong=ticks({nodes:spec.nodes,wires:spec.wires.slice().reverse()},predecessor,1);
    assert.notEqual(wrong.state.parts[0].x[0],expected.state.parts[0].x[0]);
    r.farOrder=true;
    const partial=exact(c,s,boundary-BigInt(2*span+1)).state;
    const resume=p.feedback(partial);
    assert(resume.cost().accepted,resume.cost().reason);
    check("feedback",resume.advance(partial,BigInt(2*span+1)),expected);
    const edit=structuredClone(edge.state);
    edit.parts[0].x[0]^=9;
    edit.parts[3].pulses++;
    edit.parts[3].rounds++;
    assert(!g.matches(edit));
    const fresh=p.feedback(edit);
    assert(fresh.cost().accepted,fresh.cost().reason);
    check("feedback",fresh.advance(edit,boundary),exact(c,edit,boundary));
    r.giant++;
  }
  assert.deepEqual(s,start);
  assert.deepEqual(spec,source);
  assert.deepEqual(g.proof(),claim);
  r.answers=answers.digest("hex");
  r.ok=true;
}
const cases=list(32,index=>{
  const r={index,comparisons:0,bounded:0,giant:0,mutants:0,ok:false};
  try{exercise(generate(index),r)}
  catch(e){r.error=e.stack.slice(0,400)}
  return r;
});
const failures=cases.filter(r=>!r.ok).length;
const sum=k=>cases.reduce((s,r)=>s+Number(r[k]??0),0);
console.log(encode({seed,graphs:cases.length,failures,accepted:sum("accepted"),memory:sum("memory"),prior:sum("prior"),
  bounded:sum("bounded"),giant:sum("giant"),comparisons:sum("comparisons"),mutants:sum("mutants"),
  order:sum("order"),farOrder:sum("farOrder"),survives:sum("survives"),tight:sum("tight"),premature:sum("premature"),digest:hash(cases),cases}));
if(failures)process.exitCode=1;
