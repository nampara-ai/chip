"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const H=require("../../helix/web/helix.js");
const L=require("../web/lattice.js");
const json=o=>JSON.stringify(o,(_,x)=>typeof x==="bigint"?String(x)+"n":x);
const hash=o=>createHash("sha256").update(json(o)).digest("hex");
const seq=(n,f=i=>i)=>Array.from({length:n},(_,i)=>f(i));
const pulse=node=>({node,event:"pulse"});
const maskOptions=seq(16).filter(b=>seq(16).some(x=>((b^x)-b-((b^1)-b)*x)%16));
function prime(n){
  for(let i=2;i*i<=n;i++)if(n%i===0)return false;
  return true;
}
function primitive(n){
  const period=(1<<n)-1;
  return seq(period,i=>i+1).filter(taps=>{
    let y=1;
    for(let i=1;i<=period;i++){
      let z=y&taps,bit=0;
      while(z){bit^=z&1;z>>=1}
      y=(y>>>1)+(bit<<(n-1));
      if(y===1)return i===period;
    }
    return false;
  });
}
function generate(seed,index){
  let k=0;
  const pick=n=>parseInt(hash(["lattice-v1",seed,index,k++]).slice(0,8),16)%n;
  const one=a=>a[pick(a.length)];
  const shuffle=a=>{
    for(let n=a.length;n>1;){
      const j=pick(n--);
      [a[j],a[n]]=[a[n],a[j]];
    }
    return a;
  };
  const kind=["sparse","joint","split","driver","gap","limit"][index>>3];
  const nodes=[],wires=[],parts=[],blocks=[];
  const origin=(1n<<BigInt(66+pick(540)))+BigInt(pick(101));
  function machine(groups,rows,q,age){
    const width=rows[0].matrix.length;
    nodes.push({kind:"machine",width,rows});
    parts.push({q,age,x:seq(width,()=>pick(16)),rounds:origin*3n,pulses:origin+BigInt(pick(97))});
    blocks.push(groups);
    return nodes.length-1;
  }
  function link(from,to,action,every=1,phase=pick(every)){
    wires.push({from,to,action,every,phase,event:"pulse"});
  }
  function pack(driver){
    const ids=shuffle(seq(16)),root=driver?ids.pop():undefined;
    const groups=(driver?[3,5,7]:[4,5,7]).map(n=>ids.splice(0,n));
    const taps=groups.map(g=>one(primitive(g.length)));
    function matrix(move){
      const out=seq(16,()=>Array(17).fill(0));
      for(const [b,g] of groups.entries()){
        for(const [j,r] of g.entries()){
          for(const [z,c] of g.entries()){
            const a=move?(j===g.length-1?taps[b]>>z&1:Number(z===j+1)):Number(z===j);
            out[r][c]=a+2*pick(8);
          }
          out[r][16]=2*pick(8);
          if(driver)out[r][root]=2+2*pick(7);
        }
      }
      if(driver){out[root][root]=1+2*pick(8);out[root][16]=2+2*pick(7)}
      return out;
    }
    return {groups,root,matrix,blocks:groups.map(g=>driver?[root,...g]:g)};
  }
  const scalar=(delay,emit,next=0)=>({delay,emit,next,matrix:[[pick(16),pick(16)]]});
  let sources=[],ordered=null,mod=0;
  if(kind==="split"||kind==="driver"){
    const p=pack(kind==="driver"),h=(kind==="driver"?8:4)+pick(3);
    const rows=seq(h,i=>({delay:1+pick(6),emit:i===h-1,next:(i+1)%h,matrix:p.matrix(i===h-1)}));
    const id=machine(p.blocks,rows,0,pick(rows[0].delay));
    sources=[id];
    for(const g of p.groups){
      if(!g.some(i=>parts[id].x[i]&1))parts[id].x[one(g)]++;
      const digit=one(g),value=one(maskOptions);
      rows.at(-1).matrix[digit][16]|=value&1;
      link(id,id,{op:"xor",value,digit});
    }
    shuffle(wires);
  }else if(kind==="gap"||kind==="limit"){
    const id=machine([[0]],[scalar(1,true)],0,0);
    const d=kind==="gap"?525+pick(127):200000+pick(1024);
    for(const every of [d,d+1])link(id,id,{op:"xor",value:one(maskOptions),digit:0},every);
    sources=[id];
  }else{
    const a=3+pick(6),b=a+1+pick(5),age=1+pick(a-1);
    mod=2+pick(5);
    sources=seq(2,()=>machine([[0]],[scalar(a,true),scalar(b,true)],0,age));
    const phase=pick(mod);
    if((parts[1].pulses+BigInt(phase))%BigInt(mod)===0n)parts[0].q=parts[1].q=1;
    for(const id of sources)link(0,id,{op:"goto",value:0});
    for(const id of sources)link(1,id,{op:"goto",value:1},mod,phase);
    const used=new Set();
    const count=4+pick(4);
    for(let j=0;j<count;j++){
      let d=31+pick(110);
      if(index%2)d=100000000+pick(j===2?50000000:800000000);
      while(!prime(d)||used.has(d))d++;
      used.add(d);
      if(j===2)d*=mod;
      const big=kind==="joint"&&j===1,wide=big?pack(false):null;
      const row=big?{delay:d,emit:true,next:0,matrix:wide.matrix(true)}:scalar(d,j!==0);
      const id=machine(wide?.blocks??[[0]],[row],0,pick(d));
      if(!j){
        ordered=id;
        for(const [src,op] of shuffle([[0,"set"],[1,"add"]])){
          const h=Number((parts[src].pulses+1n)%BigInt(d));
          link(src,id,{op,digit:0,value:1+pick(15)},d,(d-h)%d);
        }
      }else for(const g of wide?.groups??[[0]]){
        link(pick(2),id,{op:"xor",digit:one(g),value:one(maskOptions)},d);
        link(pick(2),id,{op:"add",digit:one(g),value:1+pick(15)},d);
      }
    }
  }
  const pos=shuffle(seq(nodes.length)),remap=a=>pos.map((_,i)=>a[pos.indexOf(i)]);
  const spec={nodes:remap(nodes),wires:wires.map(w=>({...w,from:pos[w.from],to:pos[w.to]}))};
  const start={t:origin,parts:remap(parts),calls:origin+5n,clocks:origin*7n,counts:wires.map(()=>origin+BigInt(pick(33)))};
  return {kind,spec,start,blocks:remap(blocks),sources:sources.map(i=>pos[i]),ordered:pos[ordered],mod,
    wide:(1n<<BigInt(index%4===0?4095:97+pick(3998)))+BigInt(pick(99999)),test:317+pick(307)};
}
function command(part,{op,digit,value}){
  if(op==="goto"){part.q=value;part.age=0}
  else if(op==="xor")part.x[digit]^=value;
  else if(op==="set")part.x[digit]=value;
  else if(op==="add")part.x[digit]=(part.x[digit]+value)%16;
  else assert.fail();
}
function literal({spec},s,dt,watch){
  const state=structuredClone(s);
  assert(dt<=10000n);
  while(state.t<s.t+dt){
    state.t++;
    const emitted=new Set();
    spec.nodes.forEach((n,i)=>{
      const p=state.parts[i],r=n.rows[p.q];
      if(++p.age!==r.delay)return;
      const x=p.x.concat(1);
      p.x=r.matrix.map(row=>row.reduce((sum,a,j)=>sum+a*x[j],0)%16);
      p.q=r.next;p.age=0;p.rounds++;
      if(r.emit){p.pulses++;emitted.add(i)}
    });
    spec.wires.forEach((w,j)=>{
      if(!emitted.has(w.from)||(state.parts[w.from].pulses+BigInt(w.phase))%BigInt(w.every))return;
      command(state.parts[w.to],w.action);
      state.counts[j]++;
    });
    if(watch&&emitted.has(watch.node))return {state,hit:{...watch,t:state.t,lanes:[]}};
  }
  return {state,hit:null};
}
function calendars({spec,start,sources,mod}){
  const [a,b]=sources;
  const events=[],initial=start.parts[a];
  let period=-initial.age;
  if(mod){
    const gate=spec.wires.find(w=>w.to===a&&w.from===b&&w.action.op==="goto");
    for(let k=0;k<mod;k++){
      const q=Number((start.parts[b].pulses+BigInt(k+gate.phase))%BigInt(mod)===0n);
      period+=spec.nodes[a].rows[q].delay;
      events.push({t:period,q});
    }
  }else{
    for(const [q,r] of spec.nodes[a].rows.entries()){
      period+=r.delay;
      events.push({t:period,q});
    }
  }
  period+=initial.age;
  const m=mod||1;
  function arrival(j){
    return Math.floor((j-1)/m)*period+events[mod?(j-1)%m:events.length-1].t;
  }
  return spec.nodes.map((n,i)=>{
    const lead=sources.includes(i),d=lead?1:n.rows[0].delay;
    const span=d*period;
    const ops=lead?events.map(e=>({...e})):seq(period,j=>({t:(j+1)*d-start.parts[i].age,q:0}));
    for(const [j,w] of spec.wires.entries()){
      if(w.to!==i)continue;
      assert(sources.includes(w.from));
      const first=w.every-Number((start.parts[w.from].pulses+BigInt(w.phase))%BigInt(w.every));
      for(let k=first;k<=m*d;k+=w.every)ops.push({t:arrival(k),wire:j});
    }
    ops.sort((a,b)=>a.t-b.t||(a.wire??-1)-(b.wire??-1));
    assert(ops.at(-1).t<=span);
    return {ops,span};
  });
}

function blockAnswer(c,input,i,g,ops,laps,left){
  const n=c.spec.nodes[i],positions=new Set(g),w=positions.size;
  const commands=[];
  for(const e of ops){
    if(e.wire===undefined){
      const matrix=n.rows[e.q].matrix;
      const factors=g.map(a=>{
        const row=matrix[a];
        for(let j=0;j<n.width;j++)assert(positions.has(j)||row[j]===0);
        return g.map(b=>row[b]).concat(row[n.width]);
      });
      commands.push({t:e.t,factors});
    }else{
      const {op,digit,value}=c.spec.wires[e.wire].action;
      if(positions.has(digit))commands.push({t:e.t,op,value,j:g.indexOf(digit)});
    }
  }
  function compute(x,bound){
    let y=x.slice();
    for(const a of commands){
      if(a.t>bound)break;
      if(a.factors){
        y=a.factors.map(row=>{
          let z=row[w];
          for(let k=0;k<w;k++)z+=row[k]*y[k];
          return z&15;
        });
      }else if(a.op==="add")y[a.j]=(y[a.j]+a.value)&15;
      else if(a.op==="set")y[a.j]=a.value;
      else if(a.op==="xor")y[a.j]^=a.value;
      else assert.fail();
    }
    return y;
  }
  let x=g.map(j=>input[j]);
  const seen=new Map(),table=[];
  for(let step=0;BigInt(step)<laps;step++){
    const code=x.join(".");
    if(seen.has(code)){
      const a=seen.get(code);
      x=table[a+Number((laps-BigInt(a))%BigInt(step-a))];
      break;
    }
    assert(step<4096);
    seen.set(code,step);
    table.push(x);
    x=compute(x,Infinity);
  }
  return compute(x,left);
}

function project(c,cal,s,t){
  const state=structuredClone(s);
  state.t+=t;
  cal.forEach(({ops,span},i)=>{
    const laps=t/BigInt(span),left=Number(t%BigInt(span));
    const part=state.parts[i],x=part.x,rows=c.spec.nodes[i].rows;
    let since=-part.age;
    for(const e of ops){
      const included=e.t<=left;
      const repeats=laps+BigInt(included);
      if(e.wire!==undefined){
        state.counts[e.wire]+=repeats;
        const action=c.spec.wires[e.wire].action;
        if(included&&action.op==="goto"){part.q=action.value;since=e.t}
      }else{
        part.rounds+=repeats;
        if(rows[e.q].emit)part.pulses+=repeats;
        if(included){part.q=rows[e.q].next;since=e.t}
      }
    }
    part.age=left-since;
    const out=Array(x.length).fill(null);
    for(const block of c.blocks[i]){
      const y=blockAnswer(c,x,i,block,ops,laps,left);
      block.forEach((j,k)=>{
        if(out[j]!==null)assert.equal(out[j],y[k]);
        out[j]=y[k];
      });
    }
    assert(out.every(Number.isInteger));
    part.x=out;
  });
  return {state,hit:null};
}

function densePeriod(c){
  const {spec,start,wide,test}=c;
  const wires=spec.wires,span=wires[0].every*wires[1].every;
  const prefix=new Map(),keep=new Set([0,1,test,4019,span-1,span,Number(wide%BigInt(span)),Number((wide+5n)%BigInt(span))]);
  const [a,b]=spec.nodes[0].rows[0].matrix[0],x=seq(16);
  const clocks=wires.map(w=>Number((start.parts[0].pulses+BigInt(w.phase))%BigInt(w.every)));
  const counts=[0,0];
  let tie=0;
  for(let t=1;t<=span;t++)if((t+clocks[0])%wires[0].every===0&&(t+clocks[1])%wires[1].every===0){
    assert(!tie);tie=t;
  }
  assert(tie);
  for(const t of [tie-1,tie,tie+1])keep.add(t%span);
  for(let t=0;t<=span;t++){
    if(t){
      for(let i=0;i<x.length;i++)x[i]=(a*x[i]+b)&15;
      for(let k=0;k<wires.length;k++){
        if(++clocks[k]===wires[k].every){
          clocks[k]=0;counts[k]++;
          const cmd=wires[k].action;
          assert.equal(cmd.op,"xor");
          for(let i=0;i<x.length;i++)x[i]^=cmd.value;
        }
      }
    }
    if(keep.has(t))prefix.set(t,{digits:x.slice(),hits:counts.slice()});
  }
  const full=prefix.get(span);
  function query(s,t){
    const state=structuredClone(s),p=state.parts[0],laps=t/BigInt(span),rem=prefix.get(Number(t%BigInt(span)));
    state.t+=t;p.pulses+=t;p.rounds+=t;
    let v=p.x[0],j=0;
    const trail=[];
    while(BigInt(j)<laps){
      const base=trail.indexOf(v);
      if(base>=0){
        v=trail[base+Number((laps-BigInt(base))%BigInt(j-base))];
        break;
      }
      trail.push(v);
      v=full.digits[v];
      j++;
    }
    p.x[0]=rem.digits[v];
    state.counts=state.counts.map((m,k)=>m+BigInt(full.hits[k])*laps+BigInt(rem.hits[k]));
    return {state,hit:null};
  }
  return {span:BigInt(span),tie:BigInt(tie),query};
}

function exercise(c,row){
  const {kind,spec,start,sources,test,wide,ordered}=c;
  const old=H.compile(structuredClone(spec)).feedback(structuredClone(start)).info();
  row.parent=old.accepted?"accepted":old.reason;
  const p=L.compile(structuredClone(spec)),law=p.feedback(structuredClone(start)),info=law.info();
  row.accepted=info.accepted;
  const methods={automatic:p,compiled:law},digest=createHash("sha256");
  assert(!old.accepted);
  if(kind==="limit"){
    row.reason=info.reason;
    assert.equal(info.accepted,false);
    assert.equal(info.reason,"tape limit");
    assert.equal(law.proof(),null);
  }else{
    assert(info.accepted,info.reason);
    row.splits=info.local.filter(x=>x.type==="Split").length;
    if(kind!=="sparse"&&kind!=="gap")assert.equal(info.local[spec.nodes.findIndex(n=>n.width===16)].type,"Split");
    if(ordered!==undefined)assert.equal(info.islands,spec.nodes.length-1);
    row.steps=info.steps;
    row.tape=info.tape;
    row.lifts=info.lifts;
    const copy=law.proof();
    methods.imported=p.verifyFeedback(start,structuredClone(copy));
    assert(methods.imported.info().accepted);
    const changed=structuredClone(copy);
    changed.receivers[0].period++;
    assert.throws(()=>p.verifyFeedback(start,changed));
    row.rejections++;
    if(kind==="gap"){
      assert(info.local[0].compressed);
      assert(info.local[0].period>262144n&&info.tape<262144);
      const broken=structuredClone(copy);
      broken.receivers[0].events.find(e=>e[1]<0)[2][0][0]^=1;
      assert.throws(()=>p.verifyFeedback(start,broken));
      row.rejections++;
    }
    const which=copy.receivers.find(r=>r.effect.type==="Split"&&r.effect.terms.length);
    if(kind==="split"||kind==="driver")assert(which);
    if(which){
      const term=which.effect.terms[0];
      assert(term);
      term.span++;
      assert.throws(()=>p.verifyFeedback(start,copy));
      row.rejections++;
    }
    const refused=p.feedback(start,{tape:1});
    assert.equal(refused.info().accepted,false);
    assert.equal(refused.proof(),null);
    const out=refused.advance(start,47n);
    assert.deepEqual({state:out.state,hit:out.hit},literal(c,start,47n));
    row.comparisons++;
    row.rejections++;
  }
  function check(label,s,t,w,expected=literal(c,s,t,w),long=false){
    row.step=label;
    digest.update(json([label,s,t,w,expected]));
    for(const [key,obj] of Object.entries(methods)){
      const input=structuredClone(s);
      row.step=label+"/"+key;
      const out=obj.advance(input,t,w);
      if(long&&key!=="automatic")assert.equal(out.work.route,"feedback");
      assert.deepEqual(input,s);
      assert.deepEqual({state:out.state,hit:out.hit},expected);
      row.comparisons++;
    }
    if(t>=wide)row.wide++;
    row.observations++;
    return expected.state;
  }
  const dt=BigInt(test),watch=pulse(sources[0]);
  const hit=literal(c,start,dt,watch),when=hit.hit.t-start.t;
  check("empty",start,0n);
  const before=check("before",start,when-1n,watch);
  const on=check("on",start,when,watch);
  assert.deepEqual(check("resume",before,1n,watch),on);
  check("after",start,when+1n);
  if(ordered!==undefined){
    assert.deepEqual(check("peer",start,dt,pulse(sources[1])),on);
    const [u,v]=spec.wires.filter(w=>w.to===ordered).map(w=>w.action);
    const pair=(x,y)=>y.op==="set"?y.value:(x.value+y.value)%16;
    assert.notEqual(pair(u,v),pair(v,u));
    assert.equal(on.parts[ordered].x[0],pair(u,v));
  }
  const expected=check("bounded",start,dt);
  const shifted=structuredClone(start);
  shifted.parts[sources[0]].pulses+=1n;
  shifted.parts[sources[0]].age=0;
  check("shift",shifted,dt);
  const high=structuredClone(start);
  high.t+=1n<<602n;
  high.parts.forEach(v=>{v.x=v.x.map(d=>d^12);v.rounds+=123n});
  check("high",high,dt);
  const target=Math.max(0,spec.nodes.findIndex(n=>n.width===16));
  const edit={op:"xor",digit:0,value:3},low=structuredClone(on);
  command(low.parts[target],edit);
  assert.deepEqual(p.edit(on,target,edit),low);
  check("low",low,dt);
  if(kind!=="limit"){
    const cal=kind==="gap"?null:calendars(c);
    const {span,query,tie}=cal?{span:BigInt(Math.max(...cal.map(x=>x.span))),query:(s,t)=>project(c,cal,s,t)}:densePeriod(c);
    if(ordered!==undefined){
      const gcd=(a,b)=>b?gcd(b,a%b):a;
      const P=cal[sources[0]].span;
      const compare=spec.nodes.map((n,i)=>{
        if(sources.includes(i))return BigInt(P);
        const d=n.rows[0].delay,s=P*(d/gcd(d,c.mod));
        return BigInt(s/gcd(d,s)*d);
      });
      assert.deepEqual(info.local.map(v=>v.period),compare);
    }
    assert.deepEqual(query(start,dt).state,expected);
    assert.deepEqual(query(start,4019n),literal(c,start,4019n));
    row.reference+=2;
    const endpoint=query(start,wide);
    check("wide",start,wide,undefined,endpoint,true);
    check("translated",high,wide+5n,undefined,query(high,wide+5n),true);
    check("watched",start,wide,watch,hit,true);
    if(ordered!==undefined)check("silent",start,wide,pulse(ordered),endpoint,true);
    if(tie)for(const q of [tie-1n,tie,tie+1n]){
      const t=3n*span+q;
      check("collision",start,t,undefined,query(start,t),true);
    }
    for(const q of [span-1n,span,span+1n])check("lap",start,q,undefined,query(start,q),true);
  }
  assert.equal(hash(c),row.input);
  row.digest=digest.digest("hex");
  delete row.step;
}
function campaign(seed){
  const rows=seq(48,index=>{
    const c=generate(seed,index);
    const row={index,kind:c.kind,input:hash(c),observations:0,splits:0,wide:0,comparisons:0,rejections:0,reference:0,step:"build"};
    try{exercise(c,row)}
    catch(e){row.failure=String(e.stack).slice(0,700)}
    return row;
  });
  const total=k=>rows.reduce((n,r)=>n+r[k],0);
  const accepted=rows.filter(r=>r.accepted).length;
  const failed=rows.filter(r=>r.failure).length;
  const result={seed,graphs:rows.length,accepted,failed,observations:total("observations"),wide:total("wide"),
    comparisons:total("comparisons"),rejections:total("rejections"),reference:total("reference"),
    splits:total("splits"),parentAccepted:rows.filter(r=>r.parent==="accepted").length,rows};
  console.log(json(result));
  if(failed)process.exitCode=1;
}
if(process.argv.length!==3||!process.argv[2])throw Error("Usage: node lab/campaign.js SEED");
campaign(process.argv[2]);
