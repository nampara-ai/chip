"use strict";
const fs=require("node:fs"),assert=require("node:assert/strict"),crypto=require("node:crypto");
const {execFileSync}=require("node:child_process");
const {grid,example}=require("../train/fit.js");
function images(script){
  return JSON.parse(execFileSync("python3",["-B",script],{maxBuffer:4*1024*1024})).boards.map(o=>o.board.devices[0].rom);
}
const primary=images("native/inputs.py");
const earlier=images("../feedback/native/inputs.py");
const timing=ledger=>ledger.data.stimuli.filter(o=>!o.known&&o.track!=="long").map(o=>o.b.devices[0].rom);
const paired=timing(require("../bench/ledger.json"));
const all=new Set();
const add=rom=>{
  assert.equal(rom.length,256);
  const key=Buffer.from(rom).toString("hex");
  assert(!all.has(key),"repeated ROM image");
  all.add(key);
};
earlier.forEach(add);
const training=new Set(grid().map(x=>Buffer.from(example(...x).devices[0].rom).toString("hex")));
for(const hex of training)add(Buffer.from(hex,"hex"));
const families=[primary,paired];
if(process.argv[2])families.push(timing(JSON.parse(fs.readFileSync(process.argv[2]))));
assert.deepEqual(families.map(a=>a.length),process.argv[2]?[68,24,72]:[68,24]);
const heldOut=families.flat();
heldOut.forEach(add);
const digest=crypto.createHash("sha256").update(Buffer.concat(heldOut.map(a=>Buffer.from(a)).sort(Buffer.compare))).digest("hex");
console.log(JSON.stringify({earlier:earlier.length,calibration:training.size,heldOut:heldOut.length,digest}));
