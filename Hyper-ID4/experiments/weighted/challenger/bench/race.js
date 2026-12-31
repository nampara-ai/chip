"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {createHash}=require("node:crypto");
const os=require("node:os");
const {execFileSync}=require("node:child_process");
const path=require("node:path");
const {cases,canonical,digest,sum}=require("../../bench/cases.js");
const dispatch=require("../../../dispatch/web/compiler.js");
const projection=require("../../../projection/web/projection.js");
const algorithms=["auto","hint","next","nextHint"];
const methods=["dispatch","projection","projectionHint","weighted",...algorithms];
const hinted=m=>m==="hint"||m==="nextHint"||m==="projectionHint";
const fixed=["dispatch","projection","weighted"];
const square=[0,1,7,2,6,3,5,4],rounds=methods.length+1;
const timer=process.hrtime.bigint;
const validNum=x=>Number.isSafeInteger(x)&&x>=0;
const safe=x=>JSON.parse(JSON.stringify(x,(_,v)=>typeof v==="bigint"?"big:"+v:v));
const revive=(_,v)=>typeof v==="string"&&/^big:[0-9]+$/.test(v)?BigInt(v.slice(4)):v;
const median=xs=>{
  const a=xs.slice().sort((x,y)=>x-y),i=Math.floor(a.length/2);
  assert.ok(a.length>0);
  return (a[i]+a[Math.floor((a.length-1)/2)])/2;
};
const stats=xs=>({low:Math.min(...xs),median:median(xs),high:Math.max(...xs)});
const at=(k,r,j)=>methods[(k+r+square[j])%methods.length];
const arm=(policy,name)=>hinted(policy)&&name==="projection"?"projectionHint":name;
const zeros=()=>Object.fromEntries(fixed.map(m=>[m,0]));
function order(seed,inputs,r){
  return inputs.map((_,k)=>[k,digest([seed,r,k])]).sort((a,b)=>a[1]<b[1]?-1:a[1]>b[1]?1:0).map(z=>z[0]);
}
function decision(d){
  const {chosen,reason,uses,estimate,setup,saving}=d;
  return [chosen,reason,uses,estimate,setup,saving];
}
function measure(weighted,x,k,r,m){
  const {queries,board:{devices,wires}}=x;
  const n=queries.length;
  const engine=m==="dispatch"?dispatch:m==="projection"||m==="projectionHint"?projection:
    m==="next"||m==="nextHint"?weighted.next:weighted.old;
  const policy=m==="weighted"?m:"auto";
  const opts=hinted(m)?{uses:n}:{};
  const stamps=new Array(n+2),results=new Array(n);
  stamps[0]=timer();
  const plan=engine.compile(devices,wires,policy,opts);
  stamps[1]=timer();
  for(let h=0;h<n;h++){
    results[h]=plan.run(queries[h].states,queries[h].limit);
    stamps[h+2]=timer();
  }
  const trace=results.map((reply,h)=>{
    const {states,hits,elapsed,counts,work}=reply;
    assert.deepEqual({states,hits,elapsed,counts},queries[h].expected,"case "+k+" round "+r+" method "+m+" request "+h);
    return [work.mode,work.steps,work.compiled??0,work.folded,work.replays,
      algorithms.includes(m)?decision(work.decision):null];
  });
  const spans=stamps.slice(1).map((t,j)=>Number(t-stamps[j]));
  const signature=digest(results.map(canonical));
  return [k,r,m,Number(stamps[2]-stamps[0]),Number(stamps[n+1]-stamps[0]),spans,trace,signature];
}
function check(row,x,k,r,m){
  assert.ok(Array.isArray(row)&&row.length===8);
  const [id,trial,name,cold,all,spans,trace,sig]=row;
  assert.deepEqual([id,trial,name],[k,r,m]);
  const n=x.queries.length;
  assert.ok(Array.isArray(spans)&&spans.length===n+1&&spans.every(validNum));
  assert.equal(spans[0]+spans[1],cold);
  assert.equal(sum(spans),all);
  assert.ok(cold>0&&(n===1||all>cold));
  assert.equal(sig,x.signature);
  assert.ok(Array.isArray(trace)&&trace.length===n);
  for(const [i,t] of trace.entries()){
    assert.ok(Array.isArray(t)&&t.length===6);
    const [mode,steps,compiled,folded,replays,d]=t;
    const modes=["dense","sparse"];
    if(m!=="dispatch")modes.push("project");
    if(m==="weighted"||algorithms.includes(m))modes.push("weighted");
    assert.ok(modes.includes(mode));
    assert.ok([steps,compiled,folded,replays].every(validNum));
    const units=x.queries[i].expected.elapsed*x.board.devices.length;
    assert.ok(folded<=units&&compiled<=units&&steps+compiled+folded>=units);
    if(!replays)assert.equal(steps+compiled+folded,units);
    if(["dense","sparse"].includes(mode))assert.equal(compiled,0);
    if(algorithms.includes(m)){
      assert.ok(Array.isArray(d)&&d.length===6);
      assert.ok(fixed.includes(d[0]));
      assert.ok(typeof d[1]==="string"&&d[1].length>0);
      assert.ok(d.slice(2).every(Number.isFinite));
      assert.ok(d[2]>=0);
      if(hinted(m))assert.equal(d[2],n-i);
      if(mode==="weighted")assert.equal(d[0],"weighted");
      if(mode==="project")assert.equal(d[0],"projection");
    }else assert.equal(d,null);
  }
}
function mutations(row,x){
  let count=0;
  const bad=edit=>{
    const clone=structuredClone(row);
    edit(clone);
    assert.throws(()=>check(clone,x,...row.slice(0,3)),assert.AssertionError);
    count++;
  };
  for(let j=0;j<5;j++)bad(a=>a[j]=j===2?"?":a[j]+1);
  for(let j=0;j<row[5].length;j++)bad(a=>a[5][j]++);
  bad(a=>a[5][0]=-1);
  bad(a=>a[6].pop());
  bad(a=>a[7]="?");
  bad(a=>a[6][0][0]="?");
  for(let j=1;j<=4;j++)bad(a=>a[6][0][j]=-1);
  bad(a=>a[6][0].splice(1,3,0,0,0));
  if(algorithms.includes(row[2])){
    if(hinted(row[2]))bad(a=>a[6].at(-1)[5][2]++);
    for(let j=0;j<6;j++)bad(a=>a[6][0][5][j]=j===0?"?":null);
  }
  return count;
}
function pack(inputs){
  return inputs.map(({family,index,regime,signature,descriptor,queries})=>({
    family,index,regime,signature,descriptor,deadlines:queries.map(q=>q.limit),
    elapsed:queries.map(q=>q.expected.elapsed),transfers:queries.reduce((a,q)=>a+sum(q.expected.counts),0),
    events:queries.reduce((a,q)=>a+Number(q.expected.hits.some(Boolean)),0)
  }));
}
function isolatedIds(inputs){
  return inputs.flatMap(({family,regime,index},i)=>regime==="long"&&((family==="carry"&&index===0)||family==="rail")?[i]:[]);
}
function measureAll(seed,weighted,inputs,dir){
  const affinity=fs.readFileSync("/proc/self/status","utf8").match(/^Cpus_allowed_list:\s*(.*)$/m)[1];
  assert.match(affinity,/^\d+$/);
  const meta={seed,node:process.version,cpu:os.cpus()[Number(affinity)]?.model??os.cpus()[0].model,affinity,kernel:os.release(),rounds,methods,cases:pack(inputs)};
  const before=digest(inputs);
  const rows=[];
  for(let r=0;r<rounds;r++)for(const k of order(seed,inputs,r))for(let j=0;j<methods.length;j++){
    const x=inputs[k],m=at(k,r,j);
    const row=measure(weighted,x,k,r,m);
    check(row,x,k,r,m);
    rows.push(row);
  }
  assert.equal(digest(inputs),before);
  const isolated=[];
  for(const k of isolatedIds(inputs))for(let r=1;r<rounds;r++)for(let j=0;j<methods.length;j++){
    const x=inputs[k],m=at(k,r,j);
    const req=JSON.stringify(safe([x,k,r,m]));
    const out=execFileSync(process.execPath,[__filename,"isolated"],{input:req,encoding:"utf8"});
    const row=JSON.parse(out);
    check(row,x,k,r,m);
    isolated.push(row);
  }
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,"cases.json"),JSON.stringify(meta,null,2)+"\n");
  const save=(key,rr)=>fs.writeFileSync(path.join(dir,key+".json"),"[\n"+rr.map(x=>JSON.stringify(x)).join(",\n")+"\n]\n");
  for(let r=0;r<rounds;r++)save("round-"+r,rows.filter(row=>row[1]===r));
  save("isolated",isolated);
  return {cases:inputs.length,rows:rows.length,isolated:isolated.length,answers:sum(rows.concat(isolated).map(r=>r[6].length))};
}
function medians(samples){
  const out={};
  for(const m of methods){
    const rows=samples[m];
    assert.equal(rows.length,rounds-1);
    const med=f=>median(rows.map(f));
    out[m]={build:med(a=>a[5][0]),cold:med(a=>a[3]),total:med(a=>a[4])};
    out[m].totalMADFraction=med(a=>Math.abs(a[4]-out[m].total))/out[m].total;
    if(rows[0][6].length>1)out[m].warm=med(a=>(a[4]-a[3])/(a[6].length-1));
  }
  return out;
}
function aggregate(xs){
  const timing={},paired={},choices={};
  for(const m of methods){
    timing[m]={};
    for(const key of ["total","cold","warm","build","totalMADFraction"]){
      const values=xs.map(x=>x.times[m][key]).filter(Number.isFinite);
      if(values.length)timing[m][key]=stats(values);
    }
  }
  for(const m of [...algorithms,"weighted"]){
    paired[m]={};
    for(const z of methods)if(z!==m){
      const ratios=xs.map(x=>x.times[z].total/x.times[m].total);
      paired[m][z]={wins:ratios.filter(v=>v>1).length,ties:ratios.filter(v=>v===1).length,
        medianMultiple:median(ratios),summedMultiple:sum(xs.map(x=>x.times[z].total))/sum(xs.map(x=>x.times[m].total))};
    }
  }
  for(const m of algorithms){
    const best=xs.map(x=>Math.min(...fixed.map(f=>x.times[arm(m,f)].total)));
    const eligible=xs.filter((x,j)=>x.times.weighted.total===best[j]).length;
    const table={};
    const category=(name,actual,proxy,cheapest,difference)=>{
      const z=table[name]??={actual:[],chosen:[],best:[],compileGap:[],overhead:[]};
      z.actual.push(actual);
      z.chosen.push(proxy);
      z.best.push(cheapest);
      z.compileGap.push(difference);
      z.overhead.push(proxy-cheapest);
    };
    const verdict=()=>({votes:zeros(),optimal:0,within10:0,compileTrue:0,declineTrue:0,
      compileFalse:0,declineFalse:0});
    const first=verdict(),last=verdict(),modes={};
    const policy={probes:0,updates:0,changed:0,promoted:0,weightedRequests:0,weightedWork:0,unstableStarts:0,unstablePaths:0};
    const ratio=[],regret=[],picked=[];
    for(const [j,x] of xs.entries()){
      const orders=x.rows[m],times=x.times,cheapest=best[j];
      const delta=Math.min(times.dispatch.total,times[arm(m,"projection")].total)-times.weighted.total;
      const profitable=delta>0;
      ratio.push(times[m].total/cheapest);
      regret.push(times[m].total-cheapest);
      const paths=orders.map(row=>row[6].map(t=>t[5][0][0]).join(""));
      policy.unstableStarts+=Number(new Set(paths.map(p=>p[0])).size>1);
      policy.unstablePaths+=Number(new Set(paths).size>1);
      for(const row of orders){
        const probes=row[6].map(y=>y[5][0]);
        const start=probes[0],end=probes.at(-1);
        for(const [obj,vote] of [[first,start],[last,end]]){
          obj.votes[vote]++;
          obj.optimal+=Number(times[arm(m,vote)].total===cheapest);
          obj.within10+=Number(times[arm(m,vote)].total<=1.1*cheapest);
          if(vote==="weighted")obj[profitable?"compileTrue":"compileFalse"]++;
          else obj[profitable?"declineFalse":"declineTrue"]++;
        }
        const price=times[arm(m,start)].total;
        const outcome=start==="weighted"?(profitable?"compileTrue":"compileFalse"):(profitable?"declineFalse":"declineTrue");
        category(outcome,row[4],price,cheapest,Math.abs(delta));
        picked.push(price/cheapest);
        policy.probes+=probes.length;
        policy.changed+=Number(probes.some(v=>v!==start));
        policy.promoted+=Number(start!=="weighted"&&probes.includes("weighted"));
        for(const [i,vote] of probes.entries()){
          const [mode,,compiled]=row[6][i];
          modes[mode]=(modes[mode]||0)+1;
          policy.weightedRequests+=Number(vote==="weighted");
          policy.weightedWork+=Number(mode==="weighted"&&compiled>0);
          if(i&&vote!==probes[i-1])policy.updates++;
        }
      }
    }
    const initialOutcomes={};
    for(const [key,z] of Object.entries(table)){
      assert.equal(z.actual.length,first[key]);
      initialOutcomes[key]={n:z.actual.length,adaptiveNs:stats(z.actual),selectedNs:stats(z.chosen),
        bestNs:stats(z.best),compileGapNs:stats(z.compileGap),opportunityNs:stats(z.overhead),
        sumOpportunityNs:sum(z.overhead)/(rounds-1),sumCompileGapNs:sum(z.compileGap)/(rounds-1)};
    }
    choices[m]={votes:xs.length*(rounds-1),weightedFastest:eligible,first,last,modes,policy,initialOutcomes,
      initialChoiceCost:stats(picked),actualCost:stats(ratio),signedExcessNs:stats(regret),
      summedRatio:sum(xs.map(x=>x.times[m].total))/sum(best),positiveExcessNs:sum(regret.map(a=>Math.max(0,a))),
      lostBy10:ratio.filter(v=>v>1.1).length,won:ratio.filter(v=>v<1).length};
  }
  const headToHead={};
  for(const [fresh,prior] of [["next","auto"],["nextHint","hint"]]){
    const support=Array(rounds).fill(0),cross={both:0,newOnly:0,priorOnly:0,neither:0};
    const differences=[];
    let ties=0;
    for(const x of xs){
      const price=row=>x.times[arm(fresh,row[6][0][5][0])].total;
      const best=Math.min(...fixed.map(f=>x.times[arm(fresh,f)].total));
      let wins=0;
      for(const [i,row] of x.rows[fresh].entries()){
        const baseline=x.rows[prior][i];
        assert.equal(row[1],baseline[1]);
        wins+=Number(row[4]<baseline[4]);
        ties+=Number(row[4]===baseline[4]);
        const a=price(row)===best,b=price(baseline)===best;
        cross[a?(b?"both":"newOnly"):(b?"priorOnly":"neither")]++;
      }
      support[wins]++;
      differences.push(x.times[prior].total-x.times[fresh].total);
    }
    headToHead[fresh]={support,ties,cross,savedNs:stats(differences),sumSavedNs:sum(differences)};
  }
  return {cases:xs.length,timing,paired,choices,headToHead};
}
function sensitivity(pairs){
  const before=sum(pairs.map(x=>x[0])),after=sum(pairs.map(x=>x[1]));
  return {programs:pairs.length,wins:pairs.filter(([b,a])=>a<b).length,ties:pairs.filter(([b,a])=>a===b).length,
    multiple:stats(pairs.map(([b,a])=>b/a)),omitOne:stats(pairs.map(([b,a])=>(before-b)/(after-a)))};
}
function boardScores(xs){
  const groups=new Map();
  for(const x of xs){
    const id=x.family+"/"+x.index;
    if(!groups.has(id))groups.set(id,[]);
    groups.get(id).push(x);
  }
  const prices=[];
  for(const group of groups.values()){
    assert.equal(new Set(group.map(x=>x.regime)).size,5);
    prices.push(Object.fromEntries(methods.map(m=>[m,sum(group.map(x=>x.times[m].total))])));
  }
  assert.equal(prices.length,20);
  return {next:sensitivity(prices.map(x=>[x.auto,x.next])),
    nextHint:sensitivity(prices.map(x=>[x.hint,x.nextHint]))};
}
function report(seed,inputs,dir){
  const records={};
  const load=k=>{
    const record=fs.readFileSync(path.join(dir,k+".json"),"utf8");
    records[k]=createHash("sha256").update(record).digest("hex");
    return JSON.parse(record);
  };
  const meta=load("cases");
  assert.equal(meta.seed,seed);
  assert.equal(meta.rounds,rounds);
  assert.deepEqual(meta.methods,methods);
  assert.match(meta.affinity,/^\d+$/);
  for(const k of ["node","cpu","kernel"])assert.ok(meta[k]&&typeof meta[k]==="string");
  assert.deepEqual(meta.cases,pack(inputs));
  const set=()=>Object.fromEntries(methods.map(m=>[m,[]]));
  const data=inputs.map(({descriptor,family,regime,index},k)=>({k,family,regime,index,descriptor,rows:set()}));
  let requests=0,rejections=0,trajectories=0;
  for(let r=0;r<rounds;r++){
    const rows=load("round-"+r);
    assert.equal(rows.length,inputs.length*methods.length);
    let q=0;
    for(const k of order(seed,inputs,r))for(let j=0;j<methods.length;j++){
      const m=at(k,r,j),row=rows[q++],x=inputs[k];
      check(row,x,k,r,m);
      trajectories++;
      requests+=row[6].length;
      if(r)data[k].rows[m].push(row);
      if(!r&&x.index===0)rejections+=mutations(row,x);
    }
  }
  for(const item of data)item.times=medians(item.rows);
  const isolated=load("isolated");
  const processFirst={};
  let a=0;
  for(const k of isolatedIds(inputs)){
    const x=inputs[k],sample=set();
    for(let r=1;r<rounds;r++)for(let j=0;j<methods.length;j++){
      const m=at(k,r,j),row=isolated[a++];
      check(row,x,k,r,m);
      sample[m].push(row);
      trajectories++;
      requests+=row[6].length;
    }
    processFirst[x.family]=medians(sample);
  }
  assert.equal(a,isolated.length);
  const variable=data.filter(x=>x.family!=="rail"&&x.regime!=="deep");
  const parts=(xs,key)=>Object.fromEntries([...new Set(xs.map(x=>x[key]))].map(tag=>[tag,aggregate(xs.filter(x=>x[key]===tag))]));
  const extreme=data.filter(x=>x.regime==="deep");
  return {requests,trajectories,rejections,records,processFirst,
    boards:boardScores(variable),variable:aggregate(variable),byFamily:parts(variable,"family"),bySchedule:parts(variable,"regime"),
    deep:aggregate(extreme),rail:aggregate(data.filter(x=>x.family==="rail")),
    perCase:data.map(({rows,...x})=>({...x,choices:Object.fromEntries(algorithms.map(m=>[m,rows[m].map(row=>row[6].map(y=>y[5][0][0]).join(""))]))}))};
}
function selfTest(){
  const check=sensitivity([[12,6],[8,8],[10,20]]);
  assert.equal(check.wins,1);
  assert.equal(check.ties,1);
  assert.deepEqual(check.multiple,{low:0.5,median:1,high:2});
  assert.deepEqual(check.omitOne,{low:18/28,median:22/26,high:20/14});
  assert.equal(median([0,2,2,8,16,99]),5);
  assert.equal(median([19,2,7,1,4]),4);
  const orders=methods.map((_,i)=>methods.map((_,j)=>at(0,i+1,j)));
  const adjacent=orders.flatMap(a=>a.slice(1).map((y,i)=>a[i]+"/"+y));
  for(let i=0;i<methods.length;i++){
    assert.equal(new Set(orders.map(a=>a[i])).size,methods.length);
    assert.equal(new Set(orders[i]).size,methods.length);
  }
  assert.equal(new Set(adjacent).size,methods.length*(methods.length-1));
  const samples={};
  for(const [j,m] of methods.entries()){
    const total=[100,75,25,50,60,55,45,70][j];
    samples[m]=methods.map((_,i)=>{
      const t=total+[-3,4,-1,5,1,-6,2,-2][i];
      const plan=[m==="auto"?"dispatch":m==="nextHint"?"projection":"weighted","weighted"];
      return [0,i+1,m,15,t,[5,10,t-15],plan.map(p=>["weighted",0,3,0,0,[p]])];
    });
  }
  const times=medians(samples);
  assert.deepEqual(times.dispatch,{build:5,cold:15,total:100,totalMADFraction:0.025,warm:85});
  const {choices:{auto,hint,next,nextHint},paired,headToHead}=aggregate([{times,rows:samples}]);
  assert.equal(auto.first.declineFalse,8);
  assert.equal(auto.last.compileTrue,8);
  assert.equal(auto.policy.promoted,8);
  assert.equal(hint.first.compileFalse,8);
  assert.equal(hint.last.optimal,0);
  assert.equal(auto.initialOutcomes.declineFalse.sumOpportunityNs,50);
  assert.equal(auto.initialOutcomes.declineFalse.sumCompileGapNs,25);
  assert.equal(hint.initialOutcomes.compileFalse.sumOpportunityNs,25);
  assert.equal(auto.summedRatio,1.2);
  assert.equal(hint.summedRatio,2.2);
  assert.equal(paired.weighted.dispatch.medianMultiple,2);
  assert.equal(next.first.compileTrue,8);
  assert.equal(nextHint.first.declineTrue,8);
  assert.equal(nextHint.first.optimal,8);
  assert.equal(headToHead.next.cross.newOnly,8);
  assert.equal(headToHead.nextHint.cross.newOnly,8);
  assert.equal(headToHead.next.sumSavedNs,15);
  assert.equal(headToHead.nextHint.sumSavedNs,-15);
  assert.equal(headToHead.next.support.at(-1),1);
  assert.equal(headToHead.nextHint.support[0],1);
}
function main(){
  const [mode,file,dir]=process.argv.slice(2);
  assert.ok(["isolated","measure","replay","verify"].includes(mode));
  const weighted=mode==="verify"?null:{old:require("../../web/weighted.js"),next:require("../selector.js")};
  if(mode==="isolated")return measure(weighted,...JSON.parse(fs.readFileSync(0,"utf8"),revive));
  selfTest();
  const seed=fs.readFileSync(file,"utf8").trim();
  assert.match(seed,/^[0-9a-f]{64}$/);
  const inputs=cases(seed);
  assert.equal(new Set(inputs.map(x=>x.descriptor)).size,inputs.length);
  if(mode==="verify")return report(seed,inputs,dir);
  if(mode==="replay"){
    let requests=0;
    const before=digest(inputs),signature=digest(pack(inputs));
    for(const [k,x] of inputs.entries())for(const m of methods){
      check(measure(weighted,x,k,1,m),x,k,1,m);
      requests+=x.queries.length;
    }
    assert.equal(digest(inputs),before);
    return {requests,signature};
  }
  return measureAll(seed,weighted,inputs,dir);
}
console.log(JSON.stringify(main(),null,2));
