"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {cpus}=require("node:os");
const {readFileSync}=require("node:fs");
const I=require("../web/concord.js");
const tick=()=>process.hrtime.bigint();
const hash=x=>createHash("sha256").update(JSON.stringify(x,(_,v)=>typeof v==="bigint"?v+"n":v)).digest("hex");
const anchor=10n**18n;
const times=[anchor,anchor+1n,anchor+173n,anchor+43211n,10n**24n+91n,(1n<<3072n)+331n,200003n];
const methods=["feedback","trajectory","kernel","paired","clockwork","sparse","native","orbit","anchor","hierarchy","mosaic"];
function panel(id,key,generate,oracle){
  const g=generate(key,id),{spec,start}=g;
  const before=hash([spec,start]),results=[];
  const evaluate=generate===require("./grid.js").generate?require("./grid.js").reference(g):t=>oracle(g,t);
  const wanted=times.map(t=>evaluate(t));
  const begin=tick();
  const p=I.compile(spec),session=p.session({uses:times.length,reuse:false});
  const ready=tick(),setup=Number(ready-begin);
  for(const [j,t] of times.entries()){
    const a=j?tick():ready,r=session.advance(start,t),elapsed=Number(tick()-a);
    const {state,hit,work}=r;
    assert.deepEqual({state,hit},wanted[j]);
    assert.deepEqual(hash([spec,start]),before);
    results.push({ns:elapsed,route:work.route});
  }
  const t=times.at(-1),a=tick(),r=p.native(start,t),native=Number(tick()-a);
  assert.equal(r.work.skipped,0n);
  assert.equal(r.work.route,"native");
  assert.deepEqual({state:r.state,hit:r.hit},wanted.at(-1));
  assert.equal(hash([spec,start]),before);
  return {id,input:before,digest:hash(wanted),routes:results.map(v=>v.route),
    ns:results.map(v=>v.ns),setup,native,paid:setup+results[0].ns};
}
function run(){
  const [mode,seed,...files]=process.argv.slice(2);
  assert.match(seed,/^[0-9a-f]{32}$/);
  const affinity=readFileSync("/proc/self/status","utf8").match(/^Cpus_allowed_list:\s+(.*)$/m)[1];
  const host={node:process.version,threads:process.env.OMP_NUM_THREADS,cpu:cpus()[0].model,affinity};
  const groups={};
  for(const [name,n] of [["observers",18],["clocks",20],["long",8],["signal",36],["grid",24]]){
    const {generate,oracle}=["signal","grid"].includes(name)?require("./"+name+".js"):require("../../invariant/lab/"+name+".js");
    const rows=groups[name]=[];
    for(let id=0;id<n;id++){
      try{rows.push(panel(id,seed,generate,oracle))}
      catch(error){rows.push({id,error:String(error.stack).slice(0,560)})}
    }
  }
  const failures=Object.values(groups).flat().filter(r=>r.error);
  const facts={seed,host,times:times.map(String),groups};
  function inspect(r){
    assert.equal(r.seed,seed);
    assert.deepEqual(r.times,facts.times);
    assert.equal(r.host.threads,"1");
    assert.match(r.host.affinity,/^\d+$/);
    assert.deepEqual(Object.keys(r.groups),Object.keys(groups));
    for(const [g,rows] of Object.entries(groups)){
      assert.equal(r.groups[g].length,rows.length);
      for(const [j,row] of rows.entries()){
        const d=r.groups[g][j];
        assert.deepEqual(Object.keys(d),Object.keys(row));
        for(const k of ["id","input","digest","routes"])assert.deepEqual(d[k],row[k]);
        assert(d.routes.every(m=>methods.includes(m)));
        assert.equal(d.ns.length,times.length);
        for(const v of [...d.ns,d.setup,d.paid,d.native])assert(Number.isSafeInteger(v)&&v>0);
        assert.equal(d.paid,d.setup+d.ns[0]);
      }
    }
  }
  if(mode==="run"){
    console.log(JSON.stringify(facts));
    assert.equal(failures.length,0,JSON.stringify(failures.slice(0,2)));
    inspect(facts);
  }else{
    assert.equal(mode,"check");
    assert.equal(files.length,3);
    assert.equal(failures.length,0,JSON.stringify(failures.slice(0,2)));
    const edits=[
      x=>x.seed+="x",x=>x.host.threads="2",x=>x.host.affinity="0-3",x=>x.times[0]="0",
      x=>x.groups.observers.pop(),x=>x.groups.clocks.reverse(),x=>delete x.groups.long,
      x=>x.groups.grid.pop(),x=>x.groups.signal[0].id++,x=>x.groups.long[2].digest="",
      x=>x.groups.clocks[3].input="",x=>x.groups.observers[4].routes[0]="cached",
      x=>x.groups.observers[0].ns.shift(),x=>x.groups.long[0].setup=0,
      x=>x.groups.signal[1].paid++,x=>x.groups.long[0].native=-1,
      x=>x.groups.signal[0].ns[0]++
    ];
    const seen=new Set();
    let first;
    for(const f of files){
      const data=JSON.parse(readFileSync(f));
      inspect(data);
      first??=data.host;
      assert.deepEqual(data.host,first);
      seen.add(hash(data.groups));
      for(const edit of edits){
        const x=structuredClone(data);edit(x);
        assert.throws(()=>inspect(x),assert.AssertionError);
      }
    }
    assert.equal(seen.size,files.length);
    console.log(JSON.stringify({seed,graphs:Object.values(groups).flat().length,edits:edits.length,ledgers:files.length}));
  }
}
run();
