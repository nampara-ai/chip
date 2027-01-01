"use strict";
const fs=require("node:fs");
function binding(){
  const inputs=["./costs.js","../../foundry/web/cell.js","../../continuity/web/scalar.js","./library.js"];
  return Buffer.concat(inputs.flatMap(file=>{
    const bytes=fs.readFileSync(require.resolve(file));
    const size=Buffer.alloc(4);
    size.writeUInt32LE(bytes.length);
    return [size,bytes];
  }));
}
function compile(){
  const {encode,costs}=require("./costs.js");
  const table=encode(costs());
  const emit=(name,data)=>"static const uint8_t "+name+"[]={"+data.join(",")+"};\n";
  return emit("source",binding())+emit("verified",table);
}
function load(){
  const body=binding();
  const kernel=require("../../../build/cadence/cadence.node")(body);
  const [signal,dispatch,selected,admit,edge,adjust,flux]=body;
  const summary=Array.from({length:16},(_,i)=>Object.freeze(Array.from(body.subarray(7+16*i,23+16*i))));
  const cost=Object.freeze({signal,dispatch,selected,admit,edge,adjust,flux,summary:Object.freeze(summary)});
  return {cost,kernel};
}
module.exports={binding,load};
if(require.main===module)fs.writeFileSync(process.argv[2],compile());
