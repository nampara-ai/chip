"use strict";
const fs=require("node:fs");
const path=require("node:path");

function bundle(){
  const read=key=>fs.readFileSync(path.resolve(__dirname,key),"utf8");
  const page=read("index.html")
    .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,key)=>"<style>"+read(key)+"</style>")
    .replace(/<script src="([^"]+)"><\/script>/g,(_,key)=>"<script>"+read(key)+"</script>");
  if(page.includes("script src=")||page.includes('rel="stylesheet"'))throw Error("Missing inline asset");
  return page;
}

if(!process.argv[2])throw Error("Usage: node app/bundle.js output.html");
fs.writeFileSync(process.argv[2],bundle());
