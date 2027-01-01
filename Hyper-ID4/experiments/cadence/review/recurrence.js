"use strict";
const assert=require("node:assert/strict");
const {seed,rows}=require("../evidence/race.json");
const {make}=require("../lab/race.js");
const Cadence=require("../web/cadence.js");
const Chronicle=require("../../chronicle/app/factory.js");
const schedules=[];
for(let i=0;i<32;i++){
  const {spec,panels}=make(seed,i);
  const c=Cadence.create(spec),h=Chronicle.create(spec);
  const data={id:i,cadence:0,chronicle:0,ticks:0,ratio:rows[5+i].summary.varied[2]};
  for(const batch of panels.varied.slice(1))for(const task of batch){
    let s=task.state;
    for(const cmd of task.commands){
      if(cmd.edit)s=c.edit(s,cmd.edit);
      const a=c.advance(s,cmd.dt),b=h.advance(s,cmd.dt);
      assert.deepEqual(a.state,b.state);
      data.cadence+=Number(a.work.repeatedCellTicks);
      data.chronicle+=Number(b.work.repeatedCellTicks);
      data.ticks+=Number(cmd.dt);
      s=a.state;
    }
  }
  schedules.push(data);
}
const subset=schedules.filter(s=>s.cadence===0&&s.chronicle===0);
console.log(JSON.stringify({schedules,count:subset.length,wins:subset.filter(s=>s.ratio>1).length,
  geomean:Math.exp(subset.reduce((a,s)=>a+Math.log(s.ratio),0)/subset.length)}));
