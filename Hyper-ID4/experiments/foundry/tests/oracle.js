"use strict";
const assert=require("node:assert/strict");
const Dense=require("../../dispatch/web/compiler.js");

function reference(a,start,budget,controls,measure=false){
  const dense=Dense.compile(a.devices,a.wires,"dense");
  const {pc,regs,flags}=start[0];
  function step(s,n){
    const r=dense.run(s,n);
    assert(!r.hits[0]&&r.elapsed===n&&r.work.steps===n&&!r.work.folded);
    return r.states;
  }
  const key=ram=>controls.map(i=>ram[i]).join("/");
  const prior=new Map(),at=[0];
  let s=start;
  while(!prior.has(key(s[0].ram))){
    prior.set(key(s[0].ram),at.length-1);
    let n=0;
    do{
      s=step(s,1);
      assert(++n<=256);
    }while(s[0].pc!==pc);
    assert(s[0].regs===regs&&s[0].flags===flags&&at.length<=256);
    at.push(at.at(-1)+n);
  }
  const end=at.length-1,begin=prior.get(key(s[0].ram)),span=at[end]-at[begin],len=end-begin;
  const left=budget-BigInt(measure?end:at[end]);
  assert(left>=0n);
  const laps=left/BigInt(measure?len:span),extra=Number(left%BigInt(measure?len:span));
  const ticks=measure?at[begin+extra]-at[begin]:extra;
  const more=at.findLastIndex(t=>t<=at[begin]+ticks)-begin;
  const initial=s[0].ram,vars=initial.flatMap((_,i)=>controls.includes(i)?[]:[i]);
  const basis=[-1,...vars].map(j=>initial.map((x,i)=>controls.includes(i)?x:Number(i===j)));
  const advance=ram=>step([{pc,regs,flags,ram}],span)[0].ram;
  const images=basis.map(advance);
  function evalAt(points,x){
    return points[0].map((value,j)=>{
      for(let k=1;k<points.length;k++)value+=x[vars[k-1]]*(points[k][j]-points[0][j]);
      return value&15;
    });
  }
  assert.deepEqual(evalAt(images,initial),advance(initial));
  let points=basis;
  for(const bit of laps.toString(2)){
    points=points.map(x=>evalAt(points,x));
    if(bit==="1")points=points.map(x=>evalAt(images,x));
  }
  const ram=evalAt(points,initial);
  return {states:step([{pc,regs,flags,ram}],ticks),elapsed:BigInt(at[end]+ticks)+laps*BigInt(span),
    rounds:BigInt(end+more)+laps*BigInt(len),partial:at[begin]+ticks-at[begin+more]};
}
module.exports={reference};
