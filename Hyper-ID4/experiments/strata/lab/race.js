"use strict";
const S=require("../web/strata.js");
const M=require("../../mosaic/web/mosaic.js");
const apps=require("../../mosaic/app/scenarios.js");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const {createHash}=require("node:crypto");
const {spawnSync}=require("node:child_process");
const [mode,seed,file]=process.argv.slice(2);
assert(["run","check"].includes(mode)&&seed);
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
  const r=spawnSync("../../build/mosaic/"+(orbit?"orbit":"control"),[],{input,encoding:"utf8",timeout:60000});
  assert.equal(r.status,0,r.stderr||String(r.error));
  assert.match(r.stderr,orbit?/^[0-9]+\n$/u:/^$/u);
  const tokens=r.stdout.trim().split(" "),samples=tokens.splice(0,9).map(Number);
  assert.equal(tokens.join(" "),fields(expected));
  return {samples,skipped:Number(r.stderr)};
}
const sizes={warm:7,first:3,series:5,reuse:5,long:7};
const strategies={
  warm:["native","orbit","hierarchy","auto","calendar","product"],
  first:["native","orbit","hierarchy","auto","product"],
  series:["native","orbit","hierarchy","auto","adaptive"],
  reuse:["native","orbit","hierarchy","auto","adaptive"],
  long:["native","orbit","hierarchy","auto","product"]
};
function compile(spec,name,series=false){
  const p=(["calendar","product","adaptive"].includes(name)?M:S).compile(spec);
  const s=p.initial();
  let engine;
  switch(name){
    case "hierarchy":engine=p.hierarchy(s);break;
    case "native":engine={advance:p.native.bind(p)};break;
    case "orbit":engine={advance:p.orbit.bind(p)};break;
    case "auto":engine=series?p.session({uses:5}):p;break;
    case "product":engine=p.product(s);break;
    case "adaptive":engine=p.adaptive({uses:5});break;
    case "calendar":engine=p;break;
    default:throw Error("unknown strategy");
  }
  return {s,engine};
}
function compare(actual,expected){
  assert.deepEqual(actual.hit,expected.hit);
  assert.deepEqual(actual.state,expected.state);
}
function order(names,offset){
  const k=offset%names.length;
  return [...names.slice(k),...names.slice(0,k)];
}
function block(row,key,spec,deadlines,reference,index){
  const series=key==="series"||key==="reuse";
  const names=strategies[key],fresh=key==="first"||series;
  const plans={},trials=row.samples[key]={},policy=row.policy[key]=[];
  for(const name of names){
    trials[name]=[];
    if(!fresh)plans[name]=compile(spec,name);
  }
  const n=mode==="run"?sizes[key]:1;
  for(let i=mode==="run"?-1:0;i<n;i++){
    for(const name of order(names,index+i+1)){
      const start=now();
      const {engine,s}=fresh?compile(spec,name,series):plans[name];
      const answers=deadlines.map(dt=>engine.advance(s,dt));
      const ns=Number(now()-start);
      answers.forEach((answer,j)=>compare(answer,reference[j]));
      if(i<0)continue;
      trials[name].push(ns);
      const last=answers.at(-1);
      if(name==="auto"){
        const record={routes:answers.map(r=>r.work.route)};
        if(series){
          const {requests,trials,declined,buildNs,orbitTrials,orbitBuildNs,orbitReuses,failures,failedNs}=engine.info();
          Object.assign(record,{requests,trials,declined,buildNs,orbitTrials,orbitBuildNs,orbitReuses,failures,failedNs});
        }
        policy.push(record);
      }
      if(!fresh){
        const work=row.facts[key];
        if(name==="native"||name==="orbit"){
          const {cuts,skipped}=last.work;
          Object.assign(work,{[name+"Cuts"]:cuts,[name+"Skipped"]:Number(skipped)});
          if(name==="native")assert.equal(skipped,0n);
        }
        if(name==="hierarchy"){
          const {kind,depth,accepted}=engine.info();
          Object.assign(work,{kind,depth,accepted,hierarchySkipped:Number(last.work.skipped)});
        }
        if(name==="product"){
          work.productRepresented=Number(last.work.groups.reduce((s,g)=>s+g.represented,0n));
        }
      }
    }
  }
}
function evaluate({id,spec,dt,group},index){
  const p=M.compile(spec),s=p.initial();
  const app=group==="grid"||group==="factory";
  const ds=app?[4n,16n,64n,256n,dt]:[64n,256n,1024n,4096n,dt];
  const ref=ds.map(t=>p.advance(s,t));
  const last=ref.at(-1);
  assert.equal(last.state.t,dt);
  const input=packet(p.program,dt),digest=hash(input);
  const facts={id,group,program:digest,series:ds.map(Number),seriesStates:hash(encode(ref.map(a=>a.state))),
    counts:last.state.counts.map(Number),calls:String(last.state.calls),clocks:String(last.state.clocks),
    warm:{dt:Number(dt),state:hash(encode(last.state))}};
  const row={facts,samples:{},policy:{}};
  const controls=(key,request,state)=>{
    for(const orbit of app?[false]:index%2?[false,true]:[true,false]){
      const {samples,skipped}=control(orbit,request,state);
      row.samples[key][orbit?"cppOrbit":"cppEvent"]=samples;
      if(orbit)facts[key].cppSkipped=skipped;
    }
  };
  const target=app?{node:group==="grid"?2:1,event:"shipped"}:{node:index%2,event:"pulse"};
  const elapsed=dt/3n;
  const source=p.advance(s,elapsed).state;
  const watch=p.direct(source,256n,target);
  assert(watch.hit);
  facts.watch={at:Number(watch.hit.t),target,digest:hash(encode([watch.state,watch.hit]))};
  const prefix=app?128n:512n;
  const initial=p.direct(s,prefix);
  for(const name of strategies.warm){
    const {engine}=compile(spec,name);
    compare(engine.advance(s,prefix),initial);
    compare(engine.advance(source,256n,target),watch);
  }
  const phases=order(["first","warm","series"],index);
  for(const key of phases){
    if(key==="series")block(row,key,spec,ds,ref,index);
    else block(row,key,spec,[dt],[last],index);
  }
  controls("warm",input,last.state);
  if(!app){
    const e=group==="feedback"?dt:dt+61440n;
    const deadlines=[e,e-1n,e+1n,e-2n,e+2n];
    const refs=deadlines.map(t=>t===dt?last:p.advance(s,t));
    facts.reuse={deadlines:deadlines.map(Number),states:hash(encode(refs.map(a=>a.state)))};
    block(row,"reuse",spec,deadlines,refs,index);
  }
  if(group==="feedback"){
    const far=1000000n-BigInt(parseInt(digest.slice(0,4),16));
    const product=p.product(s),a=product.advance(s,far);
    assert.equal(a.state.t,far);
    const split=product.advance(s,far-4093n);
    compare(p.direct(split.state,4093n),a);
    facts.long={dt:Number(far),state:hash(encode(a.state))};
    block(row,"long",spec,[far],[a],index);
    controls("long",packet(p.program,far),a.state);
  }
  return row;
}
const mid=a=>a.slice().sort((x,y)=>x-y)[a.length>>1];
function summarize(rows){
  const records={};
  function report(name,group,key,comparators,method){
    const xs=rows.filter(r=>group.includes(r.facts.group)).map(r=>{
      const samples=r.samples[key];
      return Math.min(...comparators.map(c=>mid(samples[c])))/mid(samples[method]);
    });
    const geo=Math.exp(xs.reduce((a,x)=>a+Math.log(x),0)/xs.length);
    const round=n=>+n.toPrecision(10);
    records[name]={n:xs.length,wins:xs.filter(n=>n>1).length,ties:xs.filter(n=>n===1).length,
      geo:round(geo),min:round(Math.min(...xs)),max:round(Math.max(...xs))};
  }
  const forced=["native","orbit","hierarchy"],controls=["cppEvent","cppOrbit"];
  for(const [key,group] of Object.entries({apps:["grid","factory"],feedback:["feedback"],decline:["decline"]})){
    const host=key==="apps"?["cppEvent"]:controls;
    report(key+"Native",group,"warm",["calendar"],"native");
    report(key+"HostNative",group,"warm",["cppEvent"],"native");
    report(key+"Orbit",group,"warm",host,"orbit");
    report(key+"Hierarchy",group,"warm",["product"],"hierarchy");
    report(key+"AutoHost",group,"warm",host,"auto");
    report(key+"AutoProduct",group,"warm",["product"],"auto");
    report(key+"AutoOracle",group,"warm",forced,"auto");
    report(key+"First",group,"first",["product"],"auto");
    report(key+"FirstOracle",group,"first",forced,"auto");
    report(key+"Series",group,"series",["adaptive"],"auto");
    report(key+"SeriesNative",group,"series",["native"],"auto");
    report(key+"SeriesOracle",group,"series",forced,"auto");
    if(key!=="apps"){
      report(key+"Reuse",group,"reuse",["adaptive"],"auto");
      report(key+"ReuseNative",group,"reuse",["native"],"auto");
      report(key+"ReuseOracle",group,"reuse",forced,"auto");
    }
  }
  report("longHost",["feedback"],"long",controls,"auto");
  report("longProduct",["feedback"],"long",["product"],"auto");
  report("longOracle",["feedback"],"long",forced,"auto");
  report("longHierarchy",["feedback"],"long",["product"],"hierarchy");
  return records;
}
const keys=(x,expected)=>assert.deepEqual(Object.keys(x).sort(),expected.slice().sort());
const natural=n=>assert(Number.isSafeInteger(n)&&n>=0);
function validate(ledger,reference){
  keys(ledger,["host","rows","summary","seed"]);
  assert.equal(ledger.seed,seed);
  keys(ledger.host,["cpu","node","os","affinity","cxx"]);
  assert(Object.values(ledger.host).every(x=>typeof x==="string"&&x.length>0));
  assert.match(ledger.host.affinity,/^[0-9]+$/);
  assert.equal(ledger.rows.length,reference.length);
  for(const [i,row] of ledger.rows.entries()){
    keys(row,["facts","samples","policy"]);
    const {samples,policy,facts}=row;
    assert.deepEqual(facts,reference[i].facts);
    keys(samples,Object.keys(reference[i].samples));
    keys(policy,Object.keys(samples));
    for(const [key,table] of Object.entries(samples)){
      keys(table,Object.keys(reference[i].samples[key]));
      for(const [name,ns] of Object.entries(table)){
        assert(Array.isArray(ns)&&ns.length===(name.startsWith("cpp")?9:sizes[key]));
        for(const t of ns)assert(Number.isSafeInteger(t)&&t>0);
      }
      assert.equal(policy[key].length,sizes[key]);
      for(const [j,x] of policy[key].entries()){
        const series=key==="series"||key==="reuse";
        keys(x,series?["routes","requests","trials","declined","buildNs","orbitTrials","orbitBuildNs","orbitReuses","failures","failedNs"]:["routes"]);
        assert(Array.isArray(x.routes)&&x.routes.length===(series?5:1));
        assert(x.routes.every(r=>["native","orbit","mosaic","hierarchy"].includes(r)));
        if(series){
          assert.equal(x.requests,5);
          natural(x.trials);natural(x.declined);natural(x.buildNs);
          for(const k of ["orbitTrials","orbitBuildNs","orbitReuses","failures","failedNs"])natural(x[k]);
          assert(x.declined<=x.trials&&x.buildNs+x.orbitBuildNs+x.failedNs<=table.auto[j]);
          assert(x.orbitReuses<=x.routes.filter(r=>r==="orbit").length);
        }
      }
    }
    for(const key of facts.long?["warm","long"]:["warm"]){
      const info=facts[key];
      assert.equal(typeof info.accepted,"boolean");
      assert.equal(typeof info.kind,"string");
      natural(info.depth);
      for(const k of ["nativeCuts","orbitCuts"])natural(info[k]);
      for(const k of ["nativeSkipped","orbitSkipped","hierarchySkipped","productRepresented","cppSkipped"]){
        if(k==="cppSkipped"&&["grid","factory"].includes(facts.group))continue;
        natural(info[k]);assert(info[k]<=info.dt);
      }
      assert.equal(info.nativeSkipped,0);
    }
  }
  assert.deepEqual(ledger.summary,summarize(ledger.rows));
}
const affinity=fs.readFileSync("/proc/self/status","utf8").match(/Cpus_allowed_list:\s+([^\n]+)/)[1];
if(mode==="run")assert.match(affinity,/^[0-9]+$/);
const rows=cases().map(evaluate);
if(mode==="run"){
  const host={cpu:os.cpus()[0].model,node:process.version,os:os.release(),affinity,
    cxx:spawnSync(process.env.CXX||"g++",["--version"],{encoding:"utf8"}).stdout.split("\n")[0]};
  const ledger={host,rows,summary:summarize(rows),seed};
  validate(ledger,rows);
  console.log(JSON.stringify(ledger));
}else{
  const ledger=JSON.parse(fs.readFileSync(file,"utf8"));
  validate(ledger,rows);
  const mutations=[
    t=>t.rows.pop(),t=>t.rows.reverse(),t=>t.seed+="0",t=>t.rows[0].facts.counts[0]++,
    t=>t.rows[1].facts.warm.nativeSkipped++,t=>t.rows[2].facts.long.state="bad",t=>t.rows[3].facts.watch.at++,
    t=>t.rows[6].samples.warm.cppOrbit.pop(),t=>t.rows[4].samples.series.auto.fill(0),
    t=>t.rows[0].samples.first.native.fill(0.25),t=>t.rows[7].samples.warm.native.fill(Number.MAX_SAFE_INTEGER),
    t=>t.summary.feedbackSeriesOracle.wins++,t=>t.host.affinity="0-8",t=>t.rows[9].policy.warm[0].routes[0]="missing",
    t=>t.rows[0].policy.series[0].declined=t.rows[0].policy.series[0].trials+1,
    t=>t.rows[0].policy.series[0].orbitReuses=6,
    t=>t.rows[0].policy.reuse[0].orbitBuildNs=t.rows[0].samples.reuse.auto[0]+1,
    t=>t.rows[17].policy.reuse[0].buildNs=t.rows[17].samples.reuse.auto[0]+1
  ];
  for(const mutate of mutations){
    const bad=structuredClone(ledger);
    mutate(bad);assert.throws(()=>validate(bad,rows));
  }
  console.log(JSON.stringify({verified:rows.length,mutations:mutations.length}));
}
