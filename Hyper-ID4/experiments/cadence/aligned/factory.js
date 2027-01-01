"use strict";
const Cadence=require("../web/cadence.js");
const History=require("../../chronicle/web/history.js");
const limit=1n<<4096n;
const gcd=(x,y)=>y?gcd(y,x%y):x;
function common(config,max){
  let value=1n;
  for(const c of config)for(const clock of [c,...c.lanes]){
    const p=BigInt(clock.period);
    value=value/gcd(value,p)*p;
    if(value>max||value>1n<<36n)return 0n;
  }
  const base=value;
  let k=1n;
  for(let i=2n;;i++){
    k=k/gcd(k,i)*i;
    if(base*k>max||base*k>1n<<36n)return value;
    value=base*k;
  }
}
function equal(a,b){
  for(let k=0;k<a.length;k++){
    const x=a[k],y=b[k];
    if(x.turn!==y.turn)return false;
    for(let i=0;i<x.q.length;i++)if(x.q[i]!==y.q[i])return false;
  }
  return true;
}
function extend(old,now,n){
  const last=now+(now-old)*n;
  if(last>=limit)throw RangeError("factory clock or counter range");
  return last;
}
function combine(a,b,n=1n){
  a.calls+=b.calls*n;
  a.clocks+=b.clocks*n;
  a.blocks+=b.blocks;a.windows+=b.windows;a.records+=b.records;
  a.solo+=b.solo;a.rotation+=b.rotation;a.sparse+=b.sparse;
  a.bulk+=b.bulk;a.terms+=b.terms;
  a.repeatedCellTicks+=b.repeatedCellTicks;
  if(a.blocks>2000000)throw RangeError("event budget exhausted");
}
function create(spec){
  const p=Cadence.create(spec),{config,initial,edit}=p;
  const budget=128n*BigInt(Math.min(...config.map(c=>c.period)));
  const period=common(config,budget);
  function advance(s,delta,watch){
    const probe=period&&typeof delta==="bigint"&&delta>4n*budget&&delta<limit;
    const a=p.advance(s,probe?period+delta%period:delta,watch);
    const w=a.work;
    w.alignedCellTicks=0n;
    if(!probe)return a;
    const stop=s.t+delta;
    if(stop>=limit)throw RangeError("factory clock or counter range");
    if(a.hit)return a;
    const b=p.advance(a.state,period,watch);
    const before=a.state.cells,after=b.state.cells;
    const left=stop-b.state.t;
    if(!b.hit&&equal(before,after)){
      const copies=left/period,residue=Number(copies%16n);
      for(let j=0;j<before.length;j++){
        const x=before[j],y=after[j];
        y.bus=(y.bus+(y.bus-x.bus)*residue)&15;
        y.idle=extend(x.idle,y.idle,copies);
        for(let i=0;i<x.q.length;i++){
          y.blocked[i]=extend(x.blocked[i],y.blocked[i],copies);
          y.shipped[i]=extend(x.shipped[i],y.shipped[i],copies);
        }
      }
      b.state.t=stop;
      combine(w,b.work,1n+copies);
      w.alignedCellTicks=left*BigInt(config.length);
      w.repeatedCellTicks+=w.alignedCellTicks;
      b.work=w;
      return b;
    }
    combine(w,b.work);
    if(b.hit){b.work=w;return b}
    const c=p.advance(b.state,left,watch);
    combine(w,c.work);
    c.work=w;
    return c;
  }
  return Object.freeze({config,initial,edit,advance,scalar:p.scalar,direct:p.direct,
    get images(){return p.images},trace:p.trace,history:()=>History.create(initial(),(s,n)=>advance(s,n).state,edit)});
}
module.exports=Object.freeze({create,demo:Cadence.demo});
