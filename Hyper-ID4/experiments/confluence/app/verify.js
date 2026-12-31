"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const lab=require("./model.js");
const items=JSON.parse(fs.readFileSync(process.argv[2]));
assert.equal(items.length,32);
const stats={images:0,plans:0,answers:0,alignments:0,changes:0,isolated:0};
for(const item of items){
  stats.images++;
  for(const pub of [false,true])for(const edit of ["slow","shift","ahead","apart","flags","scratch","reverse","interior"]){
    const p=lab.prepare(item,edit,pub);
    stats.plans++;
    assert.equal(!p.link,edit==="apart");
    if(!p.link)stats.isolated++;
    else{
      assert(p.built<p.full);
      stats.alignments++;
    }
    for(const x of [0n,1n,p.start,p.start+1n,p.stop-1n,p.stop,p.stop+1n,10n**100n]){
      const {u,v}=p.compare(x,false);
      assert.equal(!!v.hits[0],pub&&x>=p.stop);
      assert.equal(!!u.hits[0]&&x===0n,false);
      stats.answers+=2;
    }
    if(p.link)for(const x of [p.min,0n,1n,10n**100n]){
      const {same,u,v}=p.compare(x,true);
      if(x>=0n)assert(same);
      assert.equal(v.elapsed-u.elapsed,p.start-p.other);
      stats.answers+=2;
    }
    const {v}=p.compare(1n,false);
    const expected={state:structuredClone(v.states[0]),t:v.elapsed,hit:v.hits[0],rounds:v.work.rounds,partial:v.work.partial,counts:v.counts.slice()};
    lab.check(v,expected);
    for(const f of [x=>x.state.flags^=1,x=>x.counts[0]++,x=>x.t++,x=>x.hit^=1n]){
      const clone=structuredClone(expected);
      f(clone);
      assert.throws(()=>lab.check(v,clone),/scalar replay/);
      stats.changes++;
    }
  }
}
console.log(JSON.stringify(stats));
