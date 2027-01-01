"use strict";
const M=require("../web/mosaic.js");
const apps=require("../app/scenarios.js");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const {createHash}=require("node:crypto");
const {spawnSync}=require("node:child_process");
const [mode,seed,file]=process.argv.slice(2);
assert(["run","check","audit"].includes(mode)&&seed);
const now=()=>process.hrtime.bigint();
const hash=x=>createHash("sha256").update(String(x)).digest("hex");
const encode=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v):v);
function make(id,fail){
  let k=0;
  const draw=n=>parseInt(hash([seed,"joint",id,k++]).slice(0,8),16)%n;
  const a=draw(9)+2,b=2+(a-2+1+draw(8))%9;
  const nodes=[a,b].map(delay=>{
    const width=2+draw(7);
    const row=(delay,next,emit)=>({delay,next,emit,matrix:Array.from({length:width},()=>[...Array.from({length:width},()=>draw(16)),1+draw(15)])});
    return {kind:"machine",width,rows:[row(delay,1,true),row(13+draw(28),0,false)]};
  });
  const wires=[];
  for(let i=0;i<2;i++){
    const to=1-i,w={from:i,to,event:"pulse"};
    wires.push({...w,action:{op:"goto",value:0}});
    const every=1+draw(3),op=fail?"xor":["add","add","set","xor"][draw(4)];
    const value=fail?1:op==="xor"?[7,8,15][draw(3)]:1+draw(15);
    wires.push({...w,every,phase:draw(every),action:{op,value,digit:draw(nodes[to].width)}});
  }
  return {id:(fail?"decline":"feedback")+id,spec:{nodes,wires},dt:BigInt((fail?4096:65536)+draw(2048)),group:fail?"decline":"feedback"};
}
function cases(){
  const list=Array.from({length:16},(_,i)=>make(i,false));
  for(let i=0;i<4;i++)list.push(make(16+i,true));
  for(const group of ["factory","grid"])for(const n of [1,4,16]){
    list.push({id:group+n,spec:apps[group](n).spec,group,dt:1024n});
  }
  return list;
}
function packet({nodes,wires},dt){
  const out=[nodes.length,wires.length,dt];
  for(const n of nodes){
    if(n.kind==="cell"){
      const c=n.config;
      out.push("C",c.period,c.phase,c.lanes.length);
      for(const l of c.lanes)out.push(l.period,l.phase,l.capacity);
    }else{
      out.push("M",n.width,n.rows.length);
      for(const r of n.rows)out.push(r.next,r.delay,+r.emit,...r.matrix.flat());
    }
  }
  for(const {from,to,event,action:a,every,phase} of wires)out.push(from,event,to,a.op,a.digit??a.lane??0,Number(a.value??0),every,phase);
  return out.join(" ")+"\n";
}
function fields(s){
  const out=s.counts.slice();
  for(const x of s.parts)if(x.x)out.push(x.q,x.age,x.rounds,x.pulses,...x.x);
  else{
    out.push(x.turn,x.bus,x.idle);
    for(let i=0;i<x.q.length;i++)out.push(x.q[i],+x.enabled[i],x.shipped[i],x.blocked[i]);
    out.push(+x.packing);
  }
  return out.join(" ");
}
function control(orbit,input,expected){
  const san=mode==="audit";
  const bin=orbit?(san?"orbit-san":"orbit"):(san?"sanitized":"control");
  const r=spawnSync("../../build/mosaic/"+bin,[],{input,encoding:"utf8",timeout:60000});
  assert.equal(r.status,0,r.stderr||String(r.error));
  assert.match(r.stderr,orbit?/^[0-9]+\n$/u:/^$/u);
  const tokens=r.stdout.trim().split(" "),samples=tokens.splice(0,9).map(Number);
  assert.equal(tokens.join(" "),fields(expected));
  return {samples,skipped:Number(r.stderr)};
}
function timed(f){
  const a=now(),answer=f(),ns=Number(now()-a);
  return [answer,ns];
}
function series(f,check){
  const times=[];
  for(let i=-1;i<9;i++){
    const [answer,ns]=timed(f);
    check(answer);
    if(i>=0)times.push(ns);
  }
  return times;
}
function evaluate(test,pos){
  const {spec,id,dt,group}=test;
  const graph=group==="feedback"||group==="decline";
  const p=M.compile(spec),s=p.initial(),r=p.advance(s,dt),expected=r.state;
  assert.equal(expected.t,dt);
  const early=graph?512n:256n;
  assert.deepEqual(p.direct(s,early).state,p.advance(s,early).state);
  const input=packet(p.program,dt);
  const measures={};
  const facts={id,group,dt:Number(dt),program:hash(input),state:hash(encode(expected)),cuts:r.work.cuts,
    counts:expected.counts.map(Number),calls:String(expected.calls),clocks:String(expected.clocks)};
  if(graph){
    const [cold,ns]=timed(()=>{
      const q=M.compile(spec),seed=q.initial(),g=q.product(seed);
      return {g,r:g.advance(seed,dt)};
    });
    assert.deepEqual(cold.r.state,expected);
    const {g}=cold,cycle=g.factors[0].claim;
    facts.span=Number(cycle?.span??0n);
    facts.lead=Number(cycle?.lead??0n);
    facts.represented=Number(cold.r.work.groups[0].represented);
    if(group==="decline")assert(!cycle);
    measures.first=[ns];
    measures.build=[g.info().buildNs];
    if(mode==="run")measures.product=series(()=>g.advance(s,dt).state,z=>assert.deepEqual(z,expected));
    if(group==="feedback"){
      const far=1000000n-BigInt(parseInt(facts.program.slice(0,4),16));
      facts.far=Number(far);
      const farState=g.advance(s,far).state;
      facts.farState=hash(encode(farState));
      assert.equal(farState.t,far);
      const shift=g.advance(s,far-4093n).state;
      assert.deepEqual(p.direct(shift,4093n).state,farState);
      const request=packet(p.program,far);
      for(const orbit of pos%2?[false,true]:[true,false]){
        const {samples,skipped}=control(orbit,request,farState);
        measures[orbit?"farOrbit":"farEvent"]=samples;
        if(orbit)facts.farSkipped=skipped;
      }
      if(mode==="run")measures.farProduct=series(()=>g.advance(s,far).state,z=>assert.deepEqual(z,farState));
    }
    const ds=[64n,256n,1024n,4096n,dt];
    const ref=ds.map(t=>p.advance(s,t).state);
    function compare(z){assert.deepEqual(z,ref)}
    if(mode==="run"){
      measures.localSeries=series(()=>ds.map(t=>p.advance(s,t).state),compare);
      measures.autoSeries=series(()=>{
        const a=p.adaptive();
        return ds.map(t=>a.advance(s,t).state);
      },compare);
    }
    const session=p.adaptive();
    compare(ds.map(t=>session.advance(s,t).state));
    const {requests,trials,rejected,errors}=session.info();
    facts.session={requests,trials,rejected,errors};
  }
  const controls=graph?pos%2?[true,false]:[false,true]:[false];
  if(mode==="run"&&pos%2===0)measures.local=series(()=>p.advance(s,dt).state,z=>assert.deepEqual(z,expected));
  for(const orbit of controls){
    const {samples,skipped}=control(orbit,input,expected);
    measures[orbit?"orbit":"event"]=samples;
    if(orbit)facts.skipped=skipped;
  }
  if(mode==="run"&&pos%2===1)measures.local=series(()=>p.advance(s,dt).state,z=>assert.deepEqual(z,expected));
  return {facts,measures};
}
const median=a=>a.slice().sort((a,b)=>a-b)[a.length>>1];
function summarize(rows){
  const out={};
  function report(label,ratios){
    out[label]={n:ratios.length,wins:ratios.filter(x=>x>1).length,ties:ratios.filter(x=>x===1).length,
      geo:Math.exp(ratios.reduce((s,x)=>s+Math.log(x),0)/ratios.length),min:Math.min(...ratios),max:Math.max(...ratios)};
    for(const k of ["geo","min","max"])out[label][k]=+out[label][k].toPrecision(10);
  }
  for(const group of ["feedback","decline","factory","grid"]){
    const a=rows.filter(x=>x.facts.group===group).map(({measures:m})=>Object.fromEntries(Object.keys(m).map(k=>[k,median(m[k])])));
    report(group+"Local",a.map(x=>x.event/x.local));
    if(a[0].farProduct){
      report(group+"Far",a.map(x=>Math.min(x.farEvent,x.farOrbit)/x.farProduct));
      report(group+"FarEvent",a.map(x=>x.farEvent/x.farProduct));
    }
    if(a[0].orbit){
      report(group+"BestControl",a.map(x=>Math.min(x.event,x.orbit)/x.product));
      report(group+"Event",a.map(x=>x.event/x.product));
      report(group+"First",a.map(x=>Math.min(x.event,x.orbit)/x.first));
      report(group+"Auto",a.map(x=>x.localSeries/x.autoSeries));
    }
  }
  return out;
}
function validate(ledger,reference){
  const {rows,summary}=ledger;
  assert.equal(ledger.seed,seed);
  assert.equal(rows.length,reference.length);
  for(const [i,{facts,measures:m}] of rows.entries()){
    assert.deepEqual(facts,reference[i].facts);
    const keys=["event","local"];
    if(facts.far)keys.push("farOrbit","farEvent","farProduct");
    if(facts.session)keys.push("orbit","first","build","product","autoSeries","localSeries");
    assert.deepEqual(Object.keys(m).sort(),keys.sort());
    for(const k of keys){
      assert(Array.isArray(m[k])&&m[k].length===(["first","build"].includes(k)?1:9));
      for(const n of m[k])assert(Number.isSafeInteger(n)&&n>0);
    }
    if(m.build)assert(m.build[0]<=m.first[0]);
  }
  assert.deepEqual(summary,summarize(rows));
}
const rows=cases().map(evaluate);
if(mode==="run"){
  const ledger={seed,host:{cpu:os.cpus()[0].model,node:process.version,os:os.release(),affinity:fs.readFileSync("/proc/self/status","utf8").match(/Cpus_allowed_list:\s+([^\n]+)/)[1],
    cxx:spawnSync(process.env.CXX||"g++",["--version"],{encoding:"utf8"}).stdout.split("\n")[0]},rows,summary:summarize(rows)};
  validate(ledger,rows);
  console.log(JSON.stringify(ledger));
}else if(mode==="check"){
  const ledger=JSON.parse(fs.readFileSync(file,"utf8"));
  validate(ledger,rows);
  const mutants=[x=>x.rows.pop(),x=>x.rows.reverse(),x=>x.rows[0].facts.counts[0]++,x=>x.rows[1].facts.span++,
    x=>x.rows[0].measures.event.pop(),x=>x.rows[1].measures.product.fill(0),x=>x.rows[0].measures.first[0]=1,
    x=>x.rows[0].measures.orbit.fill(1),x=>x.summary.feedbackBestControl.wins++,x=>x.rows[0].facts.state="wrong"];
  for(const f of mutants){
    const copy=structuredClone(ledger);
    f(copy);
    assert.throws(()=>validate(copy,rows));
  }
  console.log(JSON.stringify({comparisons:rows.length,mutants:mutants.length}));
}else console.log(JSON.stringify({sanitized:rows.length,orbits:rows.filter(r=>r.facts.session).length,longPairs:rows.filter(r=>r.facts.far).length}));
