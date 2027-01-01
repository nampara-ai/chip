"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os");
const {createHash}=require("node:crypto");
const {spawnSync}=require("node:child_process");
const H=require("../web/helix.js");
const S=require("../../strata/web/strata.js");
const {returnLaw}=require("../../strata/web/return.js");
const {draw,oracle}=require("../../strata/lab/depth.js");
const [mode,seed,file]=process.argv.slice(2);
assert(seed&&((mode==="run"&&!file)||(mode==="check"&&file)));
const running=mode==="run";
const affinity=fs.readFileSync("/proc/self/status","utf8").match(/^Cpus_allowed_list:\s+(.*)$/m)[1];
if(running){
  assert.match(affinity,/^\d+$/);
  assert.equal(process.env.OMP_NUM_THREADS,"1");
}
const host={cpu:os.cpus()[0].model,node:process.version,os:os.release(),affinity,threads:process.env.OMP_NUM_THREADS,
  cxx:spawnSync(process.env.CXX||"g++",["--version"],{encoding:"utf8"}).stdout.split("\n")[0]};
const hash=x=>createHash("sha256").update(String(x)).digest("hex");
const encode=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v):v);
const range=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const now=()=>process.hrtime.bigint();
const sizes={series:5,first:3,warm:7};
const forced=["native","orbit","hierarchy","feedback"];
const joint=group=>group==="feedback"||group==="ring";
const count={feedback:16,ring:8,deep:8,short:8};
function packet({nodes,wires},dt){
  const out=[nodes.length,wires.length,dt];
  for(const node of nodes){
    out.push("M",node.width,node.rows.length);
    for(const r of node.rows)out.push(r.next,r.delay,+r.emit,...r.matrix.flat());
  }
  for(const {from,to,event,action:a,every=1,phase=0} of wires)out.push(from,event,to,a.op,a.digit??0,a.value,every,phase);
  return out.join(" ")+"\n";
}
function pair(id){
  let k=0;
  const rand=n=>parseInt(hash([seed,"joint",id,k++]).slice(0,8),16)%n;
  const a=rand(9)+2,b=2+(a-2+1+rand(8))%9;
  const nodes=[a,b].map(delay=>{
    const width=2+rand(7);
    const row=(delay,next,emit)=>({delay,next,emit,matrix:range(width,()=>[...range(width,()=>rand(16)),1+rand(15)])});
    return {kind:"machine",width,rows:[row(delay,1,true),row(13+rand(28),0,false)]};
  });
  const wires=[];
  for(let from=0;from<2;from++){
    const to=1-from,w={from,to,event:"pulse"};
    wires.push({...w,action:{op:"goto",value:0}});
    const every=1+rand(3),op=["add","add","set","xor"][rand(4)];
    const value=op==="xor"?[7,8,15][rand(3)]:1+rand(15);
    wires.push({...w,every,phase:rand(every),action:{op,value,digit:rand(nodes[to].width)}});
  }
  const spec={nodes,wires},dt=65536+rand(2048);
  const far=1000000-parseInt(hash(packet(spec,dt)).slice(0,4),16);
  return {spec,far,dt};
}
function system(group,id){
  if(group==="feedback")return pair(id);
  if(group==="deep"){
    const chain=draw("helix/scale/"+seed,id);
    return {chain,spec:chain.spec,far:50000+id*133};
  }
  let k=0;
  const rand=n=>parseInt(hash(encode(["helix-ring",seed,group,id,k++])).slice(0,8),16)%n;
  const short=group==="short",n=3+rand(4);
  const nodes=range(n,()=>{
    const width=1+rand(3);
    const row=(next,emit)=>({next,emit,delay:2+rand(7),matrix:range(width,()=>range(width+1,()=>rand(16)))});
    return {kind:"machine",width,rows:[row(1,true),row(2,!!rand(2)),row(0,true)]};
  });
  const wires=[];
  for(let from=0;from<n;from++){
    function link(to,every,action){
      wires.push({from,to,event:"pulse",every,phase:rand(every),action});
    }
    link((from+1)%n,1+rand(3),{op:"goto",value:rand(3)});
    const to=(from+2)%n;
    const op=short?"xor":["set","add","xor"][rand(3)];
    const value=op==="xor"&&!short?[7,8,15][rand(3)]:1+rand(15);
    link(to,1+rand(3),{op,digit:rand(nodes[to].width),value});
  }
  for(let i=wires.length-1;i>0;i--){
    const j=rand(i+1);
    [wires[i],wires[j]]=[wires[j],wires[i]];
  }
  return {spec:{nodes,wires},far:short?8+rand(121):131072+rand(4096),dt:32768+rand(1024)};
}
function literal({nodes,wires},deadlines){
  const parts=nodes.map(n=>({q:0,age:0,x:Array(n.width).fill(0),pulses:0,rounds:0}));
  const counts=wires.map(()=>0),marks=[],states=new Map();
  let clock=0;
  for(const dt of [...new Set(deadlines)].sort((a,b)=>a-b)){
    while(clock<dt){
      clock++;
      let pulse=false;
      for(let i=0;i<nodes.length;i++){
        const u=parts[i],r=nodes[i].rows[u.q];
        marks[i]=false;
        u.age++;
        if(u.age<r.delay)continue;
        const x=u.x;
        u.x=r.matrix.map(a=>{
          let v=a[x.length];
          for(let j=0;j<x.length;j++)v+=a[j]*x[j];
          return v%16;
        });
        u.age=0;u.q=r.next;u.rounds++;
        if(r.emit){pulse=true;marks[i]=true;u.pulses++}
      }
      if(pulse)for(let j=0;j<wires.length;j++){
        const w=wires[j];
        if(!marks[w.from]||(parts[w.from].pulses+(w.phase??0))%(w.every??1)!==0)continue;
        const {op,digit,value}=w.action,u=parts[w.to];
        counts[j]++;
        if(op==="goto"){u.q=value;u.age=0}
        else if(op==="add")u.x[digit]=(u.x[digit]+value)%16;
        else if(op==="xor")u.x[digit]^=value;
        else if(op==="set")u.x[digit]=value;
        else assert.fail(op);
      }
    }
    const copy=parts.map(u=>({...u,x:[...u.x],pulses:BigInt(u.pulses),rounds:BigInt(u.rounds)}));
    const state={t:BigInt(clock),parts:copy,counts:counts.map(BigInt),calls:0n,clocks:0n};
    for(const [j,w] of wires.entries())assert.equal(counts[j],Math.floor((parts[w.from].pulses+(w.phase??0))/(w.every??1)));
    states.set(BigInt(dt),state);
  }
  return states;
}
function external(row,method,program,ref){
  const child=spawnSync("../../build/mosaic/"+method,[],{input:packet(program,ref.t),encoding:"utf8",timeout:60000});
  assert.equal(child.status,0,child.stderr||String(child.error));
  const tokens=child.stdout.trim().split(" ");
  row.samples.warm[method==="orbit"?"cppOrbit":"cppEvent"]=tokens.splice(0,9).map(Number);
  const expected=[...ref.counts,...ref.parts.flatMap(p=>[p.q,p.age,p.rounds,p.pulses,...p.x])];
  assert.deepEqual(tokens,expected.map(String));
  if(method==="orbit"){
    assert.match(child.stderr,/^\d+\n$/);
    const k=Number(child.stderr);
    assert(k>=0&&k<=row.facts.far);
    row.facts.cppSkipped=k;
  }else assert.equal(child.stderr,"");
}
function instantiate(spec,name,series,t){
  const p=(name==="strata"?S:H).compile(spec);
  const s=p.initial();
  let engine,reason="";
  if(name==="hierarchy"||name==="feedback")engine=p[name](s);
  else if(name==="cached"){
    const {lead,period}=p.orbit(s,t).work;
    if(period){
      engine=returnLaw(p,p.program,s,lead,period);
      assert(engine);
    }else reason="no return";
  }else if(name==="anchor"){
    try{engine=p.anchor(s,t)}
    catch(e){
      assert(e instanceof RangeError&&/^anchor: (no return|budget|unsupported node|nonlinear command)$/.test(e.message),String(e));
      reason=e.message;
    }
  }else if(name==="helix"||name==="strata")engine=series?p.session({uses:5}):p;
  else engine={advance:p[name]};
  return {s,engine:engine??{advance:p.orbit},reason};
}
function verify(result,reference){
  assert.deepEqual(result.state,reference);
  assert.equal(result.hit,null);
}
function factsFor(name,instance,result){
  const {engine,reason}=instance;
  if(name==="feedback"||name==="hierarchy"){
    const v=engine.info();
    assert.equal(typeof v.accepted,"boolean");
    assert(v.accepted||v.reason);
    return {accepted:v.accepted,reason:v.accepted?"":v.reason};
  }
  const {skipped,cuts,period,lead}=result.work;
  assert(Number.isSafeInteger(cuts)&&cuts>=0&&typeof skipped==="bigint"&&skipped>=0n&&skipped<=result.state.t);
  if(name==="native")assert.equal(skipped,0n);
  const f={cuts,skipped:Number(skipped)};
  if(name==="anchor"||name==="cached"){
    f.reason=reason;
    if(!reason){
      assert(lead>=0n&&period>0n);
      assert.equal(skipped,(result.state.t-lead)/period*period);
      f.lead=Number(lead);f.period=Number(period);
      if(name==="anchor"){
        const m=engine.info();
        assert.equal(m.lead,lead);
        assert.equal(m.period,period);
        assert(lead<=m.originalLead);
        assert.equal(m.bound,m.controlLead+4n*BigInt(m.width)*m.controlPeriod);
        assert.equal(m.lead,m.originalLead<m.bound?m.originalLead:m.bound);
        for(const k of ["originalLead","controlLead","controlPeriod","width","bound","probeCuts","controlCuts"]){
          f[k]=Number(m[k]);
          assert(Number.isSafeInteger(f[k])&&f[k]>=0);
        }
      }
    }
  }
  return f;
}
const counters=["requests","trials","declined","anchors","failures","buildNs","anchorNs","failedNs"];
function accounting(info,prior){
  return counters.map(k=>info[k]-(prior?prior[k]:0));
}
const scheduled=(group,key)=>["strata","helix",...forced,...(group==="feedback"&&key!=="series"?["anchor","cached"]:[])];
function rotate(list,k){
  const a=k%list.length;
  return list.slice(a).concat(list.slice(0,a));
}
function block(row,key,spec,ref,index){
  const {group,series:requests,far}=row.facts;
  const series=key==="series",warm=key==="warm";
  const times=series?requests.map(BigInt):[BigInt(far)];
  const methods=scheduled(group,key),plans={},ns=row.samples[key]={},routes=row.policy[key]={helix:[],strata:[],work:[]};
  let prior;
  for(const name of methods){
    ns[name]=[];
    if(warm)plans[name]=instantiate(spec,name,series,times[0]);
  }
  for(let round=-1;round<(running?sizes[key]:1);round++){
    for(const name of rotate(methods,index+round+1)){
      const a=now();
      const instance=warm?plans[name]:instantiate(spec,name,series,times[0]);
      const {s,engine}=instance;
      const answers=times.map(t=>engine.advance(s,t));
      const cost=Number(now()-a);
      for(let j=0;j<times.length;j++)verify(answers[j],ref.get(times[j]));
      assert.deepEqual(s,ref.get(0n));
      if(!Object.hasOwn(routes,name)){
        const info=factsFor(name,instance,answers.at(-1));
        const ledger=series?row.facts.increasing:row.facts.endpoint;
        if(!Object.hasOwn(ledger,name))ledger[name]=info;
        else assert.deepEqual(ledger[name],info);
      }
      if(name==="helix"){
        const info=engine.info();
        if(round>=0)routes.work.push(accounting(info,prior));
        if(warm)prior=info;
      }
      if(round>=0){
        ns[name].push(cost);
        if(Object.hasOwn(routes,name))routes[name].push(answers.map(x=>x.work.route));
      }
    }
  }
  if(warm)for(const {engine,s} of Object.values(plans)){
    verify(engine.advance(s,BigInt(far+37)),ref.get(BigInt(far+37)));
    assert.deepEqual(s,ref.get(0n));
  }
}
function evaluate(group,id,index){
  const {spec,dt,far,chain}=system(group,id);
  const series=joint(group)?[64,256,1024,4096,dt]:[];
  const ref=literal(spec,[0,...series,far,far+37]);
  const facts={group,id,nodes:spec.nodes.length,program:hash(encode(spec)),series,far,digest:hash(encode([...ref.values()])),increasing:{},endpoint:{}};
  const row={facts,samples:{},policy:{}};
  if(chain)for(const [t,s] of ref)assert.deepEqual(oracle(chain,ref.get(0n),t),s);
  const order=rotate(joint(group)?["series","first","warm"]:["first","warm"],index);
  for(const key of order)block(row,key,spec,ref,index);
  assert.equal(facts.program,hash(encode(spec)));
  if(group==="feedback"){
    const {cached,anchor}=facts.endpoint;
    if(!anchor.reason){
      assert(!cached.reason&&anchor.originalLead===cached.lead&&anchor.period===cached.period);
      assert(anchor.cuts<=cached.cuts);
    }
  }
  if(joint(group))for(const method of rotate(["control","orbit"],index))external(row,method,spec,ref.get(BigInt(far)));
  return row;
}
const median=a=>a.slice().sort((x,y)=>x-y)[a.length>>1];
function summarize(rows){
  const summary={};
  function report(key,index,group,subset,refs,candidate="helix"){
    const ratios=subset.map(r=>{
      const samples=r.samples[key];
      return Math.min(...refs.map(name=>median(samples[name])))/median(samples[candidate]);
    });
    if(!ratios.length)return;
    const round=x=>Number(x.toPrecision(10));
    const geo=Math.exp(ratios.reduce((sum,x)=>sum+Math.log(x),0)/ratios.length);
    const losses=subset.filter((_,i)=>ratios[i]<1).map(r=>r.facts.id);
    summary[[group,key,index].join(".")]={n:ratios.length,wins:ratios.filter(x=>x>1).length,
      ties:ratios.filter(x=>x===1).length,losses,geo:round(geo),min:round(Math.min(...ratios)),max:round(Math.max(...ratios))};
  }
  for(const group of Object.keys(count)){
    const xs=rows.filter(r=>r.facts.group===group);
    for(const key of Object.keys(xs[0].samples)){
      const extended=group==="feedback"&&key!=="series";
      report(key,"previous",group,xs,["strata"]);
      report(key,"forced",group,xs,forced);
      report(key,"native",group,xs,["native"]);
      if(key!=="series"){
        report(key,"compile",group,xs,["native","orbit","hierarchy"],"feedback");
        const yes=xs.filter(r=>r.facts.endpoint.feedback.accepted);
        report(key,"compiled",group,yes,["native","orbit","hierarchy"],"feedback");
        if(extended){
          report(key,"all",group,xs,[...forced,"anchor","cached"]);
          report(key,"anchor",group,xs,["cached"],"anchor");
          const accepted=xs.filter(r=>!r.facts.endpoint.anchor.reason&&!r.facts.endpoint.cached.reason);
          report(key,"accepted",group,accepted,["cached"],"anchor");
        }
      }
      if(key==="warm"&&joint(group))report(key,"host",group,xs,["cppOrbit","cppEvent"]);
    }
  }
  return summary;
}
const fields=(obj,names)=>assert.deepEqual(Object.keys(obj).sort(),names.slice().sort());
function validate(ledger,truth){
  fields(ledger,["seed","host","rows","summary"]);
  assert.equal(ledger.seed,seed);
  fields(ledger.host,Object.keys(host));
  assert.match(ledger.host.affinity,/^\d+$/);
  assert.equal(ledger.host.threads,"1");
  assert(Object.values(ledger.host).every(x=>typeof x==="string"&&x.length));
  assert(Array.isArray(ledger.rows)&&ledger.rows.length===truth.length);
  for(const [index,r] of ledger.rows.entries()){
    fields(r,["facts","samples","policy"]);
    assert.deepEqual(r.facts,truth[index].facts);
    const keys=Object.keys(truth[index].samples);
    fields(r.samples,keys);
    fields(r.policy,keys);
    for(const key of keys){
      const block=r.samples[key];
      fields(block,Object.keys(truth[index].samples[key]));
      for(const [name,a] of Object.entries(block)){
        assert(Array.isArray(a)&&a.length===(name.startsWith("cpp")?9:sizes[key]));
        assert(a.every(x=>Number.isSafeInteger(x)&&x>0));
      }
      fields(r.policy[key],["helix","strata","work"]);
      for(const [name,rows] of Object.entries(r.policy[key])){
        assert(Array.isArray(rows)&&rows.length===sizes[key]);
        if(name==="work"){
          for(const [i,v] of rows.entries()){
            assert(Array.isArray(v)&&v.length===counters.length&&v.every(x=>Number.isSafeInteger(x)&&x>=0));
            const [requests,trials,declined,anchors,failures,buildNs,anchorNs,failedNs]=v;
            assert(requests===(key==="series"?5:1)&&declined<=trials);
            assert((!trials?buildNs===0:true)&&(!anchors?anchorNs===0:true)&&(!failures?failedNs===0:true));
            assert(buildNs+anchorNs+failedNs<=block.helix[i]);
          }
          continue;
        }
        const labels=["native","orbit","hierarchy","mosaic"];
        if(name==="helix")labels.push("feedback","anchor");
        assert(rows.every(a=>Array.isArray(a)&&a.length===(key==="series"?5:1)&&a.every(x=>labels.includes(x))));
      }
    }
  }
  assert.deepEqual(ledger.summary,summarize(ledger.rows));
}
const rows=[];
for(const [group,n] of Object.entries(count)){
  for(let id=0;id<n;id++){
    try{rows.push(evaluate(group,id,rows.length))}
    catch(e){console.error({group,id,seed});throw e}
  }
}
if(running){
  const record={seed,host,rows,summary:summarize(rows)};
  validate(record,rows);
  console.log(JSON.stringify(record));
}else{
  const ledger=JSON.parse(fs.readFileSync(file,"utf8"));
  validate(ledger,rows);
  const damage=[
    r=>r.seed+="x",r=>r.host.threads="2",r=>r.host.affinity="0-9",r=>r.rows.pop(),r=>r.rows.reverse(),
    r=>r.rows[0].facts.program="",r=>r.rows[0].facts.digest="",r=>r.rows[0].facts.far++,
    r=>r.rows[0].facts.endpoint.native.skipped++,r=>r.rows[0].facts.endpoint.anchor.cuts++,
    r=>r.rows[0].facts.endpoint.anchor.reason+="!",r=>r.rows[1].facts.cppSkipped++,
    r=>r.rows[1].facts.series[2]++,r=>r.rows[1].samples.warm.cppEvent.pop(),
    r=>r.rows[1].samples.series.helix[0]=0.5,r=>r.rows[1].samples.warm.feedback[0]=0,
    r=>delete r.rows[2].samples.first.cached,r=>r.rows[3].policy.warm.helix[1][0]="unknown",
    r=>r.rows[4].policy.series.strata[2].pop(),r=>r.rows[4].policy.first.strata[0][0]="feedback",
    r=>r.rows[0].policy.series.work[0][0]++,r=>r.rows[6].policy.warm.work[0][2]=999,
    r=>r.rows[0].policy.warm.work[0][5]=Number.MAX_SAFE_INTEGER,r=>r.rows[1].policy.first.work[0].pop(),
    r=>r.rows[5].samples.first.native.fill(median(r.rows[5].samples.first.native)===1?1000:1),r=>r.summary["feedback.series.previous"].wins++,
    r=>r.summary["ring.warm.forced"].geo*=2,r=>r.summary["short.warm.native"].losses.push(400)
  ];
  for(const change of damage){
    const copy=structuredClone(ledger);
    change(copy);
    assert.throws(()=>validate(copy,rows));
  }
  console.log(JSON.stringify({verified:rows.length,mutations:damage.length}));
}
