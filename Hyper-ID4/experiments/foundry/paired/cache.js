"use strict";
const {generator}=require("../lab/discovery.js");
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const F=require("../web/foundry.js");
const C=require("../../chronicle/web/chronicle.js");
const race=require("../evidence/race.json");
function count(row,profiles){
  const {index,source,s}=row;
  const a=(index===null?C:F).build(source);
  const p=F.compile(a.devices,[],a.proof,{profiles});
  const slots=source.controls??[source.control],answers=[];
  let evicted=0,matrices=0;
  for(const name of ["variable","churn","churn"]){
    const r=generator(race.seed+name,index??-1);
    evicted=p.info().evictions;matrices=0;
    for(let i=0;i<race.batch;i++){
      const ram=s[0].ram.map((x,j)=>slots.includes(j)?x:r(16));
      if(name==="churn")ram[slots[0]]=(ram[slots[0]]+i)&15;
      const y=p.run([{...s[0],ram}],race.deadline-r(500000000));
      matrices+=y.work.built;
      answers.push(y.states);
    }
  }
  assert.deepEqual(answers.slice(race.batch,2*race.batch),answers.slice(2*race.batch));
  const digest=createHash("sha256").update(JSON.stringify(answers.slice(0,2*race.batch))).digest("hex");
  assert.equal(digest,row.native.varied);
  return {index,profiles,evictions:p.info().evictions-evicted,matrices,bytes:p.info().nativeBytes};
}
console.log(JSON.stringify(race.rows.flatMap(r=>[1,4,8].map(cap=>count(r,cap)))));
