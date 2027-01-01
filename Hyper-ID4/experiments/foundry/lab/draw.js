"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const seed=Number(fs.readFileSync("evidence/SEED","utf8").trim());
assert(Number.isInteger(seed)&&seed>=0&&seed<2**32);
const result={
  seed,
  discovery:require("../tests/discovery.js").campaign(seed,128),
  native:require("../tests/native.js").campaign((seed+1)>>>0,96),
  factory:require("../tests/factory.js").campaign((seed+2)>>>0,192)
};
if(process.argv[2]==="check")assert.deepEqual(result,JSON.parse(fs.readFileSync("evidence/blind.json","utf8")));
console.log(JSON.stringify(result));
