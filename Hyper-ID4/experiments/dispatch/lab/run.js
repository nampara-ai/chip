"use strict";
const fs = require("node:fs");
const {compile} = require("../web/compiler.js");

const show = item => JSON.stringify(item, (_, value) => typeof value === "bigint" ? String(value) : value);

function verifyUnchanged(item, original) {
  if (show(item) !== original) throw Error("mutated input");
}

function run(spec) {
  for (const device of spec.devices) device.publish=BigInt(device.publish);
  for (const wire of spec.wires) wire.trigger=BigInt(wire.trigger);
  const original=show(spec);
  const reports={};
  for (const mode of spec.modes) {
    const program=compile(spec.devices,spec.wires,mode);
    if(spec.groups && program.info().groups!==spec.groups)throw Error("component count");
    const results=[];
    for (const query of spec.queries) {
      const {states,hits,elapsed,counts,work}=program.run(query.states,query.limit);
      if (!Array.from(hits).every(x => typeof x==="bigint")) throw Error("hit mask type");
      if (query.preflight && !(work.folded>0)) throw Error("fold preflight failed");
      const {mode:chosen,steps,folded,replays}=work;
      results.push({
        states: Array.from(states, ({pc,regs,flags,ram}) => ({pc,regs,flags,ram:Array.from(ram)})),
        hits: Array.from(hits,String), elapsed, counts:Array.from(counts),
        chosen,steps,folded,replays
      });
    }
    if(spec.groups && mode==="auto"){
      const counts=program.info().attempts;
      if(!counts.dense || !counts.sparse)throw Error("selector path coverage");
    }
    verifyUnchanged(spec,original);
    reports[mode]=results;
  }
  return reports;
}

const cases=JSON.parse(fs.readFileSync(0,"utf8"));
process.stdout.write(JSON.stringify(cases.map(run)));
