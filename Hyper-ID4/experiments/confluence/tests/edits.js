"use strict";
const assert=require("node:assert/strict");
const {compile}=require("../web/confluence.js");
const {example,reference}=require("../../context/tests/orbits.js");
const {same}=require("../../weighted/tests/deep.js");

function answer(r,round,n){
  const field=(x,i)=>round?BigInt(i):BigInt(x.elapsed);
  if(r.publicReply&&n>=(round?BigInt(r.records.length):BigInt(r.clocks))){
    const x=r.publicReply;
    return {...x,elapsed:BigInt(x.elapsed),counts:x.counts.map(BigInt),
      rounds:BigInt(r.records.length-Number(!r.whole)),partial:r.whole?0n:BigInt(r.steps)};
  }
  const a=r.records[r.start],b=r.records.at(-1);
  let k=0n,m=n;
  if(!r.publicReply&&n>=field(a,r.start)){
    const diff=field(b,r.start+r.length)-field(a,r.start);
    k=(n-field(a,r.start))/diff;
    m-=k*diff;
  }
  const i=r.records.findLastIndex((x,j)=>field(x,j)<=m),x=r.records[i];
  const extra=round?0n:m-BigInt(x.elapsed);
  const tail=r.p.run(x.states,Number(extra));
  const sum=(v,g)=>BigInt(v)+(k?k*BigInt(g(b)-g(a)):0n);
  return {...tail,elapsed:sum(x.elapsed,v=>v.elapsed)+extra,rounds:BigInt(i)+k*BigInt(r.length||0),
    counts:x.counts.map((v,j)=>sum(v,q=>q.counts[j])+BigInt(tail.counts[j])),partial:extra};
}

function compare(p,s,r,round,n){
  const a=answer(r,round,n);
  const q=round?p.measureBig([s],n):p.runBig([s],n);
  same(q,a);
  assert.equal(q.work.partial,a.partial);
  assert.equal(q.work.rounds,a.rounds);
  assert.equal(q.work.steps+q.work.folded,q.elapsed);
  assert(q.work.comparisons<=13&&q.work.probes<=17&&q.work.steps<=256n);
  return q;
}

function trial(){
  const stats={images:0,starts:0,cuts:0,inside:0,behind:0,ahead:0,shifted:0,public:0,scalar:0,checks:0,restores:0};
  for(let id=0;id<768;id++){
    const b=example(id),s=b.state,p=compile(b.devices,b.wires,"confluence");
    const t=(1n<<383n)+BigInt(id),rr=reference(b);
    stats.images++;stats.scalar+=rr.clocks;
    const once=(s,r,round,n)=>{stats.checks++;return compare(p,s,r,round,n)};
    once(s,rr,false,t);
    for(let j=0;j<4;j++){
      const u=structuredClone(s);
      u.ram[(id+3*j)&15]^=1<<((id+j)%4);
      const r=reference({...b,state:u});
      stats.starts++;stats.scalar+=r.clocks;
      const x=once(u,r,true,t),meta=p.info(),cut=meta.join;
      assert.equal(!!cut,x.work.joined);
      if(r.publicReply)stats.public++;
      if(cut){
        stats.cuts++;
        const a=cut.source,z=cut.donor;
        stats.inside+=Number(!!meta.cycle&&a.rounds===meta.cycle.start);
        stats.ahead+=Number(a.clocks>z.clocks);
        stats.behind+=Number(a.clocks<z.clocks);
        stats.shifted+=Number(a.counts.some((v,i)=>v!==z.counts[i]));
        for(const [v,at] of [[r,a],[rr,z]]){
          const h=answer(v,true,at.rounds);
          assert.deepEqual(h.states,[cut.state]);
          assert.equal(h.elapsed,at.clocks);
          assert.deepEqual(h.counts,at.counts);
        }
        cut.state.ram.fill(15);
        z.counts.fill(-1n);
        const cycle=meta.cycle;
        for(const round of [false,true]){
          const f=round?"rounds":"clocks",base=a[f];
          const ticks=new Set([0n,base,base+1n,t+1n]);
          if(base)ticks.add(base-1n);
          if(cycle){
            const far=base+cycle[f]*(10n**55n);
            ticks.add(far-1n);ticks.add(far);ticks.add(far+1n);
          }
          for(const d of ticks){
            const y=once(u,r,round,d);
            assert.equal(y.work.shared,d>base);
            assert.equal(y.work.built,0);
          }
        }
      }
      once(u,r,false,t-1n);
      const y=once(s,rr,false,t);
      assert.equal(y.work.restored,true);
      assert.equal(y.work.built,0);
      stats.restores++;
    }
  }
  for(const k of Object.keys(stats))assert(stats[k]>0,k);
  return stats;
}
if(require.main===module)console.log(JSON.stringify(trial()));
module.exports={answer,compare};
