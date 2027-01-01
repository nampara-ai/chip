"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const {execFileSync}=require("node:child_process");
const {run,summarize,create}=require("./race.js");
const read=name=>JSON.parse(fs.readFileSync("evidence/"+name,"utf8"));
const seed=read("SEED");
const offset=i=>(seed+i)>>>0;
const median=xs=>{
  const a=xs.slice().sort((x,y)=>x-y),n=a.length;
  return (a[n>>1]+a[(n-1)>>1])/2;
};
function valid(x,lo=0){assert(Number.isSafeInteger(x)&&x>=lo)}
function verifyRace(d,key){
  assert.equal(d.seed,key);assert.equal(d.held,true);assert.equal(d.reps,8);
  const {source,panels}=create(key,true);
  assert.deepEqual(source,d.source);
  for(const k of ["nativePeakKiB","nodePeakKiB","lowerNs","gccNs"])valid(d[k],1);
  assert.equal(d.rows.length,panels.length);
  d.rows.forEach(({queries,clocks,trials},i)=>{
    const group=panels[i];
    assert.equal(queries,group.length);
    assert.equal(clocks,group.reduce((s,x)=>s+x.ticks,0));
    assert.equal(trials.length,d.reps);
    for(const row of trials){
      assert.deepEqual(Object.keys(row).sort(),["frozen","host","inferred","jit","stripped","verified"]);
      for(const [name,v] of Object.entries(row)){
        for(const k of ["firstNs","buildNs","queryNs"])valid(v[k],1);
        assert(v.firstNs>=v.buildNs&&v.firstNs<=v.buildNs+v.queryNs);
        valid(v.refused);
        if(name==="host"||name==="jit"){
          assert.equal(v.refused,0);continue;
        }
        for(const k of ["steps","folded","matrixBytes","verifyNs"])valid(v[k]);
        for(const n of Object.values(v.modes))valid(n,1);
        assert.equal(Object.values(v.modes).reduce((a,b)=>a+b,0)+v.refused,queries);
        assert(v.steps+v.folded<=clocks);
        if(!v.refused)assert.equal(v.steps+v.folded,clocks);
        if(name==="verified"||name==="inferred"){
          assert.equal(v.modes.law,queries);assert(v.verifyNs>0&&v.verifyNs<=v.buildNs);
        }
      }
    }
  });
  assert.deepEqual(d.summary,summarize(d.rows));
}
function verifyFactory(d){
  assert.equal(d.seed,offset(4));
  const shapes=[[1,1],[4,1],[16,1],[64,1],[1,1],[4,8],[4,24],[4,128],[4,512],[4,8]];
  assert.equal(d.rows.length,shapes.length);
  d.rows.forEach((r,i)=>{
    assert.deepEqual([r.size,r.requests],shapes[i]);
    assert.equal(r.horizon,i===4?8640000:360000);
    assert.equal(r.irregular,i===9);
    for(const k of ["advance","reference"]){
      assert.equal(r.ns[k].length,8);for(const v of r.ns[k])valid(v,1);
      assert.equal(r[k+"MedianNs"],median(r.ns[k]));
    }
    const ratios=r.ns.advance.map((v,i)=>r.ns.reference[i]/v);
    assert.equal(r.pairedMedian,median(ratios));
    assert.equal(r.wins,ratios.filter(x=>x>1).length);
    assert(BigInt(r.repeatedCellTicks)<=BigInt(r.horizon*r.size));
  });
}
if(process.argv[2]==="check"){
  const factory=read("factory.json");
  verifyFactory(factory);
  const races=read("race.json");
  assert.equal(races.length,3);
  races.forEach((d,i)=>verifyRace(d,offset(5+i)));
  for(const damage of [
    x=>x.rows[0].trials[0].verified.folded++,
    x=>x.rows[0].trials[0].verified.queryNs=-1,
    x=>x.rows[0].trials[0].inferred.modes.law=0,
    x=>x.summary[1].verified.queryNs++,
    x=>x.rows[2].trials.splice(0,1),
    x=>x.rows[0].trials[0].host.firstNs=0,
    x=>x.seed++
  ]){
    const bad=structuredClone(races[0]);damage(bad);
    assert.throws(()=>verifyRace(bad,offset(5)));
  }
  const bad=structuredClone(factory);bad.rows[0].pairedMedian+=1;assert.throws(()=>verifyFactory(bad));
  console.log("Validated timing ledgers and rejected eight altered records");
}else if(process.argv[2]==="factory"){
  process.stdout.write(execFileSync(process.execPath,["lab/factory.js",String(offset(4))]));
}else if(process.argv[2]==="race"){
  const races=[];
  for(let i=5;i<=7;i++){
    const r=run(offset(i),true,8);
    verifyRace(r,offset(i));
    races.push(r);
    console.error("Measured fixture "+r.seed);
  }
  console.log(JSON.stringify(races));
}else throw Error("select race, factory or check");
