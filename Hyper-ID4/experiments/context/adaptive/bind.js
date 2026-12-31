"use strict";
const fs=require("node:fs");
let src=fs.readFileSync(__dirname+"/../web/context.js","utf8");
for(const name of ["Rank","Policy"]){
  const file=name.toLowerCase()+".js";
  const from='require("./'+file+'"):'+name;
  if(src.split(from).length!==2)throw Error("unexpected binding");
  src=src.replace(from,name==="Rank"?'require("../web/rank.js"):Rank':'require("./model.js"):Predictor');
}
process.stdout.write(src);
