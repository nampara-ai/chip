"use strict";
const {image}=require("./export.js");
const Railway=require("../../dispatch/web/model.js");
const d=require("../../dispatch/tests/yard.js").direct();
for(const [name,view,whole] of [["separate","quiet",false],["combined","quiet",true],
  ["junctions","switches",false],["publicly","all",false]]){
  const {devices,wires}=Railway.board(d.next,d.open,view);
  console.log(image(name,devices,wires,Railway.initial(),whole));
}
