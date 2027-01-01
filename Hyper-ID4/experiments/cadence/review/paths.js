"use strict";
const assert=require("node:assert/strict");
const {make}=require("../lab/race.js");
const Cadence=require("../web/cadence.js");
const {seed,rows}=require("../evidence/race.json");
const totals={};
for(let i=0;i<32;i++){
  const row=rows[5+i],{spec,panels}=make(seed,i),p=Cadence.create(spec);
  for(const [kind,batches] of Object.entries(panels)){
    const out=totals[kind]??={queries:0,blocks:0,windows:0,repeatedCellTicks:0n,bulk:0,solo:0,rotation:0,sparse:0};
    const tally={queries:0,hits:0,calls:0n,clocks:0n,blocks:0};
    for(let t=1;t<=10;t++)for(const {state,commands} of batches[kind==="repeat"?0:t]){
      let s=state;
      for(const c of commands){
        if(c.edit)s=p.edit(s,c.edit);
        const x=p.advance(s,c.dt,c.watch);
        s=x.state;
        tally.queries++;tally.hits+=Number(!!x.hit);
        for(const f of ["calls","clocks","blocks"])tally[f]+=x.work[f];
        out.queries++;
        for(const k of Object.keys(out))if(k!=="queries")out[k]+=x.work[k];
      }
    }
    const stored=row.work[kind];
    for(const k of Object.keys(tally))assert.equal(String(tally[k]),String(k==="blocks"?stored.blocks[1]:stored[k]));
  }
}
console.log(JSON.stringify(totals,(_,v)=>typeof v==="bigint"?String(v):v));
