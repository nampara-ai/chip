"use strict";
const fs=require("node:fs");
const src=fs.readFileSync(__dirname+"/../../quotient/bench/race.js","utf8");
const text=src.replaceAll("Quotient","Confluence").replaceAll("quotient","confluence")
  .replace('__dirname+"/inputs.py"','__dirname+"/../../quotient/bench/inputs.py"')
  .replace('  return cases;', '  const shared=cases.filter(g=>g.family!=="control");\n  assert.equal(shared.length,16);\n  return shared;');
process.stdout.write(text);
