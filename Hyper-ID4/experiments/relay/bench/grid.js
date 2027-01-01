"use strict";
const {example,grid}=require("../../context/train/fit.js");
const rows=grid().map(spec=>example(...spec).devices[0].rom);
console.log(JSON.stringify(rows));
