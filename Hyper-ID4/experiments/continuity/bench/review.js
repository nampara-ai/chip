"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {hash}=require("../../weave/bench/race.js");
const [ledger,score]=process.argv.slice(2).map(file=>JSON.parse(fs.readFileSync(file)));
const {data}=ledger;
assert.equal(hash(data),ledger.digest);
assert.equal(score.digest,ledger.digest);
const median=a=>{
  const b=a.toSorted((x,y)=>x-y);
  return (b[b.length/2]+b[b.length/2-1])/2;
};
const sum=a=>a.reduce((s,x)=>s+x,0);
function check(value){
  const stages={setup:r=>r[3],cold:r=>r[4],reuse:r=>r[5]-r[4],total:r=>r[5]};
  const groups=["all","prior","independent","feedback","mutual","ordinary","distant","window","erase","rotate","translate","clock"];
  for(const name of groups){
    const cases=data.ids.flatMap((s,i)=>name==="all"||s.split(".").includes(name)||
      name==="prior"&&!s.startsWith("mutual.")?[i]:[]);
    const rows=cases.map(i=>[0,1].map(j=>data.rows.filter(([t,a,b])=>t>=0&&a===i&&b===j)));
    for(const [stage,read] of Object.entries(stages)){
      const out=value.groups[name][stage];
      const paired=rows.map(([x,y])=>median(x.map((r,k)=>read(r)/read(y[k]))));
      assert.equal(out.paired_median,median(paired));
      assert.equal(out.paired_wins,paired.filter(x=>x>1).length);
      assert.equal(out.paired_ties,paired.filter(x=>x===1).length);
      for(const stat of ["episodes","samples"]){
        const [a,b]=[0,1].map(j=>rows.flatMap(r=>{
          const v=r[j].map(read);
          return stat==="samples"?v:[median(v)];
        }));
        const ratio=a.map((x,i)=>x/b[i]);
        assert.deepEqual(out[stat],{pairs:a.length,prism_ns:sum(a),continuity_ns:sum(b),
          ratio:sum(a)/sum(b),median_ratio:median(ratio),wins:ratio.filter(x=>x>1).length,
          ties:ratio.filter(x=>x===1).length});
      }
    }
  }
}
check(score);
for(const edit of [s=>s.all.total.episodes.prism_ns++,s=>s.prior.cold.samples.wins++,
  s=>s.mutual.total.paired_median++,s=>s.ordinary.reuse.episodes.ratio++,s=>s.distant.setup.paired_wins++]){
  const copy=structuredClone(score);
  edit(copy.groups);
  assert.throws(()=>check(copy),assert.AssertionError);
}
console.log("Recomputed twelve groups and caught five altered scores");
