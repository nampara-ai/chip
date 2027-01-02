"use strict";
const {charge,Refusal}=require("../../helix/web/clock.js");
const {powers}=require("../../helix/web/fiber.js");
const {volume}=require("./discover.js");
const list=(n,f)=>Array.from({length:n},(_,j)=>f(j));
const eye=w=>list(w,i=>list(w+1,j=>+(i===j)));
function arithmetic(w,bits,budget){
  const mask=2**bits-1,size=4,base=4096;
  const low=new Uint32Array(w),high=new Uint32Array(w);
  function small(A,B){
    charge(budget,"work",w*w);
    for(let i=0;i<w;i++){
      let l=0,h=0;
      for(let j=0;j<=w;j++){
        const b=B[i][j];
        l|=(b&1)<<j;
        h|=(b>>1&1)<<j;
      }
      low[i]=l;high[i]=h;
    }
    const out=Array(w);
    for(let i=0;i<w;i++){
      let l=(A[i][w]&1)<<w,h=(A[i][w]>>1&1)<<w;
      for(let j=0;j<w;j++){
        const a=A[i][j];
        if(a&1){
          h^=(l&low[j])^high[j];
          l^=low[j];
        }
        if(a&2)h^=low[j];
      }
      const r=out[i]=Array(w+1);
      for(let j=0;j<=w;j++)r[j]=(l>>j&1)+2*(h>>j&1);
    }
    return out;
  }
  const count=Math.ceil((w+1)/size),tmp=new Float64Array(w*count);
  const price=w*w*count;
  function multiply(A,B){
    charge(budget,"work",price);
    for(let i=0;i<w;i++){
      for(let g=0;g<count;g++){
        let x=0;
        for(let k=Math.min(w,(g+1)*size-1);k>=g*size;k--)x=base*x+(B[i][k]&mask);
        tmp[g*w+i]=x;
      }
    }
    const result=list(w,()=>Array(w+1));
    for(let i=0;i<w;i++){
      for(let g=0;g<count;g++){
        let x=0;
        for(let k=0;k<w;k++)x+=(A[i][k]&mask)*tmp[g*w+k];
        for(let j=g*size;j<=w&&j<(g+1)*size;j++){
          result[i][j]=x&mask;
          x=Math.floor(x/base);
        }
      }
      result[i][w]=(result[i][w]+A[i][w])&mask;
    }
    return result;
  }
  function apply(M,x){
    return M.map(row=>{
      let v=row[w];
      for(let j=0;j<w;j++)v+=row[j]*x[j];
      return v&mask;
    });
  }
  return {multiply:bits===2?small:multiply,apply,mask};
}
function ranges(home,w,multiply,budget){
  const pre=BigInt(home.ops.length)-home.rounds,cache=new Map();
  function get(a,n){
    if(!n)return;
    if(a>=pre)a=pre+(a-pre)%home.rounds;
    if(n===1n)return home.ops[Number(a)].matrix;
    const id=n*BigInt(home.ops.length)+a;
    if(cache.has(id))return cache.get(id);
    charge(budget,"space",1+w*(w+1));
    const half=n>>1n;
    const M=multiply(get(a+half,n-half),get(a,half));
    cache.set(id,M);
    return M;
  }
  return get;
}
function coefficients(ids){
  const n=ids.length;
  const terms=[{ids:[],factor:(n-1)*(n-2)/2}];
  for(let j=0;j<n;j++){
    terms.push({ids:[ids[j]],factor:2-n});
    for(let i=0;i<j;i++)terms.push({ids:[ids[i],ids[j]],factor:1});
  }
  return terms;
}
function series(i,system,program,s,budget,bits){
  const {sources,incoming}=system,{wires}=program,home=sources[i],w=s.parts[i].x.length;
  const {multiply,apply,mask}=arithmetic(w,bits,budget);
  const range=ranges(home,w,multiply,budget);
  const inputs=incoming[i];
  charge(budget,"work",inputs.length**2);
  charge(budget,"space",inputs.length**2);
  const terms=coefficients(inputs).filter(t=>t.factor&mask),parts=[];
  let ops=0,maximum=0n;
  for(const term of terms){
    const {head,span,deliveries}=volume(home,sources,wires,term.ids,s),end=head+span;
    const total=home.at(end).rounds;
    if(total>maximum)maximum=total;
    if(deliveries>BigInt(budget.tape))throw new Refusal("pair limit");
    const n=Number(deliveries);
    charge(budget,"tape",n);
    charge(budget,"space",4*n+2*w*(w+1));
    charge(budget,"work",n*(w+Math.ceil(Math.log2(n+1)))+w**3);
    const events=[];
    for(const j of term.ids){
      const wire=wires[j],source=sources[wire.from],a=wire.action,d=BigInt(wire.every);
      if(a.op!=="xor"&&a.op!=="add")throw new Refusal("unsupported actuator");
      const h=s.parts[wire.from].pulses+BigInt(wire.phase),limit=source.at(end).pulses;
      const sign=a.op==="xor"&&a.value%2?-1:1;
      for(let k=d-h%d;k<=limit;k+=d)events.push({j,t:source.arrival(k),a,sign});
    }
    events.sort((a,b)=>a.t<b.t?-1:a.t>b.t?1:a.j-b.j);
    const stride=Math.max(1,Math.ceil(Math.sqrt(n))),marks=[];
    function product(lo,hi){
      let M=eye(w),pos=home.at(lo).rounds;
      for(let index=0;index<n;index++){
        const e=events[index];
        if(e.t<=lo||e.t>hi)continue;
        const next=home.at(e.t).rounds;
        e.gap=range(pos,next-pos);
        if(e.gap)M=multiply(e.gap,M);
        pos=next;
        const k=e.a.digit;
        if(e.sign<0)M[k]=M[k].map(a=>-a&mask);
        M[k][w]=(M[k][w]+e.a.value)&mask;
        if(index%stride===stride-1){
          charge(budget,"space",w*(w+1)+2);
          marks.push({t:e.t,index:index+1,matrix:M.map(r=>r.slice())});
        }
      }
      const tail=range(pos,home.at(hi).rounds-pos);
      return tail?multiply(tail,M):M;
    }
    const start=product(0n,head),matrix=product(head,end);
    Object.assign(term,{head,span,start,matrix,n});
    const power=powers(matrix,bits);
    ops+=n;
    function advance(x,t){
      const warm=t<head;
      const r=warm?t:head+(t-head)%span;
      let y=warm?x.slice():power(apply(start,x),(t-head)/span).map(v=>v&mask);
      let last=warm?0n:head;
      let first=0,stop=marks.length;
      while(first<stop){
        const mid=(first+stop)>>>1;
        if(marks[mid].t<=r)first=mid+1;
        else stop=mid;
      }
      const mark=marks[first-1];
      let index=0;
      if(mark&&mark.t>last){
        y=apply(mark.matrix,y);
        last=mark.t;
        index=mark.index;
      }
      for(;index<n;index++){
        const e=events[index];
        if(e.t>r)break;
        if(!warm&&e.t<=head)continue;
        if(e.gap)y=apply(e.gap,y);
        const j=e.a.digit;
        y[j]=(e.sign*y[j]+e.a.value)&mask;
        last=e.t;
      }
      const a=home.at(last).rounds,b=home.at(r).rounds;
      if(b>a){
        const tail=plain(a,b,false);
        y=apply(tail,y);
      }
      return y;
    }
    parts.push(advance);
  }
  const plain=require("../../lattice/web/gaps.js").gaps(home,w,maximum,budget);
  function advance(x,t){
    const y=Array(w).fill(0);
    for(let i=0;i<terms.length;i++){
      const z=parts[i](x,t);
      for(let j=0;j<w;j++)y[j]=(y[j]+terms[i].factor*z[j])&mask;
    }
    return y;
  }
  return {terms,advance,ops};
}
module.exports={arithmetic,series,coefficients};
