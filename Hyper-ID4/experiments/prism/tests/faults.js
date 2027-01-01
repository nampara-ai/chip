"use strict";
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {createRequire}=require("node:module");
const {run:boundaries}=require("./boundaries.js");
const {run:scale}=require("./scale.js");
function variant(change){
  const cache=new Map();
  let applied=0;
  function tree(name){
    if(cache.has(name))return cache.get(name);
    const path=require.resolve("../web/"+name),local=createRequire(path);
    let code=readFileSync(path,"utf8");
    if(name===change[0]){
      assert.equal(code.split(change[1]).length,2);
      code=code.replace(change[1],()=>change[2]);
      applied++;
    }
    const m={exports:{}};
    const link=id=>id.startsWith("./")?tree(id.slice(2)):local(id);
    new Function("module","require",code)(m,link);
    cache.set(name,m.exports);
    return m.exports;
  }
  const api=tree("prism.js");
  assert.equal(applied,1);
  return api;
}
const faults=[
  ["orbits.js","power(g.basis,z,r)","z"],
  ["orbits.js","power(g.basis,offset,n)","0n"],
  ["orbits.js","j<count","j+1<count"],
  ["orbits.js","x&passive)|advance","0n)|advance"],
  ["prism.js","Number(delta&255n)","0"],
  ["return.js","s.counts[j],active","s.counts[j],0"],
  ["return.js","plus(s.cost,1)","plus(s.cost,leaf(2))"],
  ["orbits.js","pos.laps*t.gain","(pos.laps+1n)*t.gain",scale],
  ["orbits.js","if(cost(m)<=budget)","if(cost(m)<budget)",scale],
  ["orbits.js","const count=n<BigInt(delay)","const count=n<BigInt(delay)"]
];
let caught=0;
for(const [i,f] of faults.entries()){
  const api=variant(f),run=f[3]||boundaries;
  if(f[1]===f[2]){run(api);continue}
  let mismatch=false;
  try{run(api)}
  catch(e){
    if(e.code!=="ERR_ASSERTION"&&!(["clock overshoot","incorrect stop"].includes(e.message)))throw e;
    mismatch=true;
  }
  assert(mismatch,"surviving edit "+i);
  caught++;
}
console.log(JSON.stringify({caught,unchanged:faults.length-caught}));
