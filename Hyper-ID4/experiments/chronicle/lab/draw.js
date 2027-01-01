"use strict";
const {execFileSync}=require("node:child_process");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {campaign}=require("../tests/laws.js");
const fabric=require("../tests/fabric.js");
const connect=require("../tests/connect.js");
const path=require("node:path");
const read=name=>fs.readFileSync(path.join("evidence",name),"utf8");
const seed=Number(read("SEED").trim());
assert(Number.isInteger(seed)&&seed>=0&&seed<2**32);
const factory=JSON.parse(execFileSync(process.execPath,["tests/factory.js",String((seed+3)>>>0)]));
const result={laws:campaign(seed,128,true),fabric:fabric.campaign((seed+1)>>>0,128),
  connected:connect.campaign((seed+2)>>>0,32,true),factory};
if(process.argv[2]==="check"){
  assert.deepEqual(result,JSON.parse(read("blind.json")));
  console.log(JSON.stringify({...result,laws:result.laws.totals}));
}else console.log(JSON.stringify(result));
