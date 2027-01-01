"use strict";
const H=require("../web/helix.js");
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const encode=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
const hash=x=>createHash("sha256").update(encode(x)).digest("hex");
const seq=(n,f=i=>i)=>Array.from({length:n},(_,i)=>f(i));
const pulse=node=>({node,event:"pulse"});
const jump=value=>({op:"goto",value});
const cmd=(op,value,digit=0)=>({op,value,digit});
const prime=n=>{for(let k=2;k*k<=n;k++)if(n%k===0)return false;return n>=2};
const masks=seq(16).filter(v=>seq(16).some(x=>((x^v)-v-x*((1^v)-v))%16!==0));

function make(seed,index){
  let k=0;
  const pick=n=>{
    let x;
    do{x=createHash("sha256").update(encode(["mesh-1",seed,index,k++])).digest().readUInt32LE()}
    while(x>=4294967296-4294967296%n);
    return x%n;
  };
  function shuffle(a){
    for(let n=a.length;n>1;){
      const j=pick(n--);
      [a[j],a[n]]=[a[n],a[j]];
    }
    return a;
  }
  const kind=["ring","diamond","islands","dense","mesh","mesh"][index>>4];
  const blocks=[],forced=[],nodes=[],wires=[],nonlinear=index%2===1;
  function machine(width,delays){
    const idx=nodes.length;
    const rows=delays.map((delay,r)=>{
      const matrix=seq(width,i=>seq(width+1,j=>{
        if(j===width)return 1+pick(15);
        if(width===1)return r===0&&idx===0?2*pick(8):1+2*pick(8);
        if(kind==="dense"&&nonlinear)return j===(i+1)%width?2+2*pick(7):2*pick(8)+Number(i===j);
        return i===width-1&&r===1?0:pick(16);
      }));
      return {delay,emit:r!==0,next:0,matrix};
    });
    nodes.push({kind:"machine",width,rows});
    return idx;
  }
  function link(from,to,action,every=1,phase=pick(every)){
    const wire={from,to,action,every,phase,event:"pulse"};
    wires.push(wire);
    return wire;
  }
  function loop(period){
    const merge=kind==="diamond",n=merge?4:period?3:3+pick(5),d=2+pick(4),phase=pick(d);
    const a=1+pick(5),b=1+pick(5);
    const active=period?[a,b,period-a-b]:seq(n,()=>1+pick(7));
    const alt=active.map(t=>period?t:t+1+pick(3));
    if(merge){active[2]=active[1];alt[2]=alt[1]}
    const ids=seq(n,i=>machine(kind==="dense"?2+pick(5):1,[1+pick(7),active[i],alt[i]]));
    const [root,left,right]=ids,last=ids.at(-1);
    for(const i of merge?[left,right]:[left]){
      const primary=link(root,i,jump(1));
      forced.push([primary,link(root,i,jump(2),d,phase)]);
    }
    if(merge){
      link(left,last,jump(1));
      link(right,last,jump(2));
      link(left,last,cmd("set",pick(16)));
      link(right,last,cmd("add",1+pick(15)));
    }else{
      for(let j=1;j<n-1;j++){
        link(ids[j],ids[j+1],jump(1));
        link(ids[j],ids[j+1],cmd("add",1+pick(15),pick(nodes[ids[j+1]].width)),d);
      }
    }
    link(last,root,jump(1));
    link(last,root,cmd("add",1+pick(15),pick(nodes[root].width)),d);
    link(root,left,nonlinear?cmd("xor",masks[pick(masks.length)]):cmd("add",1+pick(15)),d,phase);
    blocks.push({ids,d,period});
  }
  if(kind==="mesh"){
    const n=4+pick(5);
    for(let i=0;i<n;i++){
      const id=machine(1+pick(4),seq(4,()=>1+pick(9)));
      for(const r of nodes[id].rows)r.next=1+pick(3);
    }
    for(let i=0;i<n;i++){
      const to=(i+1)%n;
      link(i,to,jump(pick(4)),1+pick(4));
      link(i,pick(n),jump(1+pick(3)),1+pick(5));
      link(i,to,cmd(nonlinear?"xor":"add",nonlinear?masks[pick(masks.length)]:1+pick(15),pick(nodes[to].width)),1+pick(3));
    }
    blocks.push({ids:seq(n)});
  }else if(kind==="islands"){
    for(const t of shuffle(seq(62,i=>47+i).filter(prime)).slice(0,3))loop(t);
  }else loop(null);
  const perm=shuffle(seq(nodes.length)),spec={nodes:[],wires:[]};
  nodes.forEach((node,i)=>spec.nodes[perm[i]]=node);
  shuffle(wires);
  for(const [a,b] of forced){
    const i=wires.indexOf(a),j=wires.indexOf(b);
    if(i>j)[wires[i],wires[j]]=[b,a];
  }
  for(const w of wires)spec.wires.push({...w,from:perm[w.from],to:perm[w.to]});
  for(const block of blocks)block.ids=block.ids.map(i=>perm[i]);
  const origin=1n<<BigInt(65+pick(3900));
  const start={t:origin+BigInt(pick(37)),calls:origin,clocks:origin*11n,counts:wires.map(()=>origin+BigInt(pick(17))),
    parts:spec.nodes.map(node=>({q:0,age:pick(node.rows[0].delay),x:seq(node.width,()=>pick(16)),
      rounds:origin*2n,pulses:origin+BigInt(pick(23))}))};
  for(const block of blocks){
    const x=start.parts[block.ids[0]];
    x.q=1;x.age=0;
  }
  const wide=(1n<<BigInt(123+pick(3869)))+BigInt(47+pick(379));
  return {kind,spec,start,blocks,nonlinear,wide,t:BigInt(512+pick(421))};
}

function apply(x,{op,digit,value}){
  if(op==="goto"){x.q=value;x.age=0}
  else if(op==="add")x.x[digit]=(x.x[digit]+value)%16;
  else if(op==="set")x.x[digit]=value;
  else if(op==="xor")x.x[digit]^=value;
  else assert.fail("unknown command");
}

function simulator(spec,ids=seq(spec.nodes.length)){
  const active=new Set(ids),edges=[];
  spec.wires.forEach((w,j)=>{
    assert.equal(active.has(w.from),active.has(w.to));
    if(active.has(w.from))edges.push(j);
  });
  function tick(s){
    const marks=[];
    s.t++;
    for(const i of ids){
      const v=s.parts[i],r=spec.nodes[i].rows[v.q];
      if(++v.age<r.delay)continue;
      v.q=r.next;v.age=0;v.rounds++;
      const before=[...v.x,1];
      v.x=r.matrix.map(row=>row.reduce((a,b,j)=>a+b*before[j],0)%16);
      if(r.emit){
        v.pulses++;
        marks.push(i);
      }
    }
    for(const j of edges){
      const {from,to,action,every,phase}=spec.wires[j];
      if(!marks.includes(from))continue;
      if((s.parts[from].pulses+BigInt(phase))%BigInt(every)!==0n)continue;
      apply(s.parts[to],action);
      s.counts[j]++;
    }
    return marks;
  }
  function run(start,dt,watch){
    assert(dt>=0n&&dt<=100000n);
    const state=structuredClone(start);
    for(let i=0;i<Number(dt);i++){
      const marks=tick(state);
      if(watch&&marks.includes(watch.node))return {state,hit:{...watch,lanes:[],t:state.t}};
    }
    return {state,hit:null};
  }
  return {tick,run,edges};
}

function project(c,start,dt){
  const state=structuredClone(start),returns=[];
  state.t+=dt;
  for(const {ids,d,period} of c.blocks){
    const last=ids.at(-1),sim=simulator(c.spec,ids);
    const s=structuredClone(start),seen=new Map(),phase=BigInt(d);
    let first=null;
    for(let i=0;i<34;i++){
      const pulses=s.parts[last].pulses;
      while(s.parts[last].pulses-pulses<phase){
        assert(s.t-start.t<100000n);
        sim.tick(s);
      }
      if(period)assert.equal(s.t-start.t,BigInt((i+1)*period*d));
      const key=encode(ids.map(j=>{
        const v=s.parts[j];
        return [v.q,v.age,v.x,v.pulses%phase];
      }));
      first=seen.get(key);
      if(first)break;
      seen.set(key,structuredClone(s));
    }
    assert(first);
    const span=s.t-first.t,lead=first.t-start.t,left=dt-lead,n=left/span;
    assert(n>1n);
    const out=sim.run(first,left%span).state;
    for(const j of ids){
      for(const field of ["pulses","rounds"])out.parts[j][field]+=n*(s.parts[j][field]-first.parts[j][field]);
      state.parts[j]=out.parts[j];
    }
    for(const j of sim.edges)state.counts[j]=out.counts[j]+n*(s.counts[j]-first.counts[j]);
    returns.push({lead,span});
  }
  return {state,hit:null,returns};
}

function accounting(spec,start,dt,watch,{state,hit}){
  assert.equal(state.t,hit?hit.t:start.t+dt);
  assert.equal(state.calls,start.calls);
  assert.equal(state.clocks,start.clocks);
  if(hit)assert(hit.t>start.t&&hit.t<=start.t+dt);
  if(watch)assert.equal(state.parts[watch.node].pulses-start.parts[watch.node].pulses,hit?1n:0n);
  spec.wires.forEach(({from,every,phase},i)=>{
    const sent=s=>(s.parts[from].pulses+BigInt(phase))/BigInt(every);
    assert.equal(state.counts[i]-start.counts[i],sent(state)-sent(start));
  });
}

function exercise(c,row){
  const {spec,start,t,blocks,kind}=c,p=H.compile(structuredClone(spec)),sim=simulator(spec);
  const [root,left,right]=blocks[0].ids,last=blocks[0].ids.at(-1);
  const watch=pulse(kind==="diamond"?left:last);
  const runner=p.feedback(structuredClone(start)),info=runner.info();
  row.accepted=info.accepted;
  const routes={built:runner,auto:p};
  if(info.accepted){
    const proof=runner.proof();
    row.fibers=info.fibers;
    assert.equal(info.islands,blocks.length);
    if(kind!=="mesh")assert.equal(info.fibers,c.nonlinear?blocks.length:0);
    routes.checked=p.verifyFeedback(structuredClone(start),structuredClone(proof));
    const bad=structuredClone(proof);
    bad.groups[0].clock.trace[0].rows.pop();
    assert.throws(()=>p.verifyFeedback(start,bad));
    row.refusals++;
  }else{
    row.reason=info.reason;
    assert(kind==="mesh"&&info.reason);
    assert.equal(runner.proof(),null);
  }
  const digest=createHash("sha256");
  function check(label,s,dt,w,target=sim.run(s,dt,w),bounded=true){
    row.step=label;
    const {state,hit}=target;
    accounting(spec,s,dt,w,target);
    digest.update(encode([label,s,dt,w,state,hit]));
    const paths=Object.entries(routes).map(([key,obj])=>[key,obj.advance]);
    if(bounded)paths.push(["direct",p.direct],["orbit",p.orbit],["native",p.native]);
    for(const [name,solve] of paths){
      row.step=label+"/"+name;
      const input=structuredClone(s);
      const out=solve(input,dt,w&&{...w});
      if(!bounded&&name!=="auto")assert.equal(out.work.route,"feedback");
      assert.deepEqual(input,s);
      assert.deepEqual({state:out.state,hit:out.hit},{state,hit});
      row.comparisons++;
    }
    if(w)row[hit?"hits":"misses"]++;
    row.queries++;
    return state;
  }
  check("zero",start,0n,watch);
  const a=check("whole",start,t);
  const b=check("split",start,t/3n);
  assert.deepEqual(check("resume",b,t-t/3n),a);
  const seen=sim.run(start,t,watch);
  check("watched",start,t,watch,seen);
  if(kind!=="mesh")assert(seen.hit);
  if(seen.hit){
    const u=seen.hit.t-start.t;
    const predecessor=check("before",start,u-1n,watch);
    const endpoint=check("at",start,u,watch);
    assert.deepEqual(check("tie-resume",predecessor,1n,watch),endpoint);
    check("after",start,u+1n);
    if(kind==="diamond"){
      assert.equal(endpoint.parts[right].pulses-start.parts[right].pulses,1n);
      assert.deepEqual(check("other-watch",start,t,pulse(right)),endpoint);
      const child=endpoint.parts[last];
      const sent=spec.wires.filter(x=>x.to===last).map(x=>x.action);
      const [x,y]=sent.filter(x=>x.op!=="goto");
      const value=(a,b)=>a.op==="add"?b.value:(a.value+b.value)%16;
      assert.equal(child.q,sent.findLast(x=>x.op==="goto").value);
      assert.equal(child.age,0);
      assert.equal(child.x[0],value(x,y));
      assert.notEqual(child.x[0],value(y,x));
      row.ordered=true;
    }
  }
  const alt=structuredClone(start),command=cmd("xor",9);
  apply(alt.parts[left],command);
  assert.deepEqual(p.edit(start,left,command),alt);
  check("low-edit",alt,t+1n);
  const high=structuredClone(start);
  for(const part of high.parts)part.x=part.x.map(x=>x^12);
  check("high-edit",high,t+2n);
  const shifted=structuredClone(start);
  shifted.t+=1n<<121n;
  for(const part of shifted.parts){
    part.rounds+=1n<<61n;
    part.pulses+=1n<<61n;
  }
  shifted.parts[root].pulses++;
  shifted.parts[root].rounds++;
  check("selector",shifted,t);
  const edited=structuredClone(start);
  apply(edited.parts[root],jump(0));
  assert.deepEqual(p.edit(start,root,jump(0)),edited);
  check("control",edited,t,pulse(root));
  if(kind!=="mesh"){
    const restricted=p.feedback(start,{steps:1});
    assert.equal(restricted.info().accepted,false);
    assert.equal(restricted.proof(),null);
    const result=restricted.advance(start,t,watch);
    assert.deepEqual({state:result.state,hit:result.hit},seen);
    row.refusals++;
    row.comparisons++;
  }
  const invalid=structuredClone(start);
  invalid.parts[left].age=spec.nodes[left].rows[invalid.parts[left].q].delay;
  assert.throws(()=>runner.advance(invalid,31n));
  assert.throws(()=>p.advance(invalid,31n));
  row.refusals+=2;
  if(["ring","diamond","islands"].includes(kind)||kind==="dense"&&c.nonlinear){
    row.step="return";
    const control=project(c,start,50000n);
    assert.deepEqual(sim.run(start,50000n).state,control.state);
    row.reference++;
    check("return",start,50000n,null,control,false);
    const wide=project(c,start,c.wide);
    row.returns=wide.returns;
    assert.deepEqual(control.returns,wide.returns);
    check("wide",start,c.wide,null,wide,false);
    check("edited-wide",high,c.wide+3n,null,project(c,high,c.wide+3n),false);
    const arrival=check("wide-watch",start,c.wide,watch,seen,false);
    assert.deepEqual(arrival,seen.state);
    row.wide=2;
  }
  row.answers=digest.digest("hex");
  delete row.step;
}

function campaign(seed){
  const rows=[];
  for(let index=0;index<96;index++){
    const c=make(seed,index);
    const row={index,kind:c.kind,nonlinear:c.nonlinear,input:hash(c),queries:0,comparisons:0,hits:0,misses:0,
      refusals:0,wide:0,reference:0,step:"build"};
    rows.push(row);
    try{exercise(c,row)}catch(e){row.failure=String(e.stack).slice(0,800)}
  }
  const count=key=>rows.reduce((n,r)=>n+r[key],0);
  const failed=rows.filter(r=>r.failure).length;
  const accepted=rows.filter(r=>r.accepted).length,declined=rows.filter(r=>r.accepted===false).length;
  const stats={seed,graphs:rows.length,accepted,declined,failed,
    nonlinear:rows.filter(r=>r.nonlinear&&r.accepted).length,ordered:rows.filter(r=>r.ordered).length,
    queries:count("queries"),comparisons:count("comparisons"),hits:count("hits"),misses:count("misses"),
    refusals:count("refusals"),wide:count("wide"),reference:count("reference")};
  if(failed)process.exitCode=1;
  console.log(encode({...stats,rows}));
}
if(process.argv.length!==3||!process.argv[2])throw Error("Usage: node lab/campaign.js SEED");
campaign(process.argv[2]);
