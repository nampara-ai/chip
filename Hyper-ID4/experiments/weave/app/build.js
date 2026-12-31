"use strict";
const fs=require("node:fs"),path=require("node:path");
const read=name=>fs.readFileSync(path.join(__dirname,name),"utf8");
const scripts=["../../dispatch/web/compiler.js","../../projection/web/projection.js","../../weighted/web/costs.js",
  "../../weighted/web/weighted.js","../../cascade/web/cascade.js","../../feedback/web/feedback.js",
  "../../context/web/prices.js","../../context/web/policy.js","../../context/web/rank.js","../../context/web/context.js",
  "../../quotient/web/stream.js","../../quotient/web/quotient.js","../../confluence/web/stages.js","../../confluence/web/confluence.js",
  "../web/weave.js","model.js","view.js"].map(read);
if(scripts.some(s=>s.toLowerCase().includes("</script")))throw Error("embedded script");
const html=read("page.html").replace("@@STYLE@@",()=>read("style.css"))
  .replace("@@CODE@@",()=>scripts.map(s=>"<script>\n"+s+"\n</script>").join("\n"));
fs.writeFileSync(process.argv[2],html);
