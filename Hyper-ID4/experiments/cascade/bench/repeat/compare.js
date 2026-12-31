"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const a=require("../ledger.json"),b=require("./ledger.json");
const old=require("../summary.json"),fresh=require("./summary.json");
const med=v=>{
  const ordered=v.slice().sort((x,y)=>x-y);
  return (ordered[v.length>>1]+ordered[(v.length-1)>>1])/2;
};
function check(ledger,report){
  const {data}=ledger;
  assert.equal(ledger.hash,hash(data));
  assert.equal(ledger.hash,report.hash);
  const track=data.rows.filter(r=>r.id==="4.4");
  const list=m=>track.filter(r=>r.m===m);
  const w=list("weighted"),c=list("cascade");
  assert.equal(w.length,4);
  assert.equal(c.length,w.length);
  for(const [key,span] of [["total",r=>r.ns.at(-1)],["last",r=>r.ns.at(-1)-r.ns.at(-2)]]){
    const s=report.perCase["4.4"];
    assert.equal(med(w.map(span)),s.times.weighted[key].median);
    assert.equal(med(c.map(span)),s.times.cascade[key].median);
    assert.equal(med(w.map((r,i)=>{
      assert.equal(c[i].r,r.r);
      return span(r)/span(c[i]);
    })),s.relative.weighted[key]);
  }
  return [...data.rows,...data.children].map(({id,r,m,digests,work})=>({id,r,m,digests,work}));
}
const left=check(a,old),right=check(b,fresh);
assert.deepEqual(a.data.inputs,b.data.inputs);
assert.deepEqual(left,right);
const items={};
for(const [key,r] of Object.entries({first:old,repeat:fresh})){
  const main=r.perCase["4.4"],cohorts=[];
  for(let k=0;k<4;k++){
    const id="4."+k,row=r.perCase[id].times.cascade;
    const group=r.across[k],paired=group.relative.weighted;
    cohorts.push({id,boardCold:row.cold.median,boardRepeat:row.same.median,
      medianCold:group.times.cascade.cold.median,medianRepeat:group.times.cascade.same.median,
      weightedTotalRatio:paired?.total,processCold:r.isolatedTimes[id]?.cold.median});
  }
  items[key]={host:r.host,hash:r.hash,answers:r.answers,plans:r.plans,controls:r.controls,
    track:{weighted:main.times.weighted.total,cascade:main.times.cascade.total,
      ratio:main.relative.weighted.total,lastRatio:main.relative.weighted.last},cohorts};
}
console.log(JSON.stringify({verified:hash(left),...items},null,2));
