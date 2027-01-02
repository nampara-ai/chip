"use strict";

const {createHash}=require("node:crypto");
const {isDeepStrictEqual:same}=require("node:util");
const {compile}=require("../web/residue.js");

const key=process.argv[2];
if(process.argv.length!==3 || !(key==="development" || /^[0-9a-f]{32}$/.test(key))){
  throw Error("Use development or a 32 digit lowercase hexadecimal key");
}

const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const sum=a=>a.reduce((v,x)=>v+x,0);
const dot=(a,b)=>sum(a.map((x,i)=>x*b[i]))&15;
const product=(a,b)=>a.map(row=>list(b[0].length,i=>dot(row,b.map(r=>r[i]))));
const identity=n=>list(n,i=>list(n,j=>+(i===j)));
const inverse=a=>[1,3,5,7,9,11,13,15].find(x=>(a*x&15)===1);
const residue=x=>Number(x&15n);
const canonical=x=>typeof x==="bigint"?["BigInt",String(x)]:
  Array.isArray(x)?x.map(canonical):x && typeof x==="object"?
    Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const digest=x=>createHash("sha256").update(JSON.stringify(canonical(x))).digest("hex");

function stream(id){
  let pos=0,block;
  return n=>{
    if(pos%8===0)block=createHash("sha256").update("transfer/1/"+key+"/"+id+"/"+(pos/8)).digest();
    return block.readUInt32BE(4*(pos++%8))%n;
  };
}

function shuffle(a,r){
  for(let i=a.length-1;i>0;i--){
    const j=r(i+1);
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
}

function basis(n,r){
  const a=identity(n),b=identity(n);
  for(let k=0;k<5*n;k++){
    const i=r(n),j=(i+1+r(n-1))%n;
    for(let l=0;l<n;l++){
      a[i][l]^=a[j][l];
      b[l][j]^=b[l][i];
    }
  }
  return {a,b};
}

function cycle(period,width,carry,r){
  const m=4+r(3),d=width-Number(carry);
  const delays=list(m,()=>1);
  for(let j=m;j<period;j++)delays[r(m)]++;
  if(delays.every(v=>v===delays[0]))throw Error("constant delays");
  const labels=shuffle(list(m,i=>i),r);
  const emit=shuffle(list(m-1,i=>i<Math.ceil(m/2)-1),r).concat(true);
  const loss=r(m);
  const chart=list(m,()=>basis(d,r));
  const form=list(m,()=>[1+2*r(8),...list(width-1,()=>8*r(2))]);
  form[0][1]=8;
  form[1][1]=0;
  const rows=[],byTick=[],byLabel=[],ends=[],pulses=[];
  let elapsed=0;
  for(let i=0;i<m;i++){
    const j=(i+1)%m;
    const shift=list(d,u=>list(d,v=>+(v===u+Number(i===loss))));
    const parity=product(product(chart[j].a,shift),chart[i].b);
    const block=parity.map(row=>row.map(x=>(x&1)+2*(1+r(7))));
    let a=block,b=list(d,()=>r(16));
    if(carry){
      const left=identity(width),right=identity(width);
      left[0]=form[j].map((v,k)=>k?(-inverse(form[j][0])*v&15):inverse(v));
      right[0]=form[i];
      a=product(product(left,[[1,...list(d,()=>0)],...block.map(row=>[1+r(15),...row])]),right);
      b=[r(16),...b];
    }
    const matrix=a.map((row,k)=>row.concat(b[k]));
    rows[labels[i]]={next:labels[j],delay:delays[i],emit:emit[i],matrix};
    byLabel[labels[i]]=form[i];
    for(let age=0;age<delays[i];age++)byTick.push({q:labels[i],age});
    ends.push(elapsed+=delays[i]);
    if(emit[i])pulses.push(elapsed);
  }
  return {period,byTick,ends,pulses,form:byLabel,node:{kind:"machine",width,rows}};
}

function build(id){
  const r=stream(id),carry=id>=12,n=4+id%2;
  const periods=shuffle([17,19,23,29,31,37,41],r);
  const strides=shuffle([43,47,53,59,61,67,71,73,79,83,89],r).slice(0,n);
  const clocks=strides.map((v,i)=>cycle(periods[i],3+r(3),carry,r));
  const nodes=clocks.map(c=>c.node),wires=[];
  for(let to=0;to<n;to++){
    const digit=1+r(nodes[to].width-1);
    for(let from=0;from<n;from++){
      const j=(from-to+n)%n;
      const action={op:j%2?"add":"xor",digit:j<2?digit:j===3?0:1+r(nodes[to].width-1),value:1+2*r(7)};
      wires.push({event:"pulse",from,to,every:strides[from],action});
    }
  }
  shuffle(wires,r);
  const meet=BigInt(10000+r(6000));
  const period=clocks.reduce((v,c,i)=>v*BigInt(c.period*strides[i]),1n);
  const parts=clocks.map((c,i)=>{
    c.phase=Number((-meet%BigInt(c.period)+BigInt(c.period))%BigInt(c.period));
    const pulses=((1n<<80n)+BigInt(r(10000)))*BigInt(strides[i])-position(c,meet).pulses;
    return {...c.byTick[c.phase],rounds:3n*pulses+BigInt(r(200)),pulses,x:list(c.node.width,()=>r(16))};
  });
  const s={t:(1n<<120n)+BigInt(r(10000)),counts:wires.map(()=>BigInt(r(10000))),calls:0n,clocks:0n,parts};
  const watch={node:r(n),event:"pulse"};
  const huge=meet+period*((1n<<BigInt(317+37*id))+BigInt(r(100000)));
  const partial=huge+BigInt(periods[0]*strides[0]*periods[1]*strides[1]);
  const queries=[
    [0n],[meet-1n],[meet],[meet+1n],[meet+BigInt(500+r(900))],[meet,watch],
    [huge-1n],[huge],[huge+1n],[partial],[huge+BigInt(30+r(300))],
    [(1n<<BigInt(1536+id))+BigInt(r(200000))]
  ];
  return {id,carry,clocks,nodes,wires,s,meet,period,queries,strides};
}

function position(c,t){
  const time=t+BigInt(c.phase),p=BigInt(c.period),laps=time/p,rem=Number(time%p);
  function count(a){
    return laps*BigInt(a.length)+BigInt(a.filter(v=>v<=rem).length-a.filter(v=>v<=c.phase).length);
  }
  return {...c.byTick[rem],rounds:count(c.ends),pulses:count(c.pulses)};
}

function periodSum(until,len,offsets,weight){
  const laps=until/BigInt(len),rem=Number(until%BigInt(len));
  let total=0,tail=0;
  for(const tick of offsets){
    const value=weight(tick);
    total+=value;
    if(tick<=rem)tail+=value;
  }
  return (residue(laps)*total+tail)&15;
}

function gauge(data,i,t){
  const {clocks,wires,s}=data;
  const c=clocks[i],initial=s.parts[i];
  const q=tick=>c.byTick[(c.phase+tick)%c.period].q;
  const rowTicks=c.ends.map(v=>(v-c.phase+c.period-1)%c.period+1);
  let value=dot(c.form[initial.q],initial.x);
  value+=periodSum(t,c.period,rowTicks,tick=>{
    const row=c.node.rows[q(tick-1)];
    return dot(c.form[q(tick)],row.matrix.map(a=>a.at(-1)));
  });
  for(const {from,to,every,action} of wires){
    if(to!==i)continue;
    const src=clocks[from];
    const len=src.period*every*(i===from?1:c.period),offsets=[];
    let phase=Number(s.parts[from].pulses%BigInt(every));
    const pulses=src.pulses.map(v=>(v-src.phase+src.period-1)%src.period+1).sort((a,b)=>a-b);
    for(let base=0;base<len;base+=src.period){
      for(const pulse of pulses){
        phase=(phase+1)%every;
        if(!phase)offsets.push(base+pulse);
      }
    }
    if(phase!==Number(s.parts[from].pulses%BigInt(every)))throw Error("calendar closure");
    value+=periodSum(t,len,offsets,tick=>c.form[q(tick)][action.digit]*action.value);
  }
  return value&15;
}

function reference(data,dt,watch){
  const {s,nodes,wires,clocks,carry}=data;
  let hit=null;
  if(watch){
    const c=clocks[watch.node];
    const first=BigInt(c.pulses.find(t=>t>c.phase)-c.phase);
    if(first<=dt){
      dt=first;
      hit={t:s.t+dt,...watch,lanes:[]};
    }
  }
  const bound=BigInt(Math.max(...clocks.map(c=>4*(c.node.width-Number(carry))*c.period)));
  const start=dt>bound?dt-bound:0n;
  const state=structuredClone(s);
  state.t+=dt;
  if(start){
    state.parts=clocks.map((c,i)=>{
      const part=position(c,start);
      part.rounds+=s.parts[i].rounds;
      part.pulses+=s.parts[i].pulses;
      part.x=Array(c.node.width).fill(0);
      if(carry)part.x[0]=inverse(c.form[part.q][0])*gauge(data,i,start)&15;
      return part;
    });
    wires.forEach(({from,every},i)=>{
      state.counts[i]+=state.parts[from].pulses/BigInt(every)-s.parts[from].pulses/BigInt(every);
    });
  }
  const parts=state.parts;
  for(let tick=0;tick<Number(dt-start);tick++){
    const emit=[];
    for(const [i,p] of parts.entries()){
      const row=nodes[i].rows[p.q];
      if(++p.age!==row.delay)continue;
      p.age=0;
      p.q=row.next;
      p.rounds++;
      p.x=row.matrix.map(a=>dot(a,p.x.concat(1)));
      if(row.emit){
        p.pulses++;
        emit[i]=true;
      }
    }
    wires.forEach(({from,to,every,action:{op,digit,value}},i)=>{
      if(!emit[from] || parts[from].pulses%BigInt(every))return;
      const x=parts[to].x;
      x[digit]=op==="add"?(x[digit]+value)&15:x[digit]^value;
      state.counts[i]++;
    });
  }
  if(carry)parts.forEach((p,i)=>{
    if(dot(clocks[i].form[p.q],p.x)!==gauge(data,i,dt))throw Error("gauge disagreement");
  });
  return {state,hit};
}

const observable=({state,hit})=>({state,hit});
function compare(record,where,actual,expected){
  if(!same(actual,expected)){
    record.failures.push({where,actual:digest(actual),expected:digest(expected)});
    return false;
  }
  return true;
}

function rejects(run){
  try{run();return false;}catch{return true;}
}

function trial(id){
  const report={id,family:id<12?"finite":"persistent",accepted:false,credit:0,
    nativeMatches:0,feedbackMatches:0,hugeMatches:0,mutations:[],failures:[]};
  let stage="generate";
  try{
    const data=build(id);
    const {s,nodes,wires,queries,period,meet,strides,clocks}=data;
    const spec={nodes,wires},input=digest({spec,s,queries});
    Object.assign(report,{input,period:String(period),meet:Number(meet),strides,
      periods:clocks.map(c=>c.period),widths:nodes.map(n=>n.width)});
    stage="reference";
    const expected=queries.map(([dt,w])=>reference(data,dt,w));
    report.reference=digest(expected);
    for(const i of [2,7]){
      if(expected[i].state.counts.some((v,j)=>v!==expected[i-1].state.counts[j]+1n)){
        throw Error("missing joint batch");
      }
    }
    stage="compile";
    const p=compile(spec),native=[];
    for(let i=0;i<6;i++){
      stage="native "+i;
      const result=observable(p.native(s,...queries[i]));
      native.push(result);
      if(compare(report,stage,result,expected[i]))report.nativeMatches++;
    }
    stage="native joint watch";
    const watch=queries[5][1];
    const result=observable(p.native(expected[1].state,1n,watch));
    native.push(result);
    if(compare(report,stage,result,{state:expected[2].state,hit:{...watch,t:s.t+meet,lanes:[]}}))report.nativeMatches++;
    report.native=digest(native);
    stage="wire mutation";
    const changed=structuredClone(spec);
    changed.wires[0].action.value^=2;
    const altData={...data,s:expected[1].state,wires:changed.wires,clocks:clocks.map(c=>({...c,phase:c.period-1}))};
    const alternate=reference(altData,1n);
    const alt=compile(changed);
    const alternateNative=observable(alt.native(altData.s,1n));
    if(compare(report,stage,alternateNative,alternate) && compare(report,"wire sensitivity",same(alternate,expected[2]),false)){
      report.mutations.push("wire");
    }
    report.mutant=digest(alternateNative);
    stage="feedback";
    const law=p.feedback(s),cost=law.cost();
    report.accepted=cost.accepted;
    report.charges=Object.fromEntries(["steps","lifts","space","tape","work"].map(k=>[k,cost[k]]));
    if(!cost.accepted){
      report.refusal=cost.reason;
      compare(report,"refusal proof",law.proof(),null);
      compare(report,"unchanged input",digest({spec,s,queries}),input);
      return report;
    }
    stage="verify";
    const proof=structuredClone(law.proof()),checked=p.verifyFeedback(s,proof);
    report.proof=digest(proof);
    report.local=law.info().local.map(x=>x.type);
    compare(report,"entry",law.matches(s)&&checked.matches(s),true);
    const actual=[],routes=[];
    for(let i=0;i<queries.length;i++){
      stage="feedback "+i;
      const answer=checked.advance(s,...queries[i]);
      const obs=observable(answer);
      actual.push(obs);
      routes.push(answer.work.route);
      const good=compare(report,stage,obs,expected[i]);
      if(good && answer.work.route==="feedback" && answer.work.cuts===0){
        report.feedbackMatches++;
        if(i>=6)report.hugeMatches++;
      }
    }
    report.routes=[...new Set(routes)];
    report.feedback=digest(actual);
    stage="phase mutation";
    const edited=structuredClone(s);
    edited.parts[0].pulses++;
    if(compare(report,stage,!law.matches(edited)&&!checked.matches(edited),true))report.mutations.push("phase");
    stage="proof mutation";
    const forged=structuredClone(proof);
    if(typeof forged.receivers?.[0]?.period==="bigint")forged.receivers[0].period+=1n;
    else forged.type="invalid";
    if(compare(report,stage,rejects(()=>p.verifyFeedback(s,forged)),true))report.mutations.push("proof");
    stage="program mutation";
    if(compare(report,stage,rejects(()=>alt.verifyFeedback(s,proof)),true))report.mutations.push("program");
    compare(report,"unchanged input",digest({spec,s,queries}),input);
    if(report.feedbackMatches===queries.length && report.nativeMatches===7 &&
       report.mutations.length===4 && !report.failures.length)report.credit=1;
  }catch(error){
    report.failures.push({where:stage,error:String(error)});
  }
  return report;
}

function coverage(rows){
  const total=k=>sum(rows.map(r=>r[k]));
  const count=f=>rows.filter(f).length;
  return {networks:rows.length,accepted:count(r=>r.accepted),credited:total("credit"),
    refused:count(r=>"refusal" in r),failed:count(r=>r.failures.length),
    nativeMatches:total("nativeMatches"),nativePossible:rows.length*7,
    feedbackMatches:total("feedbackMatches"),feedbackPossible:rows.length*12,
    hugeMatches:total("hugeMatches"),hugePossible:rows.length*6,
    mutations:Object.fromEntries(["wire","phase","proof","program"].map(m=>[m,count(r=>r.mutations.includes(m))]))};
}

const trials=list(18,trial);
const result={version:1,key,coverage:coverage(trials),finite:coverage(trials.slice(0,12)),
  persistent:coverage(trials.slice(12)),input:digest(trials.map(r=>r.input)),output:digest(trials),trials};
console.log(JSON.stringify(result));
if(result.coverage.failed)process.exitCode=1;
