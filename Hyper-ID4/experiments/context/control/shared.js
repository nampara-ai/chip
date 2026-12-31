"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),{createRequire}=require("node:module");
const {spawnSync}=require("node:child_process");
const {hash}=require("../bench/traces.js"),raw=require("../adaptive/race/ledger.json");
const trial=require.resolve("../adaptive/race/trial.js");
function experiment(){
  const engine=require("../web/context.js"),selector=require("../web/policy.js"),prior=selector.create;
  const alternate=require("../adaptive/model.js").create;
  function bind(factory){
    return {compile(...args){
      selector.create=factory;
      try{return engine.compile(...args)}finally{selector.create=prior}
    }};
  }
  const current=bind(prior),changed=bind(alternate);
  const req=createRequire(trial);
  const load=name=>name==="../engine.js"?changed:name==="../../web/context.js"?current:req(name);
  const code=fs.readFileSync(trial,"utf8");
  const end="console.log(JSON.stringify(run()));";
  assert.equal(code.split(end).length,2);
  return new Function("require","__dirname",code.replace(end,"return {design,plan,report,replay};"))(load,path.dirname(trial));
}
const seed=fs.readFileSync(path.join(path.dirname(trial),"SEEDS"),"utf8").trim();
function restore(run){
  const data=structuredClone(raw.data);
  data.host=run.host;
  assert.equal(run.offsets.length,data.rows.length);
  data.rows.forEach((r,i)=>r.ns=run.offsets[i]);
  assert.equal(hash(data),run.digest);
  return {data,hash:run.digest};
}
function collect(){
  const t=experiment(),ledger=t.plan(t.design(seed,false),seed,true),{data}=ledger;
  const run={host:data.host,offsets:data.rows.map(r=>r.ns),digest:ledger.hash};
  assert.deepEqual(ledger,restore(run));
  return run;
}
function report(runs){
  assert.equal(runs.length,3);
  const t=experiment(),sets=t.design(seed,false);
  const answers=t.replay(sets,seed,raw);
  assert.deepEqual(answers,require("../adaptive/race/replay.json"));
  return runs.map(r=>{
    const {overall,same,changed,mutations,records,calls}=t.report(sets,seed,restore(r));
    return {overall,same,changed,mutations,records,calls};
  });
}
const mode=process.argv[2];
if(mode==="collect"){
  const runs=[];
  for(let i=0;i<3;i++){
    const a=spawnSync(process.execPath,[__filename,"one"],{encoding:"utf8",maxBuffer:8*1024*1024});
    assert.equal(a.status,0,a.stderr);
    runs.push(JSON.parse(a.stdout));
  }
  console.log(JSON.stringify(runs));
}else if(mode==="one")console.log(JSON.stringify(collect()));
else if(mode==="check")console.log(JSON.stringify(report(require("./records.json"))));
else throw Error("mode");
