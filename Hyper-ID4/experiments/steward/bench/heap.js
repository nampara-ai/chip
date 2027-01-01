"use strict";
const assert=require("node:assert/strict");
const {execFileSync}=require("node:child_process");
const {hash,host,stats}=require("../../weave/bench/race.js");
const {load,read,methods,run,audit}=require("./race.js");
const fields=["heapUsed","external","arrayBuffers","rss"];
const sequence=Array.from({length:16},(_,i)=>methods[((i>>2)+i)%4]);
function sample(set,ledger,method,timed){
  const plans=[];
  function build(){
    for(const [i,g] of set.entries()){
      const {digest}=run(g,method,false,plans);
      assert.equal(digest,ledger.data.commits[4*i+methods.indexOf(method)]);
    }
  }
  function readout(phase){
    if(!timed)return [[10,3,2,30],[18,4,3,35],[11,3,2,34]][phase];
    global.gc();
    global.gc();
    const x=process.memoryUsage();
    return fields.map(k=>x[k]);
  }
  build();
  plans.length=0;
  const initial=readout(0);
  build();
  assert.equal(plans.length,set.length);
  const retained=readout(1);
  const slots=plans.reduce((n,p)=>n+(p.info().live??0),0);
  plans.length=0;
  const released=readout(2);
  return {method,initial,retained,released,slots,machine:timed?host():null};
}
function collect(set,ledger,src,file,timed){
  const rows=[];
  for(const method of sequence){
    if(timed)rows.push(JSON.parse(execFileSync(process.execPath,["--expose-gc",__filename,"one",src,file,method])));
    else rows.push(rows.find(x=>x.method===method)||sample(set,ledger,method,false));
  }
  const data={ledger:ledger.digest,rows,fields};
  return {digest:hash(data),data};
}
function validate(ledger,summary,result){
  const {digest,data}=result;
  assert.equal(hash(data),digest);
  assert.equal(data.ledger,ledger.digest);
  assert.equal(summary.digest,ledger.digest);
  assert.deepEqual(data.fields,fields);
  assert.deepEqual(data.rows.map(r=>r.method),sequence);
  for(const x of data.rows){
    assert.deepEqual(x.machine,ledger.data.machine);
    const slots=k=>summary.panel[k].work[x.method].slots;
    assert.equal(x.slots,slots("original")+slots("churn"));
    for(const row of [x.initial,x.retained,x.released]){
      assert(row.length===fields.length&&row.every(v=>Number.isSafeInteger(v)&&v>=0));
      assert(row[1]>=row[2]);
    }
  }
}
function report(ledger,summary,record){
  validate(ledger,summary,record);
  const output={};
  for(const m of methods){
    const rows=record.data.rows.filter(x=>x.method===m);
    output[m]={};
    for(const [i,k] of fields.entries()){
      output[m][k]={retained:stats(rows.map(x=>x.retained[i]-x.initial[i])),
        drift:stats(rows.map(x=>x.released[i]-x.initial[i])),released:stats(rows.map(x=>x.retained[i]-x.released[i]))};
    }
  }
  const faults=[d=>d.ledger="bad",d=>d.rows.pop(),d=>d.rows[0].slots++,d=>d.fields.reverse(),
    d=>d.rows[1].retained[1]=0,d=>d.rows[0].initial[0]=-1,d=>d.rows[0].released[3]=1.5];
  for(const corrupt of faults){
    const data=structuredClone(record.data);
    corrupt(data);
    assert.throws(()=>validate(ledger,summary,{data,digest:hash(data)}),assert.AssertionError);
  }
  return {output,digest:record.digest,faults:faults.length};
}
const [mode,src,file,arg,summary]=process.argv.slice(2),set=load(src);
const ledger=mode==="dev"?read(file).ledger:read(file);
audit(set,ledger,mode!=="dev");
if(mode==="one")console.log(JSON.stringify(sample(set,ledger,arg,true)));
else if(mode==="measure")console.log(JSON.stringify(collect(set,ledger,src,file,true)));
else if(mode==="verify")console.log(JSON.stringify(report(ledger,read(summary),read(arg))));
else if(mode==="dev"){
  const heap=collect(set,ledger,src,file,false),memory=report(ledger,read(file).result,heap);
  for(const m of methods)assert.equal(memory.output[m].heapUsed.retained.median,8);
  console.log(JSON.stringify({heap,memory}));
}else throw Error("action");
