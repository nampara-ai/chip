"use strict";
const {charge}=require("../../helix/web/clock.js");
const {ensure}=require("../../mosaic/web/schema.js");
const {execute}=require("../../helix/web/fiber.js");
const {gcd}=require("./phases.js");
const sequence=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const encode=x=>x.reduceRight((s,v)=>16*s+v,0);
const decode=(x,w)=>sequence(w,j=>Math.floor(x/16**j)%16);
const mod=(x,m)=>(x%m+m)%m;
function stream(w,j,src,s){
  if(src.head||src.pulses!==1n)return;
  const d=BigInt(w.every);
  const k=d-(s.parts[w.from].pulses+BigInt(w.phase))%d;
  return {j,first:src.arrival(k),span:src.period*d,op:w.action};
}
function calendar(i,system,program,s,budget,ids){
  const home=system.sources[i],w=s.parts[i].x.length;
  if(ids.length!==2||home.head||home.period!==1n||home.rounds!==1n)return;
  const pair=ids.map(j=>{
    const wire=program.wires[j];
    return stream(wire,j,system.sources[wire.from],s);
  });
  if(!pair.every(Boolean))return;
  if(pair[0].span>pair[1].span)pair.reverse();
  const [short,long]=pair,a=short.span,b=long.span,g=gcd(a,b);
  const u=short.first,offset=mod(long.first-u-1n,b),warm=offset/a;
  const period=a/g*b,head=u+warm*a;
  const step=b%a*2n<=a?b%a:b%a-a;
  const N=16**w;
  charge(budget,"work",N*(w+1)**2*3);
  charge(budget,"space",N*5);
  const I=sequence(N,j=>j);
  const table=op=>I.map(j=>encode(execute([op],decode(j,w))));
  const H=table(home.ops[0]),A=table(short.op),B=table(long.op);
  function join(x,y){return x.map(k=>y[k])}
  function power(x,k){
    let out=I;
    while(k){
      if(k&1n)out=join(out,x);
      if(k>1n)x=join(x,x);
      k>>=1n;
    }
    return out;
  }
  const visited=new Map(),maps=[];
  let z=I,lead;
  for(;;){
    charge(budget,"work",N);
    const key=z.join(",");
    if(visited.has(key)){lead=visited.get(key);break}
    charge(budget,"space",N);
    charge(budget,"lifts",1);
    visited.set(key,maps.length);
    maps.push(z);
    z=join(z,H);
  }
  const mu=BigInt(lead),p=BigInt(maps.length-lead);
  const drift=n=>maps[Number(n<mu?n:mu+(n-mu)%p)];
  const cell=join(drift(a),A);
  function section(t,r,ends){
    if(r>t)return ends?join(drift(t),A):drift(t);
    if(r===t&&ends&&short.j<long.j)return join(join(drift(t),A),B);
    const v=join(join(drift(r),B),drift(t-r));
    return ends?join(v,A):v;
  }
  const ranges=[0n,a,a-1n,mu,a-mu,a-b%a].filter(t=>t>=0n&&t<=a);
  const turns=p/gcd(step<0n?-step:step,p);
  const parts=[];
  let r=offset%a,left=a/g,total=0n,combined=I;
  const q=b/a,blank=[power(cell,q-1n),power(cell,q)];
  while(left){
    let n=left;
    for(const edge of ranges)if(step>0n&&edge>r||step<0n&&edge<=r){
      const count=step>0n?(edge-1n-r)/step+1n:(r-edge)/(-step)+1n;
      if(n>count)n=count;
    }
    if(r<mu||a-1n-r<mu)n=1n;
    const size=(r+b)/a;
    const count=n<turns?n:turns;
    charge(budget,"work",N*12*Number(count)+N*4*n.toString(2).length);
    charge(budget,"space",N*(Number(count)+2));
    charge(budget,"tape",Number(count));
    const prefix=[I];
    for(let j=0n;j<count;j++){
      const v=r+j*step;
      ensure(v>=0n&&v<a&&(v+b)/a===size,"calendar partition");
      const first=section(a,v+1n,true);
      prefix.push(join(prefix.at(-1),join(first,blank[Number(size-q)])));
    }
    const fold=k=>join(power(prefix.at(-1),k/count),prefix[Number(k%count)]);
    const map=fold(n);
    parts.push({r,size,n,count,map,fold});
    combined=join(combined,map);
    total+=size*n;
    r=mod(r+step*n,a);
    left-=n;
  }
  ensure(total===period/a&&r===offset%a,"calendar closure");
  function advance(x,t){
    if(t<u)return decode(section(t,long.first,false)[encode(x)],w);
    let y=section(u,long.first,true)[encode(x)];
    if(t<head){
      const k=(t-u)/a;
      y=power(cell,k)[y];
      return decode(drift((t-u)%a)[y],w);
    }
    y=power(cell,warm)[y];
    y=power(combined,(t-head)/period)[y];
    let ticks=(t-head)%period;
    for(const part of parts){
      const span=a*part.size;
      if(ticks>=part.n*span){
        ticks-=part.n*span;
        y=part.map[y];
        continue;
      }
      const k=ticks/span;
      y=part.fold(k)[y];
      ticks%=span;
      const hit=part.r+k*step+1n;
      if(ticks<a)return decode(section(ticks,hit,false)[y],w);
      y=section(a,hit,true)[y];
      y=power(cell,ticks/a-1n)[y];
      return decode(drift(ticks%a)[y],w);
    }
    throw RangeError("calendar remainder");
  }
  const type="Calendar",runs=parts.map(({r,size,n,count})=>({r,size,n,count}));
  const proof={type,head,period,order:pair.map(x=>x.j),a,b,u,offset,step,mu,p,runs,combined};
  const ops=runs.reduce((s,r)=>s+Number(r.count),0);
  const info={type,head,period,ops,depth:w,compressed:true,runs:runs.length};
  return {advance,info,proof,guard:false,settle:head+4n*BigInt(w)*period};
}
module.exports={calendar};
