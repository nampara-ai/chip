"use strict";
const fs=require("node:fs");
const path=require("node:path");
const {cases,build}=require("../../weighted/nonlinear/cases.js");
const read=file=>fs.readFileSync(path.join(__dirname,file),"utf8");
const data=JSON.stringify(cases.map(build),(k,v)=>typeof v==="bigint"?String(v)+"n":v);
const input="const Fixtures=JSON.parse("+JSON.stringify(data)+",(k,v)=>typeof v==='string'&&v.endsWith('n')?BigInt(v.slice(0,-1)):v);";
const blocks=["../../dispatch/web/compiler.js","../../projection/web/projection.js","../../weighted/web/costs.js","../../weighted/web/weighted.js","../web/cascade.js","reference.js"].map(read);
blocks.push(input,read("view.js"));
if(blocks.some(s=>s.toLowerCase().includes("</script")))throw Error("script closing tag");
const html=read("template.html").replace("@@STYLE@@",()=>read("style.css"))
  .replace("@@SCRIPTS@@",()=>blocks.map(s=>"<script>\n"+s+"\n</script>").join("\n"));
const output=process.argv[2],temporary=output+"."+process.pid;
fs.writeFileSync(temporary,html);
fs.renameSync(temporary,output);
