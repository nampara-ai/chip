"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {createRequire}=require("node:module");
const {play}=require("./decisions.js");
function modified(file,from,to){
  function load(name){
    const path=require.resolve("../web/"+name+".js"),mod={exports:{}};
    const real=createRequire(path);
    let src=fs.readFileSync(path,"utf8");
    if(name===file){
      assert.equal(src.split(from).length,2);
      src=src.replace(from,to);
    }
    new Function("module","require",src)(mod,p=>p.startsWith("./")?load(p.slice(2,-3)):real(p));
    return mod.exports;
  }
  return load("steward");
}
const base=play(require("../web/steward.js"));
assert.deepEqual(play(modified("graph","freq(path)===1","1===freq(path)")),base);
const edits=[
  ["steward","q.states[0].ram[i]=s.ram[i]","q.states[0].ram[i]=0"],
  ["steward","!owned.has(i)","!owned.has(i)||i===0"],
  ["graph","if(path.link)path.link.donor.pins--","if(false)path.link.donor.pins--"],
  ["graph","if(p.link)p.link.donor.pins--","if(false)p.link.donor.pins--"],
  ["graph","Number(!!old&&!kept)","0"],
  ["graph","freq(p)<freq(v)","freq(p)>freq(v)"],
  ["graph","loss>Math.max","false&&loss>Math.max"],
  ["graph","wait=backoff","wait=0"],
  ["graph","4*cfg.roots","2*cfg.roots"],
  ["paths","r.elapsed+=end.clocks-at.clocks","r.elapsed+=end.clocks+at.clocks"],
  ["paths","r.counts[j]+=end.counts[j]-at.counts[j]","r.counts[j]+=0n"],
  ["paths","if(key!==signature(at.state))continue","if(true)continue"]
];
for(const edit of edits){
  const alt=modified(...edit);
  let caught=false;
  try{assert.deepEqual(play(alt),base)}
  catch(e){if(!(e instanceof assert.AssertionError))throw e;caught=true}
  assert(caught,edit[1]);
}
console.log(JSON.stringify({caught:edits.length,equivalent:1}));
