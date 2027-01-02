"use strict";

const {createHash}=require("node:crypto");
const {isDeepStrictEqual:equal}=require("node:util");
const seq=(n,f=i=>i)=>Array.from({length:n},(_,i)=>f(i));
const sha=s=>createHash("sha256").update(s).digest();
const digest=x=>sha(JSON.stringify(x,(_,v)=>typeof v==="bigint"?v+"n":v)).toString("hex");

function generate(seed,index){
  let pool=Buffer.alloc(0),block=0;
  function draw(n){
    if(!pool.length)pool=sha(`invariant/clocks/${seed}/${index}/${block++}`);
    const x=pool.readUInt32LE();
    pool=pool.subarray(4);
    return x%n;
  }
  function shuffle(a){
    for(let i=a.length-1;i>0;i--){
      const j=draw(i+1);
      [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  }
  const periods=shuffle([[4,5,7,9],[5,7,8,9],[4,5,7,11],[5,7,8,11],[4,5,9,11]][index%5]);
  if(!(periods[1]%2))[periods[0],periods[1]]=[periods[1],periods[0]];
  const span=periods.reduce((a,b)=>a*b);
  const ports=[],entries=[];
  const nodes=periods.map((duration,node)=>{
    const n=3+draw(Math.min(3,duration-3)),order=shuffle(seq(n));
    const delays=seq(n,()=>1);
    delays[order[0]]++;
    for(let j=n+1;j<duration;j++)delays[draw(n)]++;
    entries.push([order[0],order.at(-1)]);
    const sizes=node<2?shuffle([1,2,3]):[node];
    const width=sizes.reduce((a,b)=>a+b),slots=shuffle(seq(width));
    const groups=sizes.map(size=>slots.splice(0,size));
    ports.push(groups.map(group=>group[draw(group.length)]));
    const rows=seq(n,q=>({
      delay:delays[q],next:order[(order.indexOf(q)+1)%n],
      emit:node!==3&&(q===order[0]||(q!==order.at(-1)&&(node===1?q===order[1]:!!draw(2)))),
      matrix:seq(width,()=>seq(width,()=>0).concat(draw(16)))
    }));
    for(const group of groups){
      const frames=seq(n,()=>shuffle(group.slice()));
      const drop=group.length===2?draw(n):-1;
      for(const [q,{next,matrix}] of rows.entries()){
        for(const [i,out] of frames[next].entries()){
          for(const [j,input] of frames[q].entries()){
            const odd=i===j&&(q!==drop||i!==0);
            matrix[out][input]=odd?1+2*draw(8):2+2*draw(7);
          }
        }
      }
    }
    return {kind:"machine",width,rows};
  });
  const wires=[];
  for(let to=0;to<2;to++){
    const ops=shuffle(["add","xor","set"]);
    for(let from=0;from<3;from++){
      const choices=seq(10,i=>i+2).filter(d=>(span/periods[from])%d===0&&(from!==1||d%2));
      const every=choices[draw(choices.length)],phase=draw(every);
      const op=ops[from],digit=ports[to][from];
      const value=op==="set"?draw(16):op==="add"?1+draw(15):[1,2,3,4,5,6,9,10,11,12,13,14][draw(12)];
      wires.push({from,to,event:"pulse",every,phase,action:{op,digit,value}});
    }
  }
  shuffle(wires);
  const offset=()=> (1n<<BigInt(90+draw(190)))+BigInt(draw(1000000));
  const anchors=nodes.map((_,i)=>{
    const pulse=offset(),wire=wires.find(w=>w.from===i&&w.to===0);
    if(!wire)return pulse;
    return pulse-(pulse+BigInt(wire.phase+1))%BigInt(wire.every);
  });
  function origin(change){
    const parts=nodes.map(({rows,width},i)=>{
      const q=entries[i][change],age=change?0:rows[q].delay-1;
      const pulses=anchors[i]+BigInt(change);
      return {q,age,x:seq(width,()=>draw(16)),pulses,rounds:pulses+offset()};
    });
    return {parts,t:offset(),counts:wires.map(offset),calls:offset(),clocks:offset()};
  }
  const start=origin(0),shifted=origin(1);
  const high=1n<<BigInt([2047,2303,3071,4094][index%4]);
  const giant=(high/BigInt(span)+1n+BigInt(draw(256)))*BigInt(span);
  return {spec:{nodes,wires},start,shifted,span,giant};
}

function literal({nodes,wires},start,steps,watch){
  const state=structuredClone(start),{parts,counts}=state;
  for(let tick=0;tick<steps;tick++){
    state.t++;
    let fired=0;
    for(let i=0;i<nodes.length;i++){
      const a=parts[i],r=nodes[i].rows[a.q];
      if(++a.age<r.delay)continue;
      const x=a.x,next=new Array(x.length);
      for(let j=0;j<x.length;j++){
        const line=r.matrix[j];
        let y=line[x.length];
        for(let k=0;k<x.length;k++)y+=x[k]*line[k];
        next[j]=y%16;
      }
      a.x=next;
      a.q=r.next;
      a.age=0;
      a.rounds++;
      if(r.emit){
        fired|=1<<i;
        a.pulses++;
      }
    }
    for(let i=0;i<wires.length;i++){
      const {from,to,every,phase,action}=wires[i];
      if(!(fired&(1<<from))||(parts[from].pulses+BigInt(phase))%BigInt(every))continue;
      const x=parts[to].x,{op,digit,value}=action;
      if(op==="set")x[digit]=value;
      else if(op==="add")x[digit]=(x[digit]+value)%16;
      else if(op==="xor")x[digit]^=value;
      else throw Error("unsupported action");
      counts[i]++;
    }
    if(watch&&fired&(1<<watch.node))return {state,hit:{...watch,t:state.t,lanes:[]}};
  }
  return {state,hit:null};
}

function reference({spec,start,span}){
  const laps=[structuredClone(start)];
  for(let i=0;i<20;i++)laps.push(literal(spec,laps[i],span).state);
  const a=laps[4],b=laps[20];
  const key=s=>[s.parts.map(({q,age,x})=>[q,age,x]),
    spec.wires.map(w=>s.parts[w.from].pulses%BigInt(w.every))];
  if(!equal(key(a),key(b)))throw Error("missing full network return");
  return t=>{
    if(t<0n)throw RangeError("negative duration");
    if(t<4n*BigInt(span))return literal(spec,start,Number(t));
    const quotient=t/BigInt(span)-4n,copies=quotient/16n;
    const state=structuredClone(laps[4+Number(quotient%16n)]);
    state.t+=copies*(b.t-a.t);
    for(const [i,p] of state.parts.entries()){
      p.rounds+=copies*(b.parts[i].rounds-a.parts[i].rounds);
      p.pulses+=copies*(b.parts[i].pulses-a.parts[i].pulses);
    }
    for(let i=0;i<state.counts.length;i++)state.counts[i]+=copies*(b.counts[i]-a.counts[i]);
    return literal(spec,state,Number(t%BigInt(span)));
  };
}

const cache=new WeakMap();

function oracle(g,t){
  if(t<0n)throw RangeError("negative duration");
  if(t<20n*BigInt(g.span))return literal(g.spec,g.start,Number(t));
  const input={spec:g.spec,start:g.start,span:g.span};
  let saved=cache.get(g.spec);
  if(!saved||!equal(saved.snapshot,input)){
    const snapshot=structuredClone(input);
    saved={snapshot,evaluate:reference(snapshot)};
    cache.set(g.spec,saved);
  }
  return saved.evaluate(t);
}

function trials({spec,start,span,giant}){
  const tests=[0,1,2,span-1,span,span+1,4*span+7].map(t=>({kind:"bounded",dt:BigInt(t)}));
  for(let node=0;node<4;node++){
    const watch={node,event:"pulse"};
    const first=literal(spec,start,span,watch).hit;
    if(first){
      for(const delta of [-1n,0n,1n])tests.push({kind:"bounded",dt:first.t-start.t+delta,watch});
    }else tests.push({kind:"bounded",dt:BigInt(span+3),watch});
  }
  const watch={node:3,event:"pulse"};
  tests.push({kind:"long",dt:10n**18n},{kind:"giant",dt:giant},{kind:"giant",dt:giant+1n,watch});
  return tests;
}

function controls(spec){
  const coupling=structuredClone(spec),width=structuredClone(spec),jump=structuredClone(spec);
  const [a,b]=spec.wires.filter(w=>w.to===0).map(w=>w.action.digit);
  coupling.nodes[0].rows.at(-1).matrix[a][b]=7;
  const n=width.nodes[0];
  const digit=spec.wires.find(w=>w.to===0&&n.rows[0].matrix[w.action.digit].slice(0,n.width).filter(Boolean).length===3).action.digit;
  for(const {matrix} of n.rows){
    for(const line of matrix)line.splice(n.width,0,0);
    matrix.push(seq(n.width+2,()=>0));
    matrix[n.width][digit]=matrix[digit][n.width]=1;
  }
  n.width++;
  jump.wires[0].action={op:"goto",value:1};
  return {coupling,width,jump};
}

function run(seed){
  const {compile}=require("../web/invariant.js");
  const graphs=20;
  const result={seed,graphs,accepted:0,verified:0,complete:0,
    bounded:{planned:graphs*34,nativeAgreed:0,passed:0},
    long:{planned:graphs*2,passed:0},giant:{planned:graphs*4,passed:0},
    lift:{planned:graphs*2,passed:0},
    controls:{planned:graphs*3,rejected:0},tamper:{planned:graphs*2,rejected:0},
    refusals:[],failures:[],cases:[]};
  for(let index=0;index<graphs;index++){
    const g=generate(seed,index),{spec}=g;
    const starts=[g.start,g.shifted],requests=starts.map(start=>trials({...g,start}));
    const variants=controls(spec),lift=BigInt(g.span*41+101),answers=[];
    const row={index,inputDigest:digest({spec,starts,requests,variants,lift}),bounded:0,long:0,giant:0};
    result.cases.push(row);
    const before=result.failures.length;
    const fail=(where,why)=>result.failures.push({index,where,why:String(why)});
    for(const [name,source] of Object.entries(variants)){
      try{
        const law=compile(source).trajectory();
        if(law.accepted===false)result.controls.rejected++;
        else fail(name,"missing refusal");
      }catch(e){fail(name,e);}
    }
    let plan,checked;
    try{
      plan=compile(structuredClone(spec));
      const law=plan.trajectory();
      if(law.accepted===true){
        result.accepted++;
        const proof=structuredClone(law.proof());
        const replay=plan.verifyTrajectory(structuredClone(proof));
        if(replay.accepted!==true)throw Error("unaccepted replay");
        checked=replay;
        result.verified++;
        const changed=structuredClone(spec),w=changed.wires[0];
        w.phase=(w.phase+1)%w.every;
        const edited=compile(changed);
        const altered=structuredClone(proof);
        altered.groups[0].blocks[0].T.at(-1)[0][0]^=1;
        for(const [name,p,claim] of [["map",plan,altered],["phase",edited,proof]]){
          try{p.verifyTrajectory(claim);fail(name,"tamper accepted");}
          catch(e){
            if(e instanceof RangeError&&e.message==="trajectory mismatch")result.tamper.rejected++;
            else fail(name,e);
          }
        }
      }else result.refusals.push({index,reason:String(law.reason)});
    }catch(e){fail("build",e);}
    for(const [origin,start] of starts.entries()){
      let far,validated=false;
      try{
        far=reference({...g,start});
        const sample=far(lift);
        answers.push(sample);
        if(plan){
          const {state,hit}=plan.native(structuredClone(start),lift);
          if(!equal({state,hit},sample))throw Error("native lift mismatch");
          validated=true;
          result.lift.passed++;
        }
      }catch(e){fail(`return/${origin}`,e);}
      for(const [id,{dt,kind,watch}] of requests[origin].entries()){
        const where=`${origin}/${id}`;
        try{
          const expected=kind==="bounded"?literal(spec,start,Number(dt),watch):far?.(dt);
          answers.push(expected);
          if(!expected)continue;
          if(kind==="bounded"){
            if(!plan)continue;
            const actual=plan.native(structuredClone(start),dt,structuredClone(watch));
            if(!equal({state:actual.state,hit:actual.hit},expected)){fail(where,"native mismatch");continue;}
            result.bounded.nativeAgreed++;
          }
          if(!checked||(kind!=="bounded"&&!validated))continue;
          const input=structuredClone(start),target=structuredClone(watch);
          const out=checked.advance(input,dt,target);
          if(out.work?.route!=="trajectory")fail(where,"route "+out.work?.route);
          else if(!equal(input,start)||!equal(target,watch))fail(where,"input mutated");
          else if(!equal({state:out.state,hit:out.hit},expected))fail(where,"endpoint mismatch");
          else{row[kind]++;result[kind].passed++;}
        }catch(e){fail(where,e);}
      }
    }
    row.answerDigest=digest(answers);
    if(checked&&before===result.failures.length&&row.bounded===34&&row.long===2&&row.giant===4)result.complete++;
  }
  result.inputDigest=digest(result.cases.map(r=>r.inputDigest));
  result.answerDigest=digest(result.cases.map(r=>r.answerDigest));
  return result;
}

module.exports={generate,oracle};

if(require.main===module){
  const seed=process.argv[2];
  if(process.argv.length!==3||!/^[0-9a-f]{32}$/.test(seed))throw Error("expected one 32-digit lowercase hexadecimal seed");
  const result=run(seed);
  console.log(JSON.stringify(result));
  if(result.complete!==result.graphs)process.exitCode=1;
}
