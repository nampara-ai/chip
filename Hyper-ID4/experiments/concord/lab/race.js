"use strict";
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {resolve}=require("node:path");
const {spawnSync}=require("node:child_process");
const {createHash}=require("node:crypto");
const [mode,seed,...files]=process.argv.slice(2);
if(mode==="--help"){
  console.log("node lab/race.js run KEY\nnode lab/race.js check KEY FILE1 FILE2 FILE3\nKEY is 32 lowercase hex characters. Pin run to one CPU and set OMP_NUM_THREADS=1.");
  process.exit(0);
}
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
  const C=require("../../concord/web/concord.js");
  const refs=["phase","invariant","native"];
  const methods=[...refs,"concord"];
  const metrics=Object.fromEntries(refs.map(k=>[k,[[k],"concord"]]));
  const codes={native:"N",orbit:"O",anchor:"A",feedback:"F",mosaic:"M",hierarchy:"H",phase:"X",trajectory:"T",sparse:"S",clockwork:"W",paired:"D",kernel:"K",concord:"Q"};
  let checked=0;
  function start(spec,k,uses){
    const p=(k==="concord"?C:k==="invariant"?I:k==="phase"?P:S).compile(spec);
    return k==="native"?{advance:p.native}:p.session({uses,reuse:false});
  }
  function inspect(k,q,input,y){
    assert.deepEqual(input,q.origin);
    assert.deepEqual(y.state,q.answer);
    assert.equal(y.hit,null);
    const route=y.work.route;
    assert(typeof route==="string"&&Object.hasOwn(codes,route));
    if(k!=="phase")assert.notEqual(route,"phase");
    if(k!=="concord")assert(!["clockwork","paired","kernel","concord"].includes(route));
    if(k!=="invariant"&&k!=="concord")assert(!["sparse","trajectory"].includes(route));
    if(k==="native")assert.equal(route,"native");
    if(route==="native"){
      assert.equal(y.work.cuts,q.cuts);
      assert.equal(y.work.skipped,0n);
    }
    return codes[route];
  }
  const order=n=>[0,1,3,2].map(x=>methods[(x+n)%methods.length]);
  const pairs=methods.flatMap(a=>methods.filter(b=>b!==a).map(b=>a+"/"+b));
  const arrangements=range(methods.length,order);
  for(const pair of pairs)assert.equal(arrangements.flatMap(v=>v.slice(1).map((k,i)=>v[i]+"/"+k)).filter(x=>x===pair).length,1);
  for(let i=0;i<4;i++)assert.equal(new Set(arrangements.map(v=>v[i])).size,4);
  function measure(spec,block,jobs,index){
    const steady=block==="steady",plans={},out={},warm={};
    for(const k of order(index)){
      out[k]={ns:[],trace:""};
      if(steady)plans[k]=start(spec,k,jobs.length);
    }
    const rounds=running||steady?trials:1;
    for(let r=-1;r<rounds;r++)for(const k of order(index+r+1)){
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
  const archiveText=fs.readFileSync("../../invariant/evidence/selection1.json","utf8");
  assert.equal(createHash("sha256").update(archiveText).digest("hex"),"47d4f427a292f9c40333e12f88b8df5cc874af4ba75e673a0e621860c03b9a8f");
  const archive=JSON.parse(archiveText);
  function paid(table){
    return table.flatMap(({facts,results},j)=>shared.includes(facts.group)?
      blocks.slice(0,3).map((b,i)=>({id:blocks.length*j+i,result:results[b]})):[]);
  }
  const ids=paid(archive.rows).filter(({result})=>median(result.invariant.ns)>median(result.phase.ns)).map(x=>x.id);
  assert.equal(ids.length,24);
  assert.deepEqual(ids,archive.scores["shared.paid.phase"][2]);
  if(archive.seed===seed)assert.deepEqual(rows.map(x=>x.facts),archive.rows.map(x=>x.facts));
  function recover(table){
    if(seed!==archive.seed)return null;
    const result={};
    for(const panel of ["losses","others"]){
      const cohort=paid(table).filter(({id})=>ids.includes(id)===(panel==="losses"));
      const record=result[panel]={ids:cohort.map(x=>x.id)};
      for(const k of ["invariant","concord"]){
        const ratios=cohort.map(({result})=>median(result.phase.ns)/median(result[k].ns));
        const geo=Math.exp(ratios.reduce((s,x)=>s+Math.log(x),0)/ratios.length);
        record[k]={ratio:Number(geo.toPrecision(12)),wins:[],ties:[],losses:[]};
        for(const [i,q] of ratios.entries())record[k][q>1?"wins":q===1?"ties":"losses"].push(cohort[i].id);
      }
    }
    return result;
  }
  function validate(data){
    const fields=(o,keys)=>assert.deepEqual(Object.keys(o).sort(),keys.slice().sort());
    fields(data,["seed","host","rows","scores","recovery"]);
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
    assert.deepEqual(data.recovery,recover(data.rows));
  }
  if(running){
    const data={seed,host,rows,scores:summarize(rows),recovery:recover(rows)};
    validate(data);
    console.log(encode(data));
    return;
  }
  const edits=[
    d=>d.seed+="a",d=>d.host.threads="2",d=>d.host.affinity="0-3",d=>d.rows.pop(),d=>d.rows.reverse(),
    d=>d.rows[0].facts.digest="",d=>d.rows[19].facts.program="",d=>d.rows[8].facts.cuts[1]++,
    d=>d.rows[4].facts.deadlines.reverse(),d=>delete d.rows[1].results.long.concord,
    d=>d.rows[5].results.changed.invariant.trace="CCCC",d=>d.rows[15].results.steady.invariant.trace="PPPPPP",
    d=>d.rows[3].results.short.phase.trace="TTTT",d=>d.rows[1].results.long.native.trace="AAAA",
    d=>d.rows[14].results.long.invariant.trace=d.rows[14].results.long.invariant.trace.replace(/^./,c=>c==="N"?"O":"N"),
    d=>d.rows[5].results.long.concord.ns[1]=0,d=>d.rows[4].results.steady.native.ns.pop(),
    d=>d.rows[1].results.short.phase.ns[1]=2**54,d=>d.rows[6].results.changed.invariant.ns.fill(1),
    d=>d.scores["shared.paid.phase"][0]*=1.01,d=>d.scores["all.steady.native"][1]++,
    d=>d.scores["linked.changed.invariant"][2].push(1),
    d=>d.rows[2].results.short.concord.trace="PPPP",
    d=>d.rows[7].results.long.concord.ns.fill(2),
    d=>d.recovery?d.recovery.losses.ids.pop():d.recovery={}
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
    assert.throws(()=>inspect("concord",q,s,y),assert.AssertionError);
  }
  const routes=[["phase","sparse"],["phase","trajectory"],["invariant","phase"],["invariant","kernel"],["native","orbit"],["concord","phase"]];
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
  console.log(encode({ledgers:seen.size,graphs:rows.length,checked,historical:archive.seed===seed,answerFaults:faults.length+routes.length,ledgerFaultsEach:edits.length}));
}
