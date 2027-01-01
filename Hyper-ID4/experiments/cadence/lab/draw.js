"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const {execFileSync}=require("node:child_process");
const seed=fs.readFileSync("evidence/SEED","utf8").trim();
assert(/^[0-9a-f]{32}$/.test(seed));
const data={seed};
for(const [name,n] of Object.entries({oracle:512,bulk:128,solo:128,rotate:16000,sparse:4096})){
  const line=execFileSync(process.execPath,["tests/"+name+".js",seed,String(n)],{encoding:"utf8",stdio:["ignore","pipe","inherit"]});
  data[name]=JSON.parse(line);
}
if(process.argv[2]==="check"){
  assert.deepEqual(data,JSON.parse(fs.readFileSync("evidence/blind.json","utf8")));
  console.log("replayed "+seed);
}else console.log(JSON.stringify(data));
