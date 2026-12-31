"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const {prepare}=require("../web/rank.js");
const base=require("../../feedback/web/feedback.js");
const dense=require("../../dispatch/web/compiler.js");
const framework=process.argv[2]==="direct"?null:require("../web/context.js");
const items=JSON.parse(fs.readFileSync(0,"utf8"));
function reply(q){
  const {states,counts,hits,elapsed,work:{rounds,partial}}=q;
  return {states,counts,hits,elapsed,rounds,partial};
}
function processBoard({board,profiles,family}){
  const {devices,wires}=board;
  for(const d of devices)d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const old=base.compile(devices,wires);
  const scalar=dense.compile(devices,wires,"dense");
  const p=framework?.compile(devices,wires,"rank");
  const through=(state,n)=>scalar.run([state],n);
  return profiles.map(({start,requests})=>{
    const cert=old.certificate([start]);
    assert.equal(cert.method,"renewal");
    const solver=prepare(cert,wires.length);
    assert(solver);
    const info=solver.info(start),orbit=old.orbit([start]);
    if(p){
      assert.deepEqual(p.rankInfo([start]),info);
      const other=p.orbit([start]);
      for(const key of ["firstPublicRound","ramPeriod","period","prefix","prefixClocks","clocks","counts"])assert.deepEqual(orbit[key],other[key]);
    }
    if(info.firstPublicRound!==null)assert.equal(info.firstPublicRound,orbit.firstPublicRound);
    else{
      assert.equal(orbit.firstPublicRound,null);
      assert.equal(orbit.ramPeriod,info.degree);
      assert.equal(orbit.clocks,info.rate);
    }
    for(const [k,m,n] of [["run",info.headClocks,info.rate],["measure",info.headRounds,info.degree]]){
      for(const i of [m,m+n*((1n<<128n)+1n)])for(let e=-1n;e<2n;e++)if(i+e>=0n)requests.push([k,String(i+e)]);
    }
    if(info.firstPublicRound!==null){
      const hit=old.measureBig([start],info.firstPublicRound);
      for(const [kind,n] of [["run",hit.elapsed],["measure",info.firstPublicRound]])
        for(let j=-1n;j<=1n;j++)requests.push([kind,String(n+j)]);
    }
    const answers=[],tally={wide:0,stops:0,partial:0,intervals:0,lookups:0,comparisons:0,inspected:0};
    for(const [k,n] of requests){
      const round=k==="measure",target=BigInt(n);
      const wide=target>(round?(1n<<40n):(1n<<48n));
      const unit=wide?x=>x:Number;
      const actual=solver.query(start,target,round,unit,through);
      const expected=old[k+(wide?"Big":"")]([start],unit(target));
      assert.deepEqual(reply(actual),reply(expected));
      if(p){
        const out=p[k+(wide?"Big":"")]([start],unit(target));
        assert.equal(out.work.mode,"context");assert.equal(out.work.method,"rank");
        assert.deepEqual(reply(out),reply(actual));
      }
      const w=actual.work;
      assert(w.lookups<=16&&w.comparisons<=65&&w.inspected<=99);
      assert(w.steps<=256&&w.steps+w.folded===actual.elapsed&&w.probes===0);
      for(const k of ["lookups","comparisons","inspected"])tally[k]=Math.max(w[k],tally[k]);
      tally.stops+=Number(!!actual.hits[0]);
      tally.partial+=Number(!!w.partial);
      tally.wide+=Number(wide);
      if(wide&&!actual.hits[0]&&!round){
        const a=solver.query(start,target+127n,false,x=>x,through);
        const z=through(actual.states[0],127);
        assert.deepEqual(a.states,z.states);assert.deepEqual(a.hits,z.hits);
        assert.equal(a.elapsed-actual.elapsed,BigInt(z.elapsed));
        assert.deepEqual(a.counts.map((v,j)=>v-actual.counts[j]),z.counts.map(BigInt));
        tally.intervals++;
      }
      answers.push(reply(actual));
    }
    if(family==="basins")assert.equal(info.markers[15],start.ram[cert.stages[15].digits[0]]);
    return {requests,info,tally,answers};
  });
}
process.stdout.write(JSON.stringify(items.map(processBoard),(k,v)=>typeof v==="bigint"?String(v):v));
