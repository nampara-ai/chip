"use strict";
const {createHash}=require("node:crypto");
const {isDeepStrictEqual:same}=require("node:util");
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const mod=(a,n)=>(a%n+n)%n;
const gcd=(a,b)=>{while(b)[a,b]=[b,a%b];return a};
const unit=n=>list(n,i=>list(n,j=>Number(i===j)));
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0)&15;
const apply=(a,x)=>a.map(row=>dot(row,x));
const mul=(a,b)=>a.map(row=>list(b[0].length,i=>row.reduce((v,x,j)=>v+x*b[j][i],0)&15));
const add=(x,y,m=1)=>x.map((v,i)=>(v+y[i]*m)&15);
const need=(ok,message)=>{if(!ok)throw Error(message)};
const positive=(a,n)=>mod(a-1,n)+1;

function draws(seed,index){
  let counter=0;
  return n=>createHash("sha256").update(JSON.stringify(["invariant-observers-v1",seed,index,counter++])).digest().readUInt32BE(0)%n;
}

function shuffled(a,r){
  for(let i=a.length-1;i>0;i--){
    const j=r(i+1);
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
}

function invert(a){
  const b=a.map((row,i)=>row.concat(unit(a.length)[i]));
  for(let i=0;i<a.length;i++){
    const j=b.findIndex((row,k)=>k>=i&&row[i]%2);
    need(j>=0,"singular chart");
    [b[i],b[j]]=[b[j],b[i]];
    const v=[1,3,5,7,9,11,13,15].find(x=>(x*b[i][i]&15)===1);
    b[i]=b[i].map(x=>x*v&15);
    for(let h=0;h<a.length;h++)if(h!==i)b[h]=add(b[h],b[i],-b[h][i]);
  }
  const inverse=b.map(row=>row.slice(a.length));
  need(same(mul(inverse,a),unit(a.length)),"invalid chart inverse");
  return inverse;
}

function chart(k,d,order,step,r){
  const n=k+d,a=unit(n);
  for(let i=0;i<k;i++){
    a[i][k]=8*Number(i===step%k);
    a[i][k+1]=4*(i===(step+1)%k?1+2*r(2):r(4));
    for(let j=k+2;j<n;j++)a[i][j]=r(16);
  }
  for(let h=0;h<4*n;h++){
    const i=r(k),j=(i+1+r(k-1))%k;
    a[i]=add(a[i],a[j],1+r(15));
    const l=k+r(d),m=(l+1+r(n-1))%n;
    a[l]=add(a[l],a[m],1+r(15));
  }
  const matrix=a.map(row=>order.map(j=>row[j]));
  return {read:matrix.slice(0,k),write:invert(matrix),matrix};
}

function rotations(k){
  let a=k===2?[[0,15],[1,15]]:[[0,0,1],[1,0,1],[0,1,0]];
  for(let i=0;i<3;i++)a=mul(a,a);
  a=a.map(row=>row.map(v=>5*v&15));
  const powers=[unit(k)];
  for(let i=1;i<=28;i++){
    const b=mul(a,powers.at(-1));
    if(same(b,powers[0]))break;
    powers.push(b);
  }
  need(powers.length===(k===2?12:28),"unexpected rotation order");
  return powers;
}

function machine(k,d,period,r){
  const width=k+d,count=4+r(3),powers=rotations(k),order=powers.length;
  const labels=shuffled(list(count,i=>i),r),permutation=shuffled(list(width,i=>i),r);
  const charts=list(count,i=>chart(k,d,permutation,i,r)),loss=r(count);
  const delay=list(count,()=>1),emit=shuffled(list(count-1,i=>i<Math.floor(count/2)-1),r).concat(true);
  for(let i=count;i<period;i++)delay[r(count)]++;
  const rows=[],frames=[],starts=[],ends=[],pulses=[];
  let exponent=0;
  for(let i=0;i<count;i++){
    const q=labels[i],j=(i+1)%count,next=labels[j],f=charts[i],g=charts[j];
    const e=i+1===count?mod(1-exponent,order):1+r(order-1);
    const hidden=powers[e].map(row=>row.concat(Array(d).fill(0)));
    for(let u=0;u<d;u++){
      const b=list(d,v=>Number(v===u+Number(i===loss))+2*r(8));
      hidden.push(list(k,()=>r(16)).concat(b));
    }
    const h=list(width,()=>r(16)),bias=apply(g.write,h);
    const a=mul(mul(g.write,hidden),f.matrix);
    need(same(mul(g.read,a),mul(powers[e],f.read)),"moving observation");
    rows[q]={delay:delay[i],next,emit:emit[i],matrix:a.map((row,l)=>row.concat(bias[l]))};
    starts[q]=frames.length;
    for(let age=0;age<delay[i];age++)frames.push({
      q,age,rounds:i,pulses:pulses.length,exponent,read:f.read,write:f.write
    });
    ends.push({at:frames.length,bias:h.slice(0,k)});
    if(emit[i])pulses.push(frames.length);
    exponent=(exponent+e)%order;
  }
  need(exponent===1&&frames.length===period,"invalid lap");
  return {k,d,period,order,powers,frames,starts,ends,pulses,
    digits:[0,k,k+1].map(j=>permutation.indexOf(j)),node:{kind:"machine",width,rows}};
}

function cursor(c,p,t){
  const a=c.starts[p.q]+p.age,initial=c.frames[a];
  const u=BigInt(a)+t,period=BigInt(c.period),n=u/period,b=c.frames[Number(u%period)];
  return {q:b.q,age:b.age,pulses:p.pulses+n*BigInt(c.pulses.length)+BigInt(b.pulses-initial.pulses),
    rounds:p.rounds+n*BigInt(c.ends.length)+BigInt(b.rounds-initial.rounds)};
}

function generate(seed,index){
  need(/^[0-9a-f]{32}$/.test(seed)&&Number.isSafeInteger(index)&&index>=0,"invalid key or index");
  const r=draws(seed,index),n=4+index%2;
  const periods=shuffled([17,19,23,29,31,37],r).slice(0,n);
  const primes=shuffled([43,47,53,59,61,67,71,73],r).slice(0,n);
  const clocks=periods.map((p,i)=>machine(index<6?2:index<12?3:2+i%2,2+r(3),p,r));
  const strides=clocks.map((c,i)=>primes[i]*((index+i)%3?c.pulses.length:1));
  const meet=BigInt(6000+r(6000)),period=periods.reduce((v,p,i)=>v*BigInt(p*primes[i]),1n);
  const parts=clocks.map((c,i)=>{
    const {q,age}=c.frames[mod(-Number(meet),c.period)];
    const pulses=(1n<<BigInt(76+i))+BigInt(r(100000));
    return {q,age,pulses,rounds:3n*pulses+BigInt(r(500)),x:list(c.node.width,()=>r(16))};
  });
  const wires=[];
  clocks.forEach((c,to)=>{
    const [unitDigit,oddDigit,evenDigit]=c.digits;
    const actions=[
      {op:"xor",digit:oddDigit,value:1+2*r(8)},
      {op:"add",digit:oddDigit,value:1+2*r(8)},
      {op:"xor",digit:evenDigit,value:2+4*r(4)},
      {op:"add",digit:unitDigit,value:1+2*r(8)},
      {op:"add",digit:evenDigit,value:1+2*r(8)}
    ];
    const sources=shuffled(list(n,i=>i),r);
    sources.forEach((from,j)=>{
      const every=strides[from],u=cursor(clocks[from],parts[from],meet);
      const phase=mod(-Number(u.pulses%BigInt(every)),every);
      wires.push({event:"pulse",from,to,every,phase,action:actions[j]});
    });
  });
  shuffled(wires,r);
  const spec={nodes:clocks.map(c=>c.node),wires};
  const start={parts,t:(1n<<127n)+BigInt(r(99999)),calls:17n,clocks:19n,counts:wires.map(()=>BigInt(r(10000)))};
  const bound=BigInt(Math.max(...clocks.map(c=>4*c.d*c.period)));
  const watch={node:r(n),event:"pulse"},first=firstPulse(clocks[watch.node],parts[watch.node]);
  const scale=index<15?1n<<BigInt(256+101*index):(1n<<4095n)/period+1n;
  const huge=meet+period*(scale+BigInt(r(65536)));
  const queries=[[0n],[bound-1n],[bound],[bound+1n],[meet-1n],[meet],[meet+1n],[meet+BigInt(150+r(501))],
    [first-1n,watch],[meet,watch],[10n**18n],[huge-1n],[huge],[huge+1n],[(1n<<4096n)-1n-start.t]];
  return {index,spec,start,clocks,meet,period,huge,queries,bound,watch};
}

function firstPulse(c,p){
  const a=c.starts[p.q]+p.age;
  return BigInt(c.pulses.find(t=>t>a)-a);
}

function observed(g,i,t){
  const c=g.clocks[i],p=g.start.parts[i],a=c.starts[p.q]+p.age,initial=c.frames[a];
  const span=c.order*c.period;
  const rotate=(tick,sign,x)=>{
    const f=c.frames[tick%c.period];
    const e=mod(sign*(Math.floor(tick/c.period)+f.exponent),c.order);
    return apply(c.powers[e],x);
  };
  let y=rotate(a,-1,apply(initial.read,p.x));
  function include(first,step,delta){
    if(BigInt(first)>t)return;
    const n=(t-BigInt(first))/BigInt(step)+1n,m=span/gcd(span,step);
    const whole=Number(n/BigInt(m)&15n),tail=Number(n%BigInt(m));
    for(let b=0;b<(whole?m:tail);b++){
      const tick=(a+first+b*step)%span;
      const v=rotate(tick,-1,delta(c.frames[tick%c.period]));
      y=add(y,v,whole+Number(b<tail));
    }
  }
  for(const {at,bias} of c.ends)include(positive(at-a,c.period),c.period,()=>bias);
  for(const {from,to,every,phase,action} of g.spec.wires){
    if(to!==i)continue;
    const src=g.clocks[from],base=g.start.parts[from],offset=src.starts[base.q]+base.age;
    const e=src.pulses.length,length=every/gcd(e,every);
    const residue=Number((base.pulses+BigInt(phase))%BigInt(every));
    for(let j=0;j<e;j++){
      const ordinal=mod(j-src.frames[offset].pulses,e)+1;
      let n=0;
      while(n<length&&(residue+ordinal+n*e)%every)n++;
      if(n===length)continue;
      const first=positive(src.pulses[j]-offset,src.period)+n*src.period;
      include(first,length*src.period,f=>f.read.map(row=>row[action.digit]*action.value&15));
    }
  }
  return rotate(Number((BigInt(a)+t)%BigInt(span)),1,y);
}

function direct(g,state,ticks){
  const {nodes,wires}=g.spec;
  const {parts,counts}=state;
  for(let n=0;n<ticks;n++){
    const emitted=[];
    parts.forEach((p,i)=>{
      const row=nodes[i].rows[p.q];
      if(++p.age<row.delay)return;
      p.q=row.next;
      p.age=0;
      p.rounds++;
      p.x=apply(row.matrix,p.x.concat(1));
      if(row.emit){
        emitted[i]=true;
        p.pulses++;
      }
    });
    wires.forEach(({from,to,every,phase,action},j)=>{
      if(!emitted[from]||(parts[from].pulses+BigInt(phase))%BigInt(every))return;
      const x=parts[to].x,{op,digit,value}=action;
      x[digit]=op==="xor"?x[digit]^value:(x[digit]+value)&15;
      counts[j]++;
    });
  }
  state.t+=BigInt(ticks);
}

function oracle(g,t,watch){
  const {start,clocks,spec,bound}=g;
  let hit=null;
  if(watch){
    const first=firstPulse(clocks[watch.node],start.parts[watch.node]);
    if(first<=t){
      t=first;
      hit={...watch,t:start.t+t,lanes:[]};
    }
  }
  const state=structuredClone(start),cut=t>bound?t-bound:0n;
  if(cut){
    state.t+=cut;
    state.parts=clocks.map((c,i)=>{
      const p=cursor(c,start.parts[i],cut);
      const f=c.frames[c.starts[p.q]+p.age];
      p.x=apply(f.write,observed(g,i,cut).concat(Array(c.d).fill(0)));
      return p;
    });
    spec.wires.forEach(({from,every,phase},j)=>{
      const deliveries=p=>(p.pulses+BigInt(phase))/BigInt(every);
      state.counts[j]+=deliveries(state.parts[from])-deliveries(start.parts[from]);
    });
  }
  direct(g,state,Number(t-cut));
  state.parts.forEach(({x,...p},i)=>{
    const c=clocks[i],f=c.frames[c.starts[p.q]+p.age];
    need(same(p,cursor(c,start.parts[i],t)),"clock disagreement");
    need(same(apply(f.read,x),observed(g,i,t)),"observation disagreement");
  });
  return {state,hit};
}

module.exports={generate,oracle};

function canonical(x){
  if(typeof x==="bigint")return [String(x),"n"];
  if(Array.isArray(x))return x.map(canonical);
  if(x&&typeof x==="object")return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]));
  return x;
}
const digest=x=>createHash("sha256").update(JSON.stringify(canonical(x))).digest("hex");
const answer=({state,hit})=>({state,hit});
const rejects=f=>{try{f();return false}catch{return true}};

function compare(a,b,where){
  if(!same(a,b))throw Error(where+" had "+digest(a)+" expected "+digest(b));
}

function assess(p,g,queries,expected,stat){
  const law=p.feedback(g.start),cost=law.cost();
  stat.accepted=cost.accepted;
  stat.bill=Object.fromEntries(["steps","lifts","space","tape","work"].map(k=>[k,cost[k]]));
  if(!cost.accepted){
    stat.refusal=cost.reason;
    compare(law.proof(),null,"refusal proof");
    return;
  }
  const certificate=structuredClone(law.proof()),verified=p.verifyFeedback(g.start,certificate);
  need(law.matches(g.start)&&verified.matches(g.start),"entry guard");
  stat.proof=digest(certificate);
  stat.local=law.info().local.map(v=>v.type);
  certificate.receivers.forEach((proof,i)=>{
    if(proof.type!=="Observer")return;
    const {k,d,order}=g.clocks[i];
    compare([proof.rank,proof.depth,proof.order,proof.dims],[k,d,order,list(d+1,j=>d-j)],"discovered geometry");
  });
  const actual=queries.map(([t,w],i)=>{
    const a=verified.advance(g.start,t,w);
    compare(answer(a),expected[i],"query "+i);
    if(a.work.route==="feedback"&&a.work.cuts===0){
      stat.matches++;
      if(t>=10n**18n)stat.wide++;
    }else stat.delegated++;
    return answer(a);
  });
  stat.output=digest(actual);
  return {law,verified,certificate};
}

function score(seed,index,current,frozen){
  const status=()=>({accepted:false,matches:0,wide:0,delegated:0});
  const record={index,native:0,current:status(),residue:status(),restart:status(),edits:[],credit:0,failures:[]};
  let stage="generate";
  try{
    const g=generate(seed,index),{spec,start,queries,clocks,meet,period,watch}=g;
    const input=digest({spec,start,queries});
    Object.assign(record,{input,period:String(period),meet:Number(meet),
      dimensions:clocks.map(c=>[c.k,c.d]),laps:clocks.map(c=>c.period),orders:clocks.map(c=>c.order),
      strides:clocks.map((c,i)=>spec.wires.find(w=>w.from===i).every)});
    stage="reference";
    const expected=queries.map(q=>oracle(g,...q));
    for(const i of [5,12])need(expected[i].state.counts.every((v,j)=>v===expected[i-1].state.counts[j]+1n),"joint batch");
    const edited=structuredClone(start);
    edited.parts[0].x[clocks[0].digits[0]]^=1;
    const edit={...g,start:edited},editQueries=[[meet],[10n**18n]],changed=editQueries.map(q=>oracle(edit,...q));
    need(!same(changed[1].state.parts[0].x,expected[10].state.parts[0].x),"lost observation");
    const restart={...g,start:expected[11].state},restartQueries=[[1n,watch],[10n**18n]];
    const resumed=restartQueries.map(q=>oracle(restart,...q));
    compare(resumed[0],{state:expected[12].state,hit:{...watch,t:start.t+g.huge,lanes:[]}},"watch at giant tie");
    record.reference=digest(expected);
    record.extra=digest({changed,resumed});
    stage="native";
    const p=current.compile(spec),native=[];
    function check(s,q,want){
      const a=p.native(s,...q);
      need(a.work.skipped===0n,"unexpected native skip");
      native.push(answer(a));
      compare(answer(a),want,"native "+record.native);
      record.native++;
    }
    for(let i=0;i<10;i++)check(start,queries[i],expected[i]);
    check(edited,editQueries[0],changed[0]);
    check(restart.start,restartQueries[0],resumed[0]);
    record.nativeDigest=digest(native);
    stage="wire edit";
    const altered=structuredClone(spec);
    altered.wires[0].action.value^=8;
    const alt=current.compile(altered),mutant={...restart,spec:altered};
    const target=oracle(mutant,1n,watch);
    const actual=answer(alt.native(restart.start,1n,watch));
    compare(actual,target,"wire mutation");
    need(!same(actual,resumed[0]),"wire sensitivity");
    record.edits.push("wire");
    record.mutant=digest(actual);
    stage="order edit";
    const reverse={nodes:spec.nodes,wires:spec.wires.slice().reverse()};
    const reversed=answer(current.compile(reverse).native(restart.start,1n,watch));
    compare(reversed,oracle({...restart,spec:reverse},1n,watch),"wire order mutation");
    clocks.forEach(({digits},i)=>{
      const before=resumed[0].state.parts[i].x[digits[1]],after=reversed.state.parts[i].x[digits[1]];
      need(((before-after)&3)===2,"tie order sensitivity");
    });
    record.edits.push("order");
    record.reversed=digest(reversed);
    stage="frozen";
    assess(frozen.compile(spec),g,queries,expected,record.residue);
    stage="feedback";
    const runner=assess(p,g,queries,expected,record.current);
    if(runner){
      const {law,verified,certificate}=runner;
      stage="payload edit";
      need(law.matches(edited)&&verified.matches(edited),"payload guard");
      for(const [j,q] of editQueries.entries()){
        const a=verified.advance(edited,...q);
        compare(answer(a),changed[j],"edited "+j);
        need(a.work.route==="feedback"&&a.work.cuts===0,"edited delegation");
      }
      record.edits.push("payload");
      stage="selector edit";
      const shifted=structuredClone(start);
      shifted.parts[0].pulses++;
      need(!law.matches(shifted)&&!verified.matches(shifted),"accepted phase edit");
      record.edits.push("selector");
      stage="proof edit";
      const bad=structuredClone(certificate);
      bad.receivers[0].period+=1n;
      need(rejects(()=>p.verifyFeedback(start,bad)),"accepted altered proof");
      if(certificate.receivers[0].type==="Observer"){
        const alteredProjection=structuredClone(certificate);
        alteredProjection.receivers[0].P[0][0]^=8;
        need(rejects(()=>p.verifyFeedback(start,alteredProjection)),"accepted altered projection");
      }
      record.edits.push("proof");
      stage="program edit";
      need(rejects(()=>alt.verifyFeedback(start,certificate)),"accepted changed declaration");
      record.edits.push("program");
    }
    stage="restart";
    assess(p,restart,restartQueries,resumed,record.restart);
    stage="input";
    compare(digest({spec,start,queries}),input,"input changed");
    if(record.current.matches===queries.length&&record.restart.matches===restartQueries.length&&record.edits.length===6)record.credit=1;
  }catch(e){
    record.failures.push({stage,error:String(e)});
  }
  return record;
}

function run(seed){
  need(process.argv.length===3&&/^[0-9a-f]{32}$/.test(seed),"use 32 lowercase hexadecimal digits");
  const current=require("../web/invariant.js"),frozen=require("../../residue/web/residue.js");
  const cases=list(18,i=>score(seed,i,current,frozen)),sum=f=>cases.reduce((s,r)=>s+Number(f(r)),0);
  const totals=k=>({accepted:sum(r=>r[k].accepted),refused:sum(r=>"refusal" in r[k]),
    matches:sum(r=>r[k].matches),wide:sum(r=>r[k].wide),delegated:sum(r=>r[k].delegated)});
  const coverage={graphs:cases.length,credit:sum(r=>r.credit),failed:sum(r=>r.failures.length>0),
    native:sum(r=>r.native),possibleNative:12*cases.length,possible:15*cases.length,possibleWide:5*cases.length,
    current:totals("current"),residue:totals("residue"),restart:totals("restart"),possibleRestart:2*cases.length,
    edits:Object.fromEntries(["wire","order","payload","selector","proof","program"].map(k=>[k,sum(r=>r.edits.includes(k))]))};
  const result={version:1,seed,development:seed==="0".repeat(32),coverage,
    input:digest(cases.map(r=>r.input)),output:digest(cases),cases};
  console.log(JSON.stringify(result));
  if(coverage.failed)process.exitCode=1;
}

if(require.main===module)run(process.argv[2]);
