"use strict";
const {ensure}=require("../../mosaic/web/schema.js");
const {charge,Refusal}=require("../../helix/web/clock.js");
const {binary}=require("../../residue/web/memory.js");
const {volume}=require("../../residue/web/discover.js");

const identity=n=>Array.from({length:n},(_,j)=>1<<j);
function product(A,B){
  return A.map(row=>{
    let y=0;
    for(let z=row;z;z&=z-1)y^=B[31-Math.clz32(z&-z)];
    return y;
  });
}
function index(M,budget){
  const w=M.length,seen=new Map();
  let P=identity(w);
  for(let k=0;k<=w+256;k++){
    charge(budget,"work",1+w*(w+1));
    const key=P.join(","),a=seen.get(key);
    if(a!==undefined){
      if(k-a>256)break;
      ensure(a<=w,"binary index");
      return {a,r:k-a};
    }
    charge(budget,"space",2*w+2);
    seen.set(key,k);
    P=product(M,P);
  }
  throw new Refusal("binary period");
}
function pack(matrix){
  const w=matrix.length,stride=w+1;
  const words=new Int32Array(stride*Math.ceil(w/4));
  for(let i=0;i<w;i++)for(let j=0;j<stride;j++)
    words[(i>>2)*stride+j]|=matrix[i][j]<<((i&3)*8);
  return words;
}
function finite(i,{sources,incoming},{nodes,wires},s,budget){
  const home=sources[i],ids=incoming[i],w=nodes[i].width;
  charge(budget,"work",ids.length+1);
  const {head,span:period,entries,deliveries}=volume(home,sources,wires,ids,s);
  const total=entries+deliveries;
  if(total>BigInt(budget.tape))throw new Refusal("tape limit");
  const n=Number(total),size=(w+1)*Math.ceil(w/4);
  charge(budget,"tape",n);
  charge(budget,"space",n*10+Number(entries)*(w+size)+w*4);
  charge(budget,"work",n*(5+Math.ceil(Math.log2(n+1)))+Number(entries)*3*w*(w+1));
  const tape=[],end=head+period,cache=new Map();
  for(let k=1n;k<=entries;k++){
    const [t,index]=home.completion(k),matrix=home.ops[index].matrix;
    if(!cache.has(matrix))cache.set(matrix,{bits:binary(matrix),words:pack(matrix)});
    tape.push({t,j:-1,row:cache.get(matrix)});
  }
  for(const j of ids){
    const {from,action,every,phase}=wires[j],d=BigInt(every);
    const src=sources[from],limit=src.at(end).pulses;
    for(let k=d-(s.parts[from].pulses+BigInt(phase))%d;k<=limit;k+=d){
      tape.push({t:src.arrival(k),j,action});
    }
  }
  ensure(tape.length===n&&tape.every(e=>e.t>0n&&e.t<=end),"finite tape");
  tape.sort((a,b)=>a.t<b.t?-1:a.t>b.t?1:a.j-b.j);
  let cut=0,M=identity(w),prefix=0,lap=0;
  for(const e of tape){
    const cost=e.row?1+size+w:1;
    if(e.t<=head){cut++;prefix+=cost;continue}
    lap+=cost;
    if(e.row)M=product(e.row.bits,M);
    else if(e.action.op==="set")M[e.action.digit]=0;
  }
  const {a,r}=index(M,budget),warm=BigInt(4*a),span=BigInt(16*r);
  const replay=prefix+(4*a+16*r)*lap;
  charge(budget,"work",replay);
  function advance(x,t){
    let y=x.slice(),z=Array(w);
    function run(from,to){
      for(let k=from;k<to;k++){
        const e=tape[k];
        if(e.row){
          const A=e.row.words;
          for(let j=0,b=0;j<w;j+=4,b+=w+1){
            let h=A[b+w];
            for(let l=0;l<w;l++)h=(h+Math.imul(A[b+l],y[l]))&0x0f0f0f0f;
            for(let l=0;l<4&&j+l<w;l++)z[j+l]=h>>>(8*l)&15;
          }
          const tmp=y;y=z;z=tmp;
        }else{
          const {op,digit:j,value:v}=e.action;
          y[j]=op==="xor"?y[j]^v:op==="set"?v|0:(y[j]+v)&15;
        }
      }
    }
    const elapsed=t>head?t-head:0n,laps=elapsed/period,until=t-laps*period;
    const count=Number(laps<warm?laps:warm+(laps-warm)%span);
    let last=0;
    while(last<n&&tape[last].t<=until)last++;
    if(count){
      run(0,cut);
      for(let k=0;k<count;k++)run(cut,n);
      run(cut,last);
    }else run(0,last);
    return y;
  }
  const info={type:"Finite",head,period,a,r,entries,deliveries,ops:n,replay};
  const proof={...info,M,cut,events:tape.map(({t,j})=>[t,j])};
  return {advance,proof,info,guard:false,settle:head+warm*period};
}
module.exports={finite};
