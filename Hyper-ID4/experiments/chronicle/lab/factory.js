"use strict";
const assert=require("node:assert/strict");
const os=require("node:os");
const F=require("../app/factory.js");
const seed=process.argv[2]===undefined?7750188:Number(process.argv[2]);
assert(Number.isInteger(seed)&&seed>=0&&seed<=4294967295);
let r=seed;
function random(n){
  r=(Math.imul(1664525,r)+1013904223)>>>0;
  return Math.floor(r/4294967296*n);
}
function median(rows){
  const a=rows.slice().sort((x,y)=>x-y);
  return (a[(a.length-1)>>1]+a[a.length>>1])/2;
}
function program(size,requests,horizon,irregular){
  const channel=period=>({period,phase:random(period)});
  const cells=Array.from({length:size},()=>{
    const base=10+random(9);
    const period=k=>k*base+(irregular?random(base):0);
    return {...channel(period(6)),lanes:[12,15,20].map(k=>({...channel(period(k)),capacity:4+random(6)}))};
  });
  const points=Array.from({length:requests},(_,i)=>Math.floor(horizon*(i+1)/requests));
  const queries=points.map((t,i)=>{
    const cell=random(size);
    const edit={cell,enabled:!!random(2)};
    if(random(4))edit.lane=random(3);
    return {dt:BigInt(t-(points[i-1]||0)),edit:i===0?null:edit};
  });
  return {cells,queries};
}
function episode(program,mode){
  const start=process.hrtime.bigint();
  const p=F.create(program.cells);
  const states=[];
  let state=p.initial(),blocks=0,records=0,repeated=0n;
  const routes={scheduled:0,epochs:0,projected:0};
  for(const {dt,edit} of program.queries){
    if(edit)state=p.edit(state,edit);
    const result=p[mode](state,dt);
    states.push(result.state);
    state=result.state;
    for(const k in routes)routes[k]+=result.work[k];
    blocks+=result.work.blocks;
    records+=result.work.records;
    repeated+=result.work.repeatedCellTicks;
  }
  const ns=Number(process.hrtime.bigint()-start);
  return {ns,states,routes,blocks,records,repeated:String(repeated)};
}
function panel(size,requests,horizon,irregular=false){
  const spec=program(size,requests,horizon,irregular);
  const series={advance:[],reference:[]};
  let a,b;
  for(let i=-2;i<8;i++){
    if(i%2){a=episode(spec,"advance");b=episode(spec,"reference")}
    else{b=episode(spec,"reference");a=episode(spec,"advance")}
    assert.deepEqual(a.states,b.states);
    if(i>=0){series.advance.push(a.ns);series.reference.push(b.ns)}
  }
  const ratios=series.advance.map((v,i)=>series.reference[i]/v);
  return {size,requests,horizon,irregular,ns:series,advanceMedianNs:median(series.advance),
    referenceMedianNs:median(series.reference),pairedMedian:median(ratios),wins:ratios.filter(x=>x>1).length,
    eventBatches:b.blocks,advanceBlocks:a.blocks,routes:a.routes,records:a.records,repeatedCellTicks:a.repeated};
}
const rows=[];
for(const size of [1,4,16,64])rows.push(panel(size,1,360000));
rows.push(panel(1,1,8640000));
for(const n of [8,24,128,512])rows.push(panel(4,n,360000));
rows.push(panel(4,8,360000,true));
console.log(JSON.stringify({seed,node:process.version,cpu:os.cpus()[0].model,rows},null,2));
