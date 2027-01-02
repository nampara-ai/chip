"use strict";
const {ensure}=require("../../mosaic/web/schema.js");
const {charge}=require("../../helix/web/clock.js");
const {execute,powers}=require("../../helix/web/fiber.js");
const {binary,step,bounded}=require("../../residue/web/memory.js");
const {eye,gcd,mul,power,stable,floors,weighted}=require("./floors.js");
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const vec=n=>Array(n).fill(0);
const same=(a,b)=>a.every((r,i)=>r.every((v,j)=>v===b[i][j]));
const apply=(M,x)=>M.map(r=>r.reduce((u,v,j)=>u+v*x[j],0)&15);
const col=(M,j,b)=>M.map(r=>r[j]*b&15);
function add(x,y,b=1){
  for(let j=0;j<x.length;j++)x[j]=(x[j]+b*y[j])&15;
  return x;
}
function geometry(home,w,edges,budget){
  const R=Number(home.rounds),n=home.ops.length,p=n-R;
  if(!R||!w)return;
  charge(budget,"space",(n+4)*w*w);
  charge(budget,"work",(2*n+w*w+20)*w**3);
  const rows=home.ops.map(r=>r.matrix.map(t=>t.slice(0,w)));
  const A=rows.slice(p).reduce((m,r)=>mul(r,m),eye(w));
  const {P,rank}=stable(A);
  const C=Array(n+1);
  C[n]=P;
  for(let j=n;j>p;j--)C[j-1]=mul(C[j],rows[j-1]);
  const initial=C.slice(0,p).concat([P]);
  for(let j=p;j>0;j--)initial[j-1]=mul(initial[j],rows[j-1]);
  const cycle=C.slice(p);
  let sets=0;
  charge(budget,"work",edges.length*(16+(n+2)*w));
  for(const {a:{op,digit,value}} of edges){
    if(op==="add")continue;
    if(op==="set")sets|=1<<digit;
    let divisor=16;
    for(let x=0;x<16;x++){
      const error=((op==="set"?value:x^value)-x-value)&15;
      if(error)divisor=Math.min(divisor,error&-error);
    }
    if(divisor<16)for(const group of [initial,cycle]){
      if(group.some(M=>M.some(r=>r[digit]*divisor&15)))return;
    }
  }
  const ker=binary(P).map((r,j)=>r^(1<<j));
  let span=step(list(w,i=>1<<i),ker,0,0);
  ensure(rank+span.length===w,"complement");
  const bits=rows.slice(p).map(binary),dims=[span.length];
  let depth=0;
  while(span.length){
    if(depth>=w)return;
    const before=span.length;
    charge(budget,"work",R*w*w*4);
    for(const M of bits)span=step(span,M,sets,0);
    dims.push(span.length);
    if(span.length>=before)return;
    depth++;
  }
  return {P,A,rank,depth,dims,cycle,initial,R,p};
}
function precompute(home,g,edges,budget){
  const {P,A,cycle,initial,R,p}=g,w=A.length,H=home.head,L=home.period;
  const bias=vec(w),base=vec(w);
  for(let j=0;j<p;j++)add(base,apply(initial[j+1],home.ops[j].matrix.map(r=>r[w])));
  for(let j=0;j<R;j++)add(bias,apply(cycle[j+1],home.ops[p+j].matrix.map(r=>r[w])));
  const regular=powers(A.map((r,j)=>r.concat(bias[j])));
  const ends=list(R,j=>home.completion(BigInt(p+j+1))[0]-H-1n).concat([L]);
  const before=list(p,j=>home.completion(BigInt(j+1))[0]-1n).concat([H]);
  const streams=[],single=[];
  let order=0;
  const rotations=[P];
  charge(budget,"space",64*w*w);
  charge(budget,"work",64*w**3);
  for(let k=1;k<=64;k++){
    const M=mul(A,rotations[k-1]);
    if(same(M,P)){order=k;break}
    rotations.push(M);
  }
  for(const {src,h,d,a:{digit,value}} of edges){
    if(!value)continue;
    let previous=h/d;
    for(let j=0;j<before.length;j++){
      const count=(src.at(before[j]).pulses+h)/d;
      add(base,col(initial[j],digit,value),Number((count-previous)&15n));
      previous=count;
    }
    const pulse=src.at(H).pulses;
    const lead=src.head>H?src.at(src.head).pulses:pulse;
    const next=k=>k+d-(h+k)%d;
    for(let k=next(pulse);k<=lead;k+=d){
      charge(budget,"tape",1);
      const t=src.arrival(k),lap=(t-H-1n)/L;
      const pos=Number(home.at(t).rounds-BigInt(p)-lap*BigInt(R));
      single.push({lap,v:col(cycle[pos],digit,value)});
    }
    if(!src.pulses)continue;
    const divisor=gcd(d,src.pulses),stride=src.period*(d/divisor);
    const size=Number(src.pulses/divisor);
    charge(budget,"tape",size);
    charge(budget,"work",size*(R+1)*(order||w**3));
    charge(budget,"space",size*4+(R+1)*w);
    const impulses=cycle.map(M=>col(M,digit,value));
    for(let q=0,k=next(lead);q<size;q++,k+=d){
      streams.push({first:src.arrival(k)-H,stride,impulses});
    }
  }
  function prefix(x,N){
    const y=regular(add(apply(initial[0],x),base),N);
    if(!N)return y;
    for(const {lap,v} of single)if(N>lap)add(y,apply(power(A,N-1n-lap),v));
    if(order){
      const period=BigInt(order),m=Number((N-1n)%period);
      for(let k=0;k<order&&BigInt(k)<N;k++){
        const sum=vec(w),offset=BigInt(k)*L;
        const count=(N-1n-BigInt(k))/period+1n;
        for(const {first,stride,impulses} of streams){
          const b=offset+stride-first;
          let low=floors(count,stride,L*period,b);
          for(let j=0;j<=R;j++){
            const high=floors(count,stride,L*period,b+ends[j]);
            if(high!==low)add(sum,impulses[j],high-low);
            low=high;
          }
        }
        add(y,apply(rotations[(m-k+order)%order],sum));
      }
    }else{
      for(const {first,stride,impulses} of streams){
        const b=stride-first;
        let low=b;
        for(let j=0;j<=R;j++){
          const high=b+ends[j],v=impulses[j];
          if(high!==low&&v.some(Boolean)){
            add(y,weighted(A,v,N,stride,L,high));
            add(y,weighted(A,v,N,stride,L,low),-1);
          }
          low=high;
        }
      }
    }
    return y;
  }
  return {prefix,order,streams:streams.length,single:single.length};
}
function observe(i,system,{wires},s,budget,total){
  const {sources,incoming}=system,home=sources[i],inputs=incoming[i],w=s.parts[i].x.length;
  const edges=inputs.map(j=>{
    const {from,phase,every,action}=wires[j];
    return {j,a:action,src:sources[from],h:s.parts[from].pulses+BigInt(phase),d:BigInt(every)};
  });
  const g=geometry(home,w,edges,budget);
  if(!g)return;
  const {depth,dims,R,A,P,rank}=g;
  const laps=4n*BigInt(depth),retain=4*depth*R;
  const c=bounded(home,sources,wires,inputs,budget,{depth,retain},{type:"Observer",A,P,rank,dims},total);
  if(!c)return;
  const capacity=c.rows+c.deliveries;
  charge(budget,"tape",capacity);
  charge(budget,"work",c.rows*w*(w+1)+c.deliveries*(1+Math.ceil(Math.log2(capacity+1))));
  const {prefix,order,streams,single}=precompute(home,g,edges,budget);
  Object.assign(c,{order,streams,single});
  function advance(x,t){
    const m=t<home.head?-1n:(t-home.head)/home.period-laps;
    const cut=m<0n?0n:home.head+m*home.period;
    let y=cut?prefix(x,m):x.slice();
    const a=home.at(cut).rounds,b=home.at(t).rounds;
    ensure(t-cut<=c.duration&&b-a<=BigInt(c.rows),"observer interval");
    const events=[];
    for(const e of edges){
      const lo=e.src.at(cut).pulses,hi=e.src.at(t).pulses;
      for(let k=lo+e.d-(lo+e.h)%e.d;k<=hi;k+=e.d)events.push({t:e.src.arrival(k),e});
    }
    ensure(events.length<=c.deliveries,"observer tape");
    events.sort((l,r)=>l.t<r.t?-1:l.t>r.t?1:l.e.j-r.e.j);
    const ops=[];
    let k=0;
    for(let n=a+1n;n<=b;n++){
      const [at,j]=home.completion(n);
      while(k<events.length&&events[k].t<at)ops.push(events[k++].e.a);
      ops.push(home.ops[j]);
    }
    while(k<events.length)ops.push(events[k++].e.a);
    return execute(ops,y);
  }
  const {head,period}=c;
  return {advance,guard:false,proof:c,settle:head+c.duration+4n*BigInt(w)*period,
    info:{type:c.type,head,period,depth,ops:capacity+single+streams,compressed:true,rank,order,streams,single}};
}
module.exports={observe,geometry};
