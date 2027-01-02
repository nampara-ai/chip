const Spectrum=require("../../spectrum/web/spectrum.js");
const archive=require("../evidence/transfer.json");

function common(a,b){
  let x=a,y=b;
  while(y)[x,y]=[y,x%y];
  const n=a/x*b;
  assert(Number.isSafeInteger(n));
  return n;
}

function trajectory(g,schedule,i){
  const {L,initial,rows,prefix}=g,pair=g.fan&&i!==0;
  const active=schedule.filter((_,j)=>j===1||j===i||pair&&j===0);
  const span=active.reduce((p,s)=>common(p,s.step),L);
  const edits=new Uint8Array(span/L);
  function edit(offset,mask){
    const r=prefix.findLastIndex(t=>t<=offset);
    return r===i?mask:pair&&r===0?mask<<4:0;
  }
  for(const {first,step,mask} of active){
    for(let t=first;t<span;t+=step)edits[Math.floor(t/L)]^=edit(t%L,mask);
  }
  function run(input,xor,completed){
    let v=input&15,u=(input^xor)>>4;
    for(let r=0;r<completed;r++){
      if(r===i)v^=xor&15;
      const row=rows[r],a=row[i];
      v=(a[0]*v+a[1]+a[2]*u)&15;
      if(pair)u=(row[0][0]*u+row[0][1])&15;
    }
    if(completed===i)v^=xor&15;
    return v+16*u;
  }
  const seen=new Map(),blocks=[];
  let x=initial[i]+(pair?16*initial[0]:0);
  while(!seen.has(x)){
    assert(blocks.length<(pair?256:16));
    seen.set(x,blocks.length);
    const trace=new Uint8Array(edits.length);
    for(let lap=0;lap<edits.length;lap++){
      trace[lap]=x;
      x=run(x,edits[lap],N);
    }
    blocks.push(trace);
  }
  const lead=seen.get(x),cycle=blocks.length-lead;
  function at(dt,q){
    const n=dt/BigInt(span),t=Number(dt%BigInt(span));
    const k=n<BigInt(lead)?Number(n):lead+Number((n-BigInt(lead))%BigInt(cycle));
    const start=t-t%L;
    let xor=0;
    for(const {first,step,mask} of active){
      const next=first+Math.ceil((start-first)/step)*step;
      if(next<=t)xor^=edit(next-start,mask);
    }
    return run(blocks[k][start/L],xor,q);
  }
  return {span,lead,cycle,at};
}

function driftReference(g,program){
  const {L,streams}=g;
  const schedule=streams.map(({at,d,start,mask},i)=>{
    const period=i===1?L+1:L;
    const first=start*period+at,step=d*period;
    assert(first>0&&first<step&&step>L);
    if(i!==1)assert.equal(g.prefix.findLastIndex(t=>t<=at),i);
    return {first,step,mask};
  });
  const period=schedule.reduce((p,s)=>common(p,s.step),L);
  const projections=series(N,i=>trajectory(g,schedule,i));
  const spans=projections.map(({span,lead,cycle})=>({span,lead,cycle}));
  function exact(dt,watch){
    const state=structuredClone(g.state);
    let hit=null;
    if(watch&&dt>=BigInt(schedule[1].first)){
      assert.deepEqual(watch,{node:2,event:"pulse"});
      dt=BigInt(schedule[1].first);
      hit={...watch,t:state.t+dt,lanes:[]};
    }
    state.t+=dt;
    state.parts.forEach((p,i)=>{
      const rows=program.nodes[i].rows;
      const length=BigInt(rows.reduce((sum,r)=>sum+r.delay,0));
      const full=dt/length;
      p.rounds+=full*BigInt(rows.length);
      p.pulses+=full*BigInt(rows.filter(r=>r.emit).length);
      p.age=Number(dt%length);
      for(const r of rows){
        if(p.age<r.delay)break;
        p.age-=r.delay;
        p.q=r.next;
        p.rounds++;
        if(r.emit)p.pulses++;
      }
    });
    const q=state.parts[0].q;
    const y=projections.map(p=>p.at(dt,q));
    if(g.fan)for(const v of y.slice(1))assert.equal(v>>4,y[0],"driver copy");
    state.parts[0].x=g.encode(y.map(v=>v&15),q);
    program.wires.forEach(({from},j)=>{
      const {first,step}=schedule[from-1];
      if(dt>=BigInt(first))state.counts[j]+=1n+(dt-BigInt(first))/BigInt(step);
    });
    return {state,hit};
  }
  return {schedule,period:BigInt(period),spans,exact};
}

function checkDrift(record,g){
  const {L,state:s,laps}=g,program=structuredClone(g.program);
  program.nodes[2].rows.at(-1).delay++;
  record.input=hash([program,s,g.rows,g.initial,laps]);
  if(seed===archive.seed){
    const old=archive.cases.find(c=>c.index===record.index&&c.control);
    assert.equal(old.input,record.input,"historical control");
    assert(old.ok&&!old.accepted&&old.reason==="tape limit");
  }
  const {schedule,period,spans,exact}=driftReference(g,program);
  Object.assign(record,{L,period,spans});
  const source=structuredClone(program),start=structuredClone(s);
  const plan=Spectrum.compile(source),law=plan.feedback(start),info=law.info();
  record.accepted=info.accepted;
  assert(info.accepted,info.reason);
  const receiver=info.local[0];
  assert.equal(receiver.type,"Frames");
  assert.equal(receiver.period,period);
  assert.equal(receiver.labels,L+N-1);
  Object.assign(record,{widths:receiver.widths,labels:receiver.labels,ops:receiver.ops});
  const proof=law.proof();
  record.proof=hash(proof);
  const verified=plan.verifyFeedback(start,proof);
  assert(verified.matches(start));
  assert.deepEqual(proof,law.proof());
  const altered=structuredClone(proof);
  altered.receivers[0].words[0].table[0]^=1;
  assert.throws(()=>plan.verifyFeedback(start,altered),/receiver proof mismatch/);
  record.forgeryRejected=true;
  assert.deepEqual(start,s,"feedback input mutation");
  const answers=[];
  const routes={runner:law.advance,verified:verified.advance,automatic:plan.advance,native:plan.native};
  function compare(dt,watch,expected,giant){
    for(const [name,advance] of Object.entries(routes)){
      if(giant&&name==="native")continue;
      record.step=[name,dt,watch];
      const input=structuredClone(s),request=structuredClone(watch);
      const {state,hit,work}=advance(input,dt,request);
      assert.deepEqual(input,s,"advance input mutation");
      assert.deepEqual(request,watch,"watch mutation");
      assert.deepEqual({state,hit},expected,"full state or hit");
      if(giant||name==="runner"||name==="verified")assert.equal(work.route,"feedback");
      if(name==="native")assert.equal(work.skipped,0n);
      answers.push(hash([name,dt,watch,state,hit,work.route]));
      record.comparisons++;
    }
    if(giant)record.giant++;
    else record.bounded++;
  }
  const {first,step}=schedule[1];
  const near=new Set([0,83*L+1,143*L-1]);
  const far=new Set();
  const around=t=>{for(const d of [-1n,0n,1n])far.add(t+d)};
  const phases=new Set();
  for(let k=0;k<L;k++){
    const t=first+k*step;
    phases.add(t%L);
    for(const d of [-1,0,1])near.add(t+d);
    around(BigInt(t)+laps*BigInt(step));
  }
  assert.equal(phases.size,L);
  for(const s of schedule)around(BigInt(s.first)+laps*BigInt(s.step));
  around(laps*period);
  let previous=s;
  for(const ticks of [...near].sort((a,b)=>a-b)){
    const dt=BigInt(ticks);
    record.step=["literal",dt];
    const expected=literal(program,previous,s.t+dt-previous.t);
    previous=expected.state;
    assert.deepEqual(exact(dt),expected,"literal cross-check");
    compare(dt,undefined,expected,false);
  }
  const watch={node:2,event:"pulse"};
  for(const dt of [BigInt(first-1),BigInt(first+3)]){
    const expected=literal(program,s,dt,watch);
    assert.deepEqual(exact(dt,watch),expected,"watch cross-check");
    compare(dt,watch,expected,false);
  }
  const stops=new Set(spans.map(p=>p.span*(p.lead+p.cycle)+1));
  let baseline=s;
  for(const limit of [...stops].sort((a,b)=>a-b)){
    while(baseline.t<s.t+BigInt(limit)){
      const elapsed=baseline.t-s.t,left=BigInt(limit)-elapsed;
      const length=left>4000000n?4000000n:left;
      record.step=["native cycle",elapsed,length];
      const input=structuredClone(baseline);
      const {state,hit,work}=plan.native(input,length);
      assert.deepEqual(input,baseline,"native cycle mutation");
      assert.equal(work.skipped,0n);
      assert.deepEqual({state,hit},exact(elapsed+length),"native cycle cross-check");
      answers.push(hash(["cycle",elapsed,length,state,hit,work.route]));
      baseline=state;
      record.cycleChecks++;
      record.comparisons++;
    }
  }
  for(const dt of far)compare(dt,undefined,exact(dt),true);
  assert.deepEqual(source,program,"program mutation");
  assert.deepEqual(proof,law.proof(),"proof mutation");
  delete record.step;
  record.results=hash(answers);
  record.ok=true;
}

const cases=[];
for(let index=0;index<12;index++){
  const record={index,fan:Boolean(index%2),bounded:0,cycleChecks:0,giant:0,comparisons:0,ok:false};
  cases.push(record);
  try{checkDrift(record,generate(index))}
  catch(error){record.error=String(error).slice(0,500)}
}
const sum=k=>cases.reduce((a,c)=>a+c[k],0);
const failures=cases.filter(c=>!c.ok).length;
console.log(json({seed,cases,digest:hash([seed,cases]),failures,accepted:cases.filter(c=>c.accepted).length,
  bounded:sum("bounded"),cycleChecks:sum("cycleChecks"),giant:sum("giant"),comparisons:sum("comparisons")}));
if(failures)process.exitCode=1;
