"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {edit,host,hash,stats}=require("../../weave/bench/race.js");
const Weave=require("../../weave/web/weave.js");
const Steward=require("../web/steward.js");
const factorial=require.main===module&&process.argv[2]?.startsWith("factor-");
const methods=factorial?["bothOff","fixed","noProjection","steward"]:["weave","auto","control","steward"];
const tracks=["live","flight","pressure","rewind","fork","churn"];
const ablations={noProjection:{project:false},fixed:{adaptive:false},bothOff:{project:false,adaptive:false}};
const versions=factorial?methods:methods.concat(Object.keys(ablations));
const by=(keys,f)=>Object.fromEntries(keys.map(k=>[k,f(k)]));
const sum=(a,f)=>a.reduce((n,v)=>n+f(v),0);
const nat=x=>Number.isSafeInteger(x)&&x>=0;
const read=file=>JSON.parse(fs.readFileSync(file));
function load(file){
  const set=read(file);
  assert.equal(set.length,48);
  assert.equal(new Set(set.map(g=>g.id)).size,48);
  assert.equal(new Set(set.map(g=>hash(g.board.devices[0].rom))).size,8);
  for(const k of tracks)assert.equal(set.filter(g=>g.track===k).length,8);
  return set;
}
function schedule(set){
  const list=[];
  for(let trial=-1;trial<8;trial++){
    const keys=set.map(({id},i)=>({i,h:hash([id,trial])})).sort((a,b)=>a.h<b.h?-1:1);
    for(const {i} of keys){
      const base=trial+4+parseInt(hash(set[i].id).slice(0,4),16);
      for(const offset of [0,1,3,2])list.push([i,(base+offset)%4,trial]);
    }
  }
  return list;
}
function change(g,i,state,inputs){
  if(g.track!=="churn")return edit(g,i,state,inputs);
  if(i>=15||i>=3&&i<6)return inputs[i%3];
  const ram=state.ram.slice();
  ram[g.passive]=(ram[g.passive]+1)%16;
  ram[g.order[0]]=i<3?i:i-3;
  return {...state,ram};
}
function config(g,m){
  if(m==="weave"||m==="auto")return [Weave,m,{}];
  if(m==="control")return g.track==="live"?[Weave,"dense",{}]:[Weave,"weave",{interior:false}];
  assert(m==="steward"||Object.hasOwn(ablations,m));
  return [Steward,"auto",ablations[m]||{}];
}
function graph(p){
  const {live=0,roots=0,retained=0,graph=[]}=p.info();
  assert([live,roots,retained].every(nat)&&roots<=8&&live<=4096);
  assert.equal(roots,graph.length);
  assert.equal(live,retained);
  assert.equal(live,sum(graph,v=>v.slots));
  const nodes=new Map(graph.map(a=>[a.id,a]));
  assert.equal(nodes.size,roots);
  for(const x of graph){
    assert(nat(x.slots)&&x.slots>0&&nat(x.depth)&&x.depth<roots);
    assert.equal(x.pins,graph.filter(y=>y.parent===x.id).length);
    assert(x.parent===null||nodes.has(x.parent));
    assert.equal(x.depth,x.parent===null?0:nodes.get(x.parent).depth+1);
  }
  return {live,roots};
}
function check(g,m,index,q){
  const w=q.work,{states,hits,counts,elapsed}=q,wide=g.track==="flight";
  assert([elapsed,w.steps,w.folded,w.rounds,w.partial,...counts].every(v=>wide?typeof v==="bigint"&&v>=0n:nat(v)));
  assert.equal(w.steps+w.folded,elapsed);
  assert.deepEqual(hits,[0n]);
  assert.deepEqual({states,elapsed:String(elapsed),counts:counts.map(String),hits:hits.map(String),
    rounds:String(w.rounds),partial:Number(w.partial)},g.frames[index].expected);
  const [engine,policy]=config(g,m),newer=engine===Steward,dense=w.mode==="dense";
  assert(policy==="auto"||w.mode===policy);
  if(dense)assert.equal(w.steps,elapsed);
  else{
    assert.equal(w.mode,newer?"steward":"weave");
    assert([w.built,w.hops,w.searches,w.evicted,w.retained].every(nat));
    assert([w.joined,w.restored,w.interior,w.shared].every(x=>typeof x==="boolean"));
    assert.equal(w.shared,w.hops>0);
    if(m==="control")assert(!w.searches&&!w.interior);
  }
  if(newer){
    assert(["admit","bypass","resident","dense"].includes(w.admission));
    assert.equal(w.admission==="dense",dense);
    assert(["off","anchor","interior"].includes(w.search));
    assert.equal(typeof w.projected,"boolean");
    if(ablations[m]?.project===false)assert(!w.projected);
  }
  return {dense:+dense,steps:Number(w.steps),built:w.built??0,restored:+!!w.restored,evicted:w.evicted??0,
    shared:+!!w.shared,joins:+!!w.joined,inside:+!!(w.joined&&w.interior),searches:w.searches??0,
    ...(newer?{admit:+(w.admission==="admit"),bypass:+(w.admission==="bypass"),resident:+(w.admission==="resident"),
      anchors:+(w.search==="anchor"),interior:+(w.search==="interior"),projected:+w.projected,lookups:w.lookups??0}:{})};
}
function run(g,m,timed=false,keep=null,trace=false){
  const {devices,wires}=structuredClone(g.board);
  for(const d of devices)d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const [engine,policy,options]=config(g,m);
  const wide=g.track==="flight",target=wide?BigInt(g.target):Number(g.target);
  const frames=Array(18),inputs=Array(18),marks=Array(4),snapshots=[];
  let state=structuredClone(g.start);
  assert(!(timed&&trace));
  const t=timed?process.hrtime.bigint():0n;
  const plan=engine.compile(devices,wires,policy,options);
  if(timed)marks[0]=process.hrtime.bigint();
  for(let i=0;i<18;i++){
    const s=inputs[i]=change(g,i,state,inputs);
    const q=frames[i]=wide?plan.measureBig([s],target):plan.measure([s],target);
    state=q.states[0];
    if(timed&&(i===0||i===14||i===17))marks[i===0?1:i===14?2:3]=process.hrtime.bigint();
    if(trace)snapshots.push(graph(plan));
  }
  const ns=timed?marks.map(v=>Number(v-t)):[];
  assert.deepEqual(inputs,g.frames.map(f=>f.input));
  const charges=frames.map((q,i)=>check(g,m,i,q));
  const final=graph(plan);
  const work=by(Object.keys(charges[0]),k=>sum(charges,r=>r[k]));
  work.endBuilt=sum(charges.slice(-3),x=>x.built);
  work.endRestored=sum(charges.slice(-3),x=>x.restored);
  work.slots=final.live;
  work.roots=final.roots;
  const digest=hash([g.id,m,inputs,frames,work]);
  if(keep)keep.push(plan);
  return {digest,ns,work,...(trace?{snapshots,first:frames[0]}:{})};
}
function collect(set,timed){
  const machine=timed?host():null;
  const commits=Array(set.length*4).fill(null),rows=[];
  for(const [i,j,trial] of schedule(set)){
    const k=i*4+j,s=(trial+2)*(j+1);
    let marks=[s,3*s,17*s,20*s];
    if(timed||!commits[k]){
      const {digest,ns}=run(set[i],methods[j],timed);
      commits[k]??=digest;
      assert.equal(commits[k],digest);
      if(timed)marks=ns;
    }
    rows.push([i,j,trial,...marks]);
  }
  const data={machine,inputs:hash(set),ids:set.map(g=>g.id),methods,commits,rows};
  return {data,digest:hash(data)};
}
function audit(set,ledger,timed){
  const {data,digest}=ledger;
  assert.equal(digest,hash(data));
  assert.equal(data.inputs,hash(set));
  assert.deepEqual(data.ids,set.map(g=>g.id));
  assert.deepEqual(data.methods,methods);
  if(timed){
    assert.match(data.machine.pin,/^[0-9]+$/);
    assert.equal(data.machine.omp,"1");
  }else assert.equal(data.machine,null);
  assert.equal(data.commits.length,4*set.length);
  for(const h of data.commits)assert.match(h,/^[0-9a-f]{64}$/);
  const list=schedule(set);
  assert.equal(data.rows.length,list.length);
  for(const [k,row] of data.rows.entries()){
    assert.equal(row.length,7);
    assert.deepEqual(row.slice(0,3),list[k]);
    for(let j=3;j<7;j++)assert(nat(row[j])&&row[j]>(j===3?0:row[j-1]));
  }
}
function replay(set,ledger){
  return set.map((g,i)=>by(versions,m=>{
    const {digest,work,snapshots,first}=run(g,m,false,null,true);
    const j=methods.indexOf(m);
    if(j>=0)assert.equal(ledger.data.commits[4*i+j],digest);
    return {digest,work,peak:Math.max(...snapshots.map(x=>x.live)),graph:hash(snapshots),first};
  }));
}
function mutations(set,ledger,trace,timed){
  let count=0;
  function reject(f){assert.throws(f,assert.AssertionError);count++}
  for(const f of [d=>d.rows.pop(),d=>d.rows.reverse(),d=>d.rows[0][4]=d.rows[0][3],
    d=>d.rows[0][6]=1.5,d=>d.rows[0][3]=-1,d=>d.rows[1][2]=3,d=>d.methods.reverse(),
    d=>d.ids.pop(),d=>d.inputs="bad",d=>d.commits[0]="bad"]){
    const data=structuredClone(ledger.data);
    f(data);
    reject(()=>audit(set,{data,digest:hash(data)},timed));
  }
  const c=structuredClone(ledger);
  c.data.rows[0][6]++;
  reject(()=>audit(set,c,timed));
  c.data.rows[0][6]--;
  c.data.commits[0]=hash("damaged");
  c.digest=hash(c.data);
  audit(set,c,timed);
  reject(()=>replay(set,c));
  for(const track of tracks){
    const i=set.findIndex(g=>g.track===track);
    for(const m of methods)for(const corrupt of [
      r=>r.states[0].ram[0]^=1,r=>r.states[0].flags^=2,r=>r.states[0].regs^=1,r=>r.states[0].pc^=4,
      r=>r.hits[0]^=1n,r=>r.counts[0]++,r=>r.elapsed++,r=>r.work.steps++,r=>r.work.partial++,r=>r.work.rounds++
    ]){
      const q=structuredClone(trace[i][m].first);
      corrupt(q);
      reject(()=>check(set[i],m,0,q));
    }
  }
  return count;
}
const fields={total:r=>r[6],construction:r=>r[3],first:r=>r[4],lastThree:r=>r[6]-r[5]};
function score(set,ledger,timed){
  audit(set,ledger,timed);
  const {data}=ledger,trace=replay(set,ledger),faults=mutations(set,ledger,trace,timed);
  const times=set.map((_,i)=>by(methods,m=>{
    const rows=data.rows.filter(r=>r[0]===i&&r[1]===methods.indexOf(m)&&r[2]>=0);
    assert.equal(rows.length,8);
    return by(Object.keys(fields),k=>rows.map(fields[k]));
  }));
  const groups={original:set.map((_,i)=>i).filter(i=>set[i].track!=="churn"),
    ...by(tracks,t=>set.flatMap((g,i)=>g.track===t?[i]:[]))};
  const panel=by(Object.keys(groups),k=>{
    const ids=groups[k],work=by(versions,m=>{
      const records=ids.map(i=>trace[i][m]);
      return {...by(Object.keys(records[0].work),f=>sum(records,r=>r.work[f])),peak:sum(records,r=>r.peak)};
    });
    const stages=by(Object.keys(fields),f=>{
      const ns=by(methods,m=>sum(ids,i=>stats(times[i][m][f]).median));
      const ratio=by(methods,m=>ns[m]/ns.steward);
      return {ns,ratio};
    });
    const paired=by(methods,m=>{
      const values=ids.map(i=>stats(times[i][m].total.map((x,j)=>x/times[i].steward.total[j])).median);
      return {...stats(values),wins:values.filter(x=>x>1).length};
    });
    const result={episodes:ids.length,work,paired,...stages};
    if(factorial){
      const delta=(a,b)=>{
        const {ns}=stages.total;
        const values=ids.map(i=>stats(times[i][a].total.map((x,j)=>x/times[i][b].total[j])).median);
        return {saved:ns[a]-ns[b],ratio:ns[a]/ns[b],paired:stats(values),wins:values.filter(x=>x>1).length};
      };
      const p0=delta("bothOff","fixed"),p1=delta("noProjection","steward");
      const a0=delta("bothOff","noProjection"),a1=delta("fixed","steward");
      const projection=(p0.saved+p1.saved)/2,adaptive=(a0.saved+a1.saved)/2;
      const net=stages.total.ns.bothOff-stages.total.ns.steward;
      assert.equal(projection+adaptive,net);
      result.effects={p0,p1,a0,a1,projection,adaptive,net,interaction:a1.saved-a0.saved};
    }
    return result;
  });
  const rows=by(versions,m=>({
    columns:Object.keys(trace[0][m].work),
    values:trace.map(r=>[...Object.values(r[m].work),r[m].peak])
  }));
  for(const r of Object.values(rows))r.columns.push("peak");
  return {rows,digest:ledger.digest,machine:data.machine,calls:data.rows.length*18,checks:set.length*versions.length*18,
    faults,trace:hash(trace),panel};
}
if(require.main===module){
  const [command,src,file]=process.argv.slice(2),set=load(src);
  const action=factorial?command.slice(7):command;
  if(action==="measure")console.log(JSON.stringify(collect(set,true)));
  else if(action==="verify")console.log(JSON.stringify(score(set,read(file),true)));
  else if(action==="dev"){
    const ledger=collect(set,false),result=score(set,ledger,false);
    for(const v of Object.values(result.panel)){
      for(const [field,n] of Object.entries({total:20,construction:1,first:3,lastThree:3})){
        for(const [j,m] of methods.entries())assert.equal(v[field].ns[m],5.5*(j+1)*n*v.episodes);
      }
    }
    console.log(JSON.stringify({ledger,result}));
  }else throw Error("action");
}
module.exports={read,load,methods,run,audit,schedule};
