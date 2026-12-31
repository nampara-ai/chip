"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {createRequire}=require("node:module");
const {isDeepStrictEqual}=require("node:util");
const {chain}=require("./graph.js");
const {program,oracle,clean}=require("./span.js");
const file=require.resolve("../web/weave.js"),src=fs.readFileSync(file,"utf8");
function build(from,to){
  assert.equal(src.split(from).length,2,from);
  const mod={exports:{}};
  new Function("module","require",src.replace(from,to))(mod,createRequire(file));
  return mod.exports;
}
const big=(1n<<365n)+11n;
function run(api){
  const records=[];
  for(const pub of [true,false]){
    const b=chain(pub);
    const p=api.compile(b.devices,b.wires,"weave",{roots:6,slots:12});
    for(const n of [255,254,253,252,251,250,249,245]){
      const a=p.runBig(b.seed(n),big);
      const v=p.info();
      records.push({...clean(a),evicted:a.work.evicted,graph:v.graph,hops:a.work.hops,slots:v.retained});
    }
  }
  const b=program(13),p=api.compile(b.devices,b.wires,"weave");
  p.measureBig([b.seed(0,0)],big);
  const s=b.seed(2,3);
  const x=p.measureBig([s],big);
  const meta=p.info(),at=3n*b.L-3n;
  records.push({...clean(x),join:meta.join,shared:x.work.reusedClocks});
  for(const n of [at-1n,at,at+1n]){
    const q=p.measureBig([s],n);
    records.push({...clean(q),shared:q.work.shared});
  }
  return records;
}
const good=run(require(file));
const w=program(13);
const ref=oracle(w,w.seed(2,3));
assert.deepEqual(good[16].join.source,ref.charge(3n*w.L-3n));
assert.deepEqual(run(build("if(equal(back))","if(equal(back)===true)")),good);
const edits=[
  ["shorten","if(equal(back))lo=back","if(false&&equal(back))lo=back"],
  ["private-at-deadline","target>cursor.end[weight]","target>=cursor.end[weight]"],
  ["copy-history","r.counts[j]+=end.counts[j]-at.counts[j]","r.counts[j]+=end.counts[j]"],
  ["missing-first-hop","r.counts[j]+=end.counts[j]-at.counts[j]","if(k)r.counts[j]+=end.counts[j]-at.counts[j]"],
  ["merge-depth","path.depth=donor.depth+1","path.depth=1"],
  ["pin-count","donor.pins++","donor.pins+=0"],
  ["ancestors","if(!p.pins&&","if(true&&"],
  ["charge-root","used-=1+victim.extensions","used-=2+victim.extensions"],
  ["reused-prefix","r.elapsed-path.end.clocks","r.elapsed"],
  ["wrong-sign","r.rounds+=end.rounds-at.rounds","r.rounds+=round?end.rounds-at.rounds:-end.rounds+at.rounds"]
];
const results=[];
for(const [label,from,to] of edits){
  const bad=run(build(from,to));
  const j=bad.findIndex((r,i)=>!isDeepStrictEqual(r,good[i]));
  assert(j>=0,label);
  results.push({label,j,fields:Object.keys(good[j]).filter(k=>!isDeepStrictEqual(bad[j][k],good[j][k]))});
}
assert.throws(()=>run(build("a.states[0])===signature(b.states[0])","a.states[0])===signature(a.states[0])")),/bad crossing/);
assert.throws(()=>run(build("r.elapsed+=end.clocks-at.clocks","r.elapsed+=at.clocks-end.clocks")),/incomplete answer/);
console.log(JSON.stringify({controls:good.length,results,rejections:2},null,2));
