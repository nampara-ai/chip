"use strict";
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {resolve}=require("node:path");
const {spawnSync}=require("node:child_process");
const {createHash}=require("node:crypto");
const [mode,seed,...files]=process.argv.slice(2);
assert.match(seed??"",/^[0-9a-f]{32}$/);
assert(mode==="run"&&!files.length||mode==="check"&&files.length===3);
const race=readFileSync(resolve(__dirname,"../../residue/lab/race.js"),"utf8");
assert.equal(createHash("sha256").update(race).digest("hex"),"32211b7c38094c3d86912e75a7237258077f47cc84a863a2d22a8118b5be9836");
function part(start,end){
  const a=race.indexOf(start),b=race.indexOf(end);
  assert(a>=0&&b>a);
  return race.slice(a,b);
}
const input=part('"use strict";',"const automatic=")
  +part("function draw(","function start(")
  +"("+study.toString().replace("function study(){",s=>s+part("function evaluate(","function validate("))+")();";
const child=spawnSync(process.execPath,["-",mode,seed,...files.map(f=>resolve(f))],{
  cwd:resolve(__dirname,"../../residue/lab"),input,stdio:["pipe","inherit","inherit"]
});
if(child.error)throw child.error;
process.exitCode=child.status??1;

function study(){
  const P=require("../phase/phase.js");
  const I=require("../../invariant/web/invariant.js");
  const refs=["phase","residue","native"];
  const methods=[...refs,"invariant"];
  const metrics=Object.fromEntries(refs.map(k=>[k,[[k],"invariant"]]));
  const codes={native:"N",orbit:"O",anchor:"A",feedback:"F",mosaic:"M",hierarchy:"H",phase:"X",trajectory:"T",sparse:"S"};
  let checked=0;
  function start(spec,k,uses){
    const p=(k==="invariant"?I:k==="phase"?P:S).compile(spec);
    return k==="native"?{advance:p.native}:p.session({uses,reuse:false});
  }
  function inspect(k,q,input,y){
    assert.deepEqual(input,q.origin);
    assert.deepEqual(y.state,q.answer);
    assert.equal(y.hit,null);
    const route=y.work.route;
    assert(typeof route==="string"&&Object.hasOwn(codes,route));
    if(k!=="phase")assert.notEqual(route,"phase");
    if(k!=="invariant")assert(!["sparse","trajectory"].includes(route));
    if(k==="native")assert.equal(route,"native");
    if(route==="native"){
      assert.equal(y.work.cuts,q.cuts);
      assert.equal(y.work.skipped,0n);
    }
    return codes[route];
  }
  function measure(spec,block,jobs,index){
    const steady=block==="steady",plans={},out={},warm={};
    for(const k of rotate(methods,index)){
      out[k]={ns:[],trace:""};
      if(steady)plans[k]=start(spec,k,jobs.length);
    }
    const rounds=running||steady?trials:1;
    for(let r=-1;r<rounds;r++)for(const k of rotate(methods,index+r+1)){
      const requests=steady?[jobs[r+1]]:jobs;
      const input=requests.map(j=>structuredClone(j.origin));
      const before=now();
      const engine=steady?plans[k]:start(spec,k,jobs.length);
      const answers=requests.map((q,j)=>engine.advance(input[j],q.t));
      const dt=Number(now()-before);
      const trace=answers.map((y,j)=>inspect(k,requests[j],input[j],y)).join("");
      checked+=answers.length;
      if(r<0){warm[k]=trace;continue}
      out[k].ns.push(dt);
      if(steady)out[k].trace+=trace;
      else{
        assert.equal(trace,warm[k]);
        out[k].trace=trace;
      }
    }
    return out;
  }
  const rows=[];
  for(const group of groups)for(let id=0;id<draws;id++){
    try{rows.push(evaluate(group,id,rows.length))}
    catch(e){console.error({seed,group,id});throw e}
  }
  assert.equal(checked,running?7280:2480);
  function validate(data){
    const fields=(o,keys)=>assert.deepEqual(Object.keys(o).sort(),keys.slice().sort());
    fields(data,["seed","host","rows","scores"]);
    assert.equal(data.seed,seed);
    fields(data.host,Object.keys(host));
    assert(Object.values(data.host).every(v=>typeof v==="string"&&v.length));
    assert.equal(data.host.threads,"1");
    assert.match(data.host.affinity,/^\d+$/);
    assert(Array.isArray(data.rows)&&data.rows.length===rows.length);
    for(const [i,row] of data.rows.entries()){
      fields(row,["facts","results"]);
      assert.deepEqual(row.facts,rows[i].facts);
      fields(row.results,blocks);
      for(const b of blocks){
        fields(row.results[b],methods);
        for(const k of methods){
          const rec=row.results[b][k];
          fields(rec,["ns","trace"]);
          assert.equal(rec.trace,rows[i].results[b][k].trace);
          assert(Array.isArray(rec.ns)&&rec.ns.length===trials&&rec.ns.every(v=>Number.isSafeInteger(v)&&v>0));
        }
      }
    }
    assert.deepEqual(data.scores,summarize(data.rows));
  }
  if(running){
    const data={seed,host,rows,scores:summarize(rows)};
    validate(data);
    console.log(encode(data));
    return;
  }
  const edits=[
    d=>d.seed+="a",d=>d.host.threads="2",d=>d.host.affinity="0-3",d=>d.rows.pop(),d=>d.rows.reverse(),
    d=>d.rows[0].facts.digest="",d=>d.rows[19].facts.program="",d=>d.rows[8].facts.cuts[1]++,
    d=>d.rows[4].facts.deadlines.reverse(),d=>delete d.rows[1].results.long.residue,
    d=>d.rows[5].results.changed.invariant.trace="CCCC",d=>d.rows[15].results.steady.invariant.trace="PPPPPP",
    d=>d.rows[3].results.short.phase.trace="TTTT",d=>d.rows[1].results.long.native.trace="AAAA",
    d=>d.rows[14].results.long.invariant.trace=d.rows[14].results.long.invariant.trace.replace(/^./,c=>c==="N"?"O":"N"),
    d=>d.rows[5].results.long.residue.ns[1]=0,d=>d.rows[4].results.steady.native.ns.pop(),
    d=>d.rows[1].results.short.phase.ns[1]=2**54,d=>d.rows[6].results.changed.invariant.ns.fill(1),
    d=>d.scores["shared.paid.phase"][0]*=1.01,d=>d.scores["all.steady.native"][1]++,
    d=>d.scores["linked.changed.residue"][2].push(1)
  ];
  const faults=[
    y=>y.state.t++,y=>y.state.parts[0].q++,y=>y.state.parts[0].age++,y=>y.state.parts[0].x[0]^=1,
    y=>y.state.parts[0].rounds++,y=>y.state.parts[0].pulses++,y=>y.state.counts[0]++,y=>y.state.calls++,
    y=>y.state.clocks++,y=>y.hit={},y=>y.work.cuts++,y=>y.work.skipped++,y=>y.work.route="cached",
    y=>y.work.route="prefix",(_,s)=>s.t++
  ];
  const {spec}=draw("pair",0),q=reference(spec,change(spec,2,true),233);
  const answer=S.compile(spec).native(structuredClone(q.origin),q.t);
  for(const method of methods)inspect(method,q,q.origin,answer);
  for(const changeAnswer of faults){
    const y=structuredClone(answer),s=structuredClone(q.origin);
    changeAnswer(y,s);
    assert.throws(()=>inspect("invariant",q,s,y),assert.AssertionError);
  }
  const routes=[["residue","sparse"],["phase","trajectory"],["invariant","phase"],["native","orbit"]];
  for(const [k,route] of routes){
    const y=structuredClone(answer);
    y.work.route=route;
    assert.throws(()=>inspect(k,q,q.origin,y),assert.AssertionError);
  }
  let first;
  const seen=new Set();
  for(const path of process.argv.slice(4)){
    const data=JSON.parse(fs.readFileSync(path,"utf8"));
    validate(data);
    first??=data.host;
    assert.deepEqual(data.host,first);
    assert(!seen.has(hash(data.rows)));
    seen.add(hash(data.rows));
    for(const edit of edits){
      const copy=structuredClone(data);
      edit(copy);
      assert.throws(()=>validate(copy),assert.AssertionError);
    }
  }
  console.log(encode({ledgers:seen.size,graphs:rows.length,checked,answerFaults:faults.length+routes.length,ledgerFaultsEach:edits.length}));
}
