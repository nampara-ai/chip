"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const {board,start,legacy,jobs}=JSON.parse(fs.readFileSync(0,"utf8"));
const engine=legacy?require("../../prism/web/prism.js"):require("../web/continuity.js");
const {devices,wires}=board;
for(const d of devices)d.publish=BigInt(d.publish);
for(const w of wires)w.trigger=BigInt(w.trigger);
const plain=s=>JSON.parse(JSON.stringify(s));
const make=()=>engine.compile(devices,wires);
const parent=make();
function call(plan,s,method,t){
  const saved=plain(s);
  const type=method==="run"?"number":"bigint";
  const n=method==="run"?Number(t):BigInt(t);
  let q;
  try{q=plan[method]([s],n)}
  catch(e){
    if(legacy&&e instanceof engine.Refusal)return {refusal:e.message};
    throw e;
  }finally{assert.deepEqual(s,saved)}
  const {states,counts,hits,elapsed,work:w}=q;
  if(!legacy){
    assert.equal(q.complete,true);
    assert.equal(q.status,hits[0]?"published":"deadline");
    assert.equal(w.steps+w.folded,elapsed);
    for(const v of [w.steps,w.folded])assert(typeof v===type&&v>=0);
    for(const v of [w.rounds,w.partial])assert(v===null||typeof v===type&&v>=0);
    assert.equal(w.rounds===null,w.partial===null);
  }
  assert.equal(hits.length,1);
  assert.equal(typeof hits[0],"bigint");
  assert(elapsed===n||hits[0]!==0n);
  for(const v of [elapsed,...counts])assert(typeof v===type&&v>=0);
  return {states,elapsed:String(elapsed),counts:counts.map(String),hits:hits.map(String),
    mode:w.mode,...legacy?{}:{rounds:w.rounds===null?null:String(w.rounds),partial:w.partial===null?null:String(w.partial)}};
}
const direct=call(parent,start,"runBig",1n<<64n);
const answers=jobs.map(({i,edit,targets,fresh})=>{
  const cut=call(parent,start,"runBig",i);
  assert(!cut.refusal&&cut.hits[0]==="0");
  const s=plain(cut.states[0]);
  for(const [field,index,mask] of edit){
    if(field==="ram")s.ram[index]^=mask;
    else s[field]^=mask;
  }
  const rows=targets.map(([method,t])=>{
    const warm=call(parent,s,method,t);
    return !fresh?[warm]:[warm,call(make(),plain(s),method,t)];
  });
  return {cut,s,rows};
});
process.stdout.write(JSON.stringify({direct,answers}));
