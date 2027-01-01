"use strict";
const {ensure}=require("../../mosaic/web/schema.js");
const {charge}=require("./clock.js");
const vector=(n,fn)=>Array.from({length:n},(_,j)=>fn(j));
const apply=(a,x)=>a.map(row=>{
  let sum=row[x.length];
  for(let i=0;i<x.length;i++)sum+=row[i]*x[i];
  return sum&15;
});
function product(a,b){
  const w=a.length;
  return a.map(row=>vector(w+1,j=>{
    let v=j===w?row[w]:0;
    for(let k=0;k<w;k++)v+=row[k]*b[k][j];
    return v&15;
  }));
}
const gcd=(a,b)=>b?gcd(b,a%b):a;
function powers(mat,bits=4){
  const d=mat.length+1,cache=[mat];
  let order=0n;
  return function advance(x,n){
    if(n>0xffffffffn){
      if(!order){
        order=32n*BigInt(2**Math.ceil(Math.log2(d)));
        for(let j=1n;j<=d;j++){
          const v=(1n<<j)-1n;
          order=order/gcd(order,v)*v;
        }
      }
      const threshold=BigInt(bits*(d-1));
      n=threshold+(n-threshold)%order;
    }
    for(let i=0;n;n>>=1n,i++){
      if(i===cache.length)cache.push(product(cache[i-1],cache[i-1]));
      if(n&1n)x=apply(cache[i],x);
    }
    return x;
  };
}
function execute(ops,x,from=0,to=ops.length){
  let v=x.slice();
  for(let i=from;i<to;i++){
    const a=ops[i],k=a.digit;
    if(a.matrix)v=apply(a.matrix,v);
    else if(a.op==="set")v[k]=a.value;
    else if(a.op==="add")v[k]=(v[k]+a.value)&15;
    else v[k]^=a.value;
  }
  return v;
}
function test(v){
  const slope=(1^v)-v;
  for(let i=0;i<16;i++)if((i^v)!==((v+i*slope)&15))return false;
  return true;
}
const affine=ops=>ops.every(a=>a.op!=="xor"||test(a.value));
function columns(ops,w,step){
  const f=i=>execute(ops,vector(w,j=>i===j?step:0));
  const bias=f(-1),cols=vector(w,f);
  return vector(w,i=>[...vector(w,j=>((cols[j][i]-bias[i])&15)/step),step===1?bias[i]:0]);
}
function check(ops,a,step){
  const n=a.length;
  for(const v of ops)if(v.op==="xor"){
    const b=v.value;
    for(let x=0;x<16;x++)ensure((((x+step)&15)^b)===(((step^b)-b+(x^b))&15),"nonlinear difference");
  }
  for(let j=0;j<=n;j++){
    const seed=vector(n,k=>step===1?(7*k+3)&15:(k+2)&3);
    const x=seed.map((z,k)=>(z+(k===j?step:0))&15);
    const literal=input=>{
      let y=input.slice();
      for(const u of ops){
        if(u.matrix)y=u.matrix.map(row=>y.reduce((sum,b,i)=>sum+b*row[i],row[n])%16);
        else{
          const k=u.digit;
          if(u.op==="add")y[k]=(y[k]+u.value)%16;
          if(u.op==="set")y[k]=u.value;
          if(u.op==="xor")y[k]^=u.value;
        }
      }
      return y;
    };
    const out=literal(x);
    if(step===1)ensure(apply(a,x).every((z,i)=>out[i]===z),"affine columns");
    else{
      const b=literal(seed);
      for(let i=0;i<n;i++)ensure(out[i]===((b[i]+(j===n?0:4*a[i][j]))&15),"fiber columns");
    }
  }
}
const difference=(a,b)=>a.map((x,i)=>(x-b[i])&15);
const add=(a,b)=>a.map((x,i)=>(x+b[i])&15);
function compile(ops,start,budget){
  const w=start.length;
  if(!ops.length||!w)return {advance:x=>x.slice(),proof:{type:"Identity",settle:0}};
  const full=affine(ops),step=full?1:4;
  const cost=ops.reduce((n,a)=>n+(a.matrix?w*(w+1):1),0);
  charge(budget,"work",cost*(w+1)*3);
  const a=columns(ops,w,step);
  check(ops,a,step);
  const power=powers(a);
  if(full)return {advance:power,proof:{type:"Affine",matrix:a,settle:4*w}};
  const points=[],seen=new Map();
  let y=start.map(x=>x&3),key;
  for(;;){
    key=y.reduce((k,x)=>4*k+(x&3),0);
    if(seen.has(key))break;
    charge(budget,"lifts",1);charge(budget,"work",cost);
    seen.set(key,points.length);
    points.push(y);y=execute(ops,y);
  }
  const lead=seen.get(key),span=points.length-lead,L=BigInt(lead),P=BigInt(span);
  const coord=points[lead],c=difference(y,power(coord,P));
  const cols=vector(w,i=>power(vector(w,j=>Number(j===i)),P));
  const cycle=vector(w,i=>[...vector(w,j=>cols[j][i]),c[i]]);
  const repeat=powers(cycle,2);
  function advance(x,n){
    const delta=difference(x,points[0]);
    ensure(delta.every(v=>!(v&3)),"invalid fiber entry");
    if(n<L)return add(points[Number(n)],power(delta,n));
    const u=(n-L)%P;
    const z=repeat(add(coord,power(delta,L)),(n-L)/P);
    return add(points[lead+Number(u)],power(difference(z,coord),u));
  }
  return {advance,proof:{type:"Fiber",matrix:a,lead,span,cycle,entry:points[0],exit:y,settle:lead+2*w*span}};
}
module.exports={execute,compile,affine,powers};
