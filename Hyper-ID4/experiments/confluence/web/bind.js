"use strict";
const fs=require("node:fs");
const base=fs.readFileSync(__dirname+"/../../quotient/web/quotient.js","utf8");
const cut="  const signature=";
if(base.split(cut).length!==2)throw Error("stage binding");
let src=base.slice(0,base.indexOf(cut));
for(const [a,b] of [
  ["const Quotient=","const Stages="],
  ['require("./stream.js")','require("../../quotient/web/stream.js")'],
  ['method:"quotient"','method:"confluence"']
]){
  if(src.split(a).length!==2)throw Error("stage symbol");
  src=src.replace(a,b);
}
process.stdout.write(src+'  return {previous,direct,stream,chooser,maxClock,maxRounds,Refusal,reject,range,records,one,prepare,tables,diagram,interact};\n})();\nif(typeof module!=="undefined")module.exports=Stages;\n');
