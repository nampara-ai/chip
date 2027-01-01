"use strict";
const {ensure}=require("../../mosaic/web/schema.js");
const {charge,Refusal}=require("../../helix/web/clock.js");
const F=require("../../helix/web/fiber.js");
const vec=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const eye=n=>vec(n,i=>vec(n+1,j=>+(i===j)));
const add=(x,y)=>x.map((a,i)=>(a+y[i])&15);
const sub=(x,y)=>x.map((a,i)=>(a-y[i])&15);
const dot=(row,v)=>v.reduce((s,x,j)=>s+x*row[j],0);
const linear=(m,x)=>m.map(row=>dot(row,x)&15);
const apply=(m,x)=>m.map(row=>(dot(row,x)+row[x.length])&15);
function through(r,m,mask){
  const w=m.length;
  return vec(w+1,j=>m.reduce((s,row,k)=>s+r[k]*row[j],j===w?r[w]:0)&mask);
}
function leaf(op,w){
  if(op.matrix)return {base:op.matrix,low:op.matrix.map(r=>r.map(x=>x&3)),terms:[]};
  const base=eye(w),low=eye(w),terms=[],k=op.digit,b=op.value;
  base[k][w]=b;
  low[k][w]=b&3;
  if(op.op==="set")base[k][k]=low[k][k]=0;
  if(op.op==="xor"){
    const slope=(b&4)?-1:1;
    base[k][k]=slope&15;
    low[k][k]=(b&1)?3:1;
    const delta=vec(4,u=>((u^b)-b-slope*u)&15);
    for(let x=0;x<16;x++){
      ensure(((base[k][k]*x+b+delta[x&3])&15)===(x^b),"invalid correction");
      ensure(((low[k][k]*x+b)&3)===((x^b)&3),"invalid quotient");
    }
    if(delta.some(Boolean))terms.push({row:eye(w)[k],table:delta.map(v=>vec(w,j=>j===k?v:0))});
  }
  return {base,low,terms};
}
function lower(ops,w,lo,hi,budget){
  const d=w+1;
  if(hi-lo===1){
    charge(budget,"work",2*d*d);
    return leaf(ops[lo],w);
  }
  const mid=Math.floor((lo+hi)/2),a=lower(ops,w,lo,mid,budget),b=lower(ops,w,mid,hi,budget);
  charge(budget,"work",2*d*d*d+5*d*d*(a.terms.length+b.terms.length));
  const base=b.base.map(r=>through(r,a.base,15));
  const low=b.low.map(r=>through(r,a.low,3));
  const grouped=new Map();
  function insert(row,table){
    const key=row.join(",");
    const old=grouped.get(key);
    if(old)old.table=table.map((v,j)=>add(old.table[j],v));
    else grouped.set(key,{row,table});
  }
  for(const {row,table} of a.terms)insert(row,table.map(v=>linear(b.base,v)));
  for(const {row,table} of b.terms)insert(through(row,a.low,3),table);
  const terms=Array.from(grouped.values()).filter(t=>t.table.some(v=>v.some(Boolean)));
  return {base,low,terms};
}
function check(ops,{base,low,terms},start){
  const w=start.length;
  for(let k=0;k<=w;k++){
    const x=start.map((a,i)=>(a+k*(i+1)+Number(i===k))&15);
    let y=apply(base,x);
    for(const t of terms)y=add(y,t.table[(dot(t.row,x)+t.row[w])&3]);
    const q=apply(low,x);
    const reference=F.execute(ops,x);
    ensure(y.every((v,i)=>v===reference[i]&&!((q[i]^v)&3)),"split composition");
  }
}
function response(t,matrix,low,entry,power,budget){
  const w=entry.length,d=w+1,shift=4**w;
  const observed=x=>(dot(t.row,x)+t.row[w])&3;
  const step=x=>low.map(r=>(dot(r,x)+r[w])&3);
  const trail=[entry.map(()=>0)],seen=new Map();
  let x=entry,key=0;
  charge(budget,"work",d*d*d);
  for(let i=0;i<d;i++){
    key=4*key+observed(x);
    x=step(x);
  }
  while(!seen.has(key)){
    charge(budget,"lifts",1);
    charge(budget,"work",2*d*d);
    seen.set(key,trail.length-1);
    trail.push(add(linear(matrix,trail.at(-1)),t.table[Math.floor(key/shift)]));
    key=4*(key%shift)+observed(x);
    x=step(x);
  }
  const lead=seen.get(key),span=trail.length-1-lead,p=BigInt(span),a=BigInt(lead);
  const offset=sub(trail.at(-1),power(trail[lead],p));
  const columns=vec(w,i=>power(vec(w,j=>Number(j===i)),p));
  const cycle=vec(w,i=>[...columns.map(v=>v[i]),offset[i]]);
  const jump=F.powers(cycle);
  function advance(n){
    if(n<a)return trail[Number(n)];
    const u=(n-a)%p,z=jump(trail[lead],(n-a)/p);
    return add(trail[lead+Number(u)],power(sub(z,trail[lead]),u));
  }
  return {proof:{...t,lead,span,cycle},advance};
}
function observable(row,low){
  const pivots=low.map(()=>0);
  for(let j=0;j<low.length;j++){
    let mask=low.reduce((v,_,i)=>v|((row[i]&1)<<i),0);
    while(mask){
      const k=31-Math.clz32(mask);
      if(!pivots[k]){
        pivots[k]=mask;
        break;
      }
      mask^=pivots[k];
    }
    if(!mask)return false;
    row=through(row,low,3);
  }
  return true;
}
function split(ops,start,budget,cost){
  const w=start.length,d=w+1,entry=start.map(v=>v&3);
  const law=lower(ops,w,0,ops.length,budget);
  const {base,low,terms}=law;
  const perWindow=2*d*d;
  if(cost<=terms.length*perWindow){
    let wholeCost=cost;
    for(const t of terms){
      charge(budget,"work",d*d*d);
      if(observable(t.row,low))wholeCost-=perWindow;
      if(wholeCost<=0)return null;
    }
  }
  charge(budget,"work",d*(cost+2*d*d+3*d*terms.length));
  check(ops,law,start);
  const run=F.powers(base),power=F.powers(base.map(r=>r.map((v,j)=>j===w?0:v)));
  const parts=terms.map(t=>response(t,base,low,entry,power,budget));
  function advance(x,n){
    ensure(x.every((v,i)=>(v&3)===entry[i]),"invalid split entry");
    let y=run(x,n);
    for(const t of parts)y=add(y,t.advance(n));
    return y;
  }
  return {guard:true,advance,proof:{type:"Split",base,low,entry,terms:parts.map(t=>t.proof)}};
}
function choose(ops,start,budget){
  const w=start.length;
  function whole(){
    const law=F.compile(ops,start,budget);
    return {...law,guard:law.proof.type==="Fiber"};
  }
  if(!w||F.affine(ops))return whole();
  const cost=ops.reduce((s,v)=>s+(v.matrix?w*(w+1):1),0);
  const states=4**w,work=cost*(states+3*(w+1));
  if(states<=budget.lifts&&work<=budget.work&&work<=ops.length*2*(w+1)**3)return whole();
  const reserve=states<=budget.lifts&&work<=budget.work;
  const cap={work:budget.work-(reserve?work:0),lifts:budget.lifts-(reserve?states:0)};
  const pool={...cap};
  try{
    const g=split(ops,start,pool,cost);
    if(g)return g;
  }catch(e){
    if(!reserve||!(e instanceof Refusal))throw e;
  }finally{
    for(const k of ["work","lifts"])budget[k]-=cap[k]-Math.max(0,pool[k]);
  }
  return whole();
}
function linearRow(mask,rows){
  let x=0;
  while(mask){
    const k=31-Math.clz32(mask);
    x^=rows[k];
    mask^=1<<k;
  }
  return x;
}
function rank(rows){
  const pivots=rows.map(()=>0);
  let r=0;
  for(let v of rows)while(v){
    const k=31-Math.clz32(v);
    if(!pivots[k]){
      pivots[k]=v;
      r++;
      break;
    }
    v^=pivots[k];
  }
  return r;
}
function stabilization(matrix){
  const w=matrix.length;
  let power=matrix,previous=w;
  for(let j=0;j<w;j++){
    const r=rank(power);
    if(r===previous)return j;
    previous=r;
    power=matrix.map(m=>linearRow(m,power));
  }
  return w;
}
function mask(row){
  let bits=0;
  for(let j=0;j<row.length-1;j++)bits|=(row[j]&1)<<j;
  return bits;
}
function depth(ops,w){
  let rows=vec(w,i=>1<<i);
  for(const op of ops){
    if(op.matrix)rows=op.matrix.map(r=>linearRow(mask(r),rows));
    else if(op.op==="set")rows[op.digit]=0;
  }
  return stabilization(rows);
}
function compile(ops,start,budget){
  const g=choose(ops,start,budget),p=g.proof;
  const matrix=p.base??p.matrix;
  const d=matrix?stabilization(matrix.map(mask)):0;
  return {...g,proof:{...p,depth:d,settle:4*d}};
}
module.exports={compile,depth};
