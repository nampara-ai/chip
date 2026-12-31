"use strict";
const fs=require("node:fs");
const path=require("node:path");
const read=name=>fs.readFileSync(path.join(__dirname,name),"utf8");
const scripts=["../../dispatch/web/compiler.js","../../projection/web/projection.js","../../weighted/web/costs.js",
  "../../weighted/web/weighted.js","../../cascade/web/cascade.js","../web/feedback.js","control.js","view.js"].map(read);
if(scripts.some(s=>s.toLowerCase().includes("</script")))throw Error("embedded script");
const html=read("page.html").replace("@@STYLE@@",()=>read("style.css")).replace("@@CODE@@",()=>scripts.map(s=>"<script>\n"+s+"\n</script>").join("\n"));
const dest=process.argv[2],scratch=dest+"."+process.pid;
fs.writeFileSync(scratch,html);
fs.renameSync(scratch,dest);
