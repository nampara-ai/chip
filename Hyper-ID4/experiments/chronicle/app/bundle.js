"use strict";
const fs=require("node:fs");
const path=require("node:path");
const read=name=>fs.readFileSync(path.join(__dirname,name),"utf8");
const page=read("index.html").replace('<link rel="stylesheet" href="factory.css">',()=>"<style>"+read("factory.css")+"</style>")
  .replace(/<script src="([^"]+)"><\/script>/g,(_,source)=>"<script>"+read(source)+"</script>");
if(!process.argv[2])throw Error("Specify an output HTML path");
if(page.includes("script src=")||page.includes('rel="stylesheet"'))throw Error("unbundled asset");
fs.writeFileSync(process.argv[2],page);
