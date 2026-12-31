"use strict";
const assert=require("node:assert/strict");
const {create}=require("./control.js");
const items=JSON.parse(require("node:fs").readFileSync(process.argv[2]));
const stats={programs:items.length,profiles:0,checks:0,corruptions:0};
assert.equal(items.length,24);
for(const item of items)for(const mode of ["live","dead"]){
  const b=create(item,mode);
  assert.equal(b.a.first,b.b.first);
  assert.equal(b.a.id===b.b.id,mode==="dead");
  assert.equal(b.a.second===b.b.second,mode==="dead");
  const first=b.first,x=b.a.ask(false,first),y=b.b.ask(false,first);
  assert.notDeepEqual(b.a.before,b.b.before);
  if(mode==="live")assert.notDeepEqual(x.states,y.states);
  else{
    assert.deepEqual(x.states,y.states);
    assert.deepEqual(x.counts,y.counts);
  }
  stats.profiles++;
  for(const lane of [b.a,b.b]){
    for(const n of [0n,1n,2n,first-1n,first,first+1n,10n**100n,1n<<256n,lane.period]){
      for(const round of [true,false]){
        lane.ask(round,n);
        stats.checks++;
      }
    }
    const q=lane.ask(false,first);
    q.states[0].ram[b.order[0]]^=1;
    assert.throws(()=>lane.verify(q,false,first),/disagrees/);
    stats.corruptions++;
  }
}
console.log(JSON.stringify(stats));
