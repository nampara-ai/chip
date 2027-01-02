"use strict";
const Axis=require("../../axis/web/basis.js");
const {closure,smith,generators}=require("../../axis/web/module.js");
const {charge,Refusal}=require("../../helix/web/clock.js");
const {ensure}=require("../../mosaic/web/schema.js");
const {map,certify}=Axis;
const seq=(n,f=i=>i)=>Array.from({length:n},(_,i)=>f(i));
const unit=(n,i)=>seq(n,j=>+(i===j));
const eye=n=>seq(n,i=>unit(n,i));
const trans=A=>A[0].map((_,j)=>A.map(r=>r[j]));
const prod=(A,B)=>trans(trans(B).map(v=>map(A,v)));
const diff=(A,B)=>A.map((r,i)=>r.map((a,j)=>(a-B[i][j])&15));
const same=(A,B)=>A.every((r,i)=>r.every((a,j)=>a===B[i][j]));
const targets=(wires,ids)=>[...new Set(ids.map(j=>wires[j].action.digit))];
const matrices=(home,w)=>[...new Set(home.ops.map(o=>o.matrix))].map(M=>M.map(r=>r.slice(0,w)));

function limited(budget,run){
  const part={work:Math.floor(budget.work/3),space:Math.floor(budget.space/3)};
  const initial={...part};
  try{return run(part)}
  catch(e){if(!(e instanceof Refusal))throw e}
  finally{
    for(const k in part)budget[k]-=initial[k]-Math.max(part[k],0);
  }
}

function solve(rows,n,g,budget){
  const size=n+g,order=seq(n),mod=[];
  let m=16,k=0;
  while(k<n&&k<rows.length&&m>1){
    charge(budget,"work",(rows.length-k)*(size-k));
    let a=-1,b=-1;
    for(let i=k;i<rows.length&&a<0;i++)for(let j=k;j<n;j++)if(rows[i][j]&1){
      a=i;b=j;
      break;
    }
    if(a<0){
      for(let i=k;i<rows.length;i++)for(let j=k;j<size;j++){
        if(rows[i][j]&1)return;
        rows[i][j]>>=1;
      }
      m>>=1;
      continue;
    }
    [rows[k],rows[a]]=[rows[a],rows[k]];
    if(k!==b){
      [order[k],order[b]]=[order[b],order[k]];
      for(const r of rows)[r[k],r[b]]=[r[b],r[k]];
    }
    const p=rows[k];
    let inv=1;
    while((inv*p[k]&(m-1))!==1)inv+=2;
    for(let j=k;j<size;j++)p[j]=(p[j]*inv)&(m-1);
    for(let i=k+1;i<rows.length;i++){
      const r=rows[i],f=r[k];
      if(f)for(let j=k;j<size;j++)r[j]=(r[j]-f*p[j])&(m-1);
    }
    mod.push(m);
    k++;
  }
  for(let i=k;i<rows.length;i++)for(let j=n;j<size;j++)if(rows[i][j])return;
  charge(budget,"work",k*n*g);
  const out=seq(n,()=>Array(g).fill(0));
  for(let i=k-1;i>=0;i--)for(let j=0;j<g;j++){
    let v=rows[i][n+j];
    for(let h=i+1;h<k;h++)v-=rows[i][h]*out[order[h]][j];
    out[order[i]][j]=v&(mod[i]-1);
  }
  return out;
}

function project(M,budget){
  const n=M.length;
  const mul=(a,b)=>{
    charge(budget,"work",n**3);
    return prod(a,b);
  };
  let square=mul(M,M);
  if(same(M,square))return M;
  if(diff(M,square).some(r=>r.some(v=>v&1))){
    const gcd=(a,b)=>b?gcd(b,a%b):a;
    let power=BigInt(2**Math.ceil(Math.log2(n)));
    for(let j=1n;j<=n;j++){
      const t=(1n<<j)-1n;
      power=power/gcd(power,t)*t;
    }
    let v=eye(n);
    while(power){
      if(power&1n)v=mul(v,M);
      power>>=1n;
      if(power)M=mul(M,M);
    }
    M=v;
  }
  for(let j=0;j<2;j++){
    square=mul(M,M);
    const cube=mul(square,M);
    M=square.map((r,i)=>r.map((x,k)=>(3*x-2*cube[i][k])&15));
  }
  ensure(same(mul(M,M),M),"projection lift");
  return M;
}

function block(P,digits,hidden,w){
  const {Q,inverse,diag}=smith(hidden.length,trans(P));
  ensure(diag.every(v=>v===1||v===16),"idempotent image");
  const place=x=>{
    const y=Array(w).fill(0);
    hidden.forEach((j,k)=>y[j]=x[k]);
    return y;
  };
  const r=diag.filter(x=>x===1).length,ports=digits.map(j=>unit(w,j));
  const O=ports.concat(prod(Q,P).slice(0,r).map(place));
  const B=trans(ports.concat(trans(inverse).slice(0,r).map(place)));
  return {digits,O,B};
}

function commutant(home,digits,w,budget,excluded=[]){
  const group=Array(w).fill(-1),g=digits.length;
  digits.forEach((ports,k)=>ports.forEach(j=>group[j]=k));
  for(const j of excluded)group[j]=g;
  const hidden=seq(w).filter(j=>group[j]<0);
  const h=hidden.length,n=h*h;
  if(!h)return;
  const positions=seq(w,j=>hidden.indexOf(j));
  const ms=matrices(home,w),rows=[],count=ms.length*h*(2*w-h);
  charge(budget,"space",count*(n+g)+n*g+4*g*w*w);
  charge(budget,"work",count*(n+g+2*h)+ms.length*w*w);
  for(const M of ms)for(let i=0;i<w;i++)for(let j=0;j<w;j++){
    const a=positions[i],b=positions[j];
    if(a<0&&b<0){
      if(group[i]!==group[j]&&M[i][j])return;
      continue;
    }
    const row=new Uint8Array(n+g);
    if(a>=0){
      for(let l=0;l<h;l++)row[a*h+l]=M[hidden[l]][j];
    }else if(group[i]<g)row[n+group[i]]=(-M[i][j])&15;
    if(b>=0){
      for(let l=0;l<h;l++)row[l*h+b]=(row[l*h+b]-M[i][hidden[l]])&15;
    }else if(group[j]<g)row[n+group[j]]=M[i][j];
    rows.push(row);
  }
  const solution=solve(rows,n,g,budget);
  if(!solution)return;
  let free=eye(h);
  const blocks=digits.map((ports,k)=>{
    charge(budget,"work",9*h**3);
    const X=seq(h,i=>seq(h,j=>solution[i*h+j][k]));
    const P=project(prod(prod(free,X),free),budget);
    free=diff(free,P);
    return block(P,ports,hidden,w);
  });
  const O=blocks.flatMap(b=>b.O),B=trans(blocks.flatMap(b=>trans(b.B))),rank=O.length;
  charge(budget,"work",4*w**3);
  ensure(rank<=w&&same(prod(O,B),eye(rank)),"orthogonal projection");
  const rowsOut=blocks.map(b=>certify(home,b,budget));
  function combine(x,ys){
    const y=map(B,ys.flat());
    if(rank===w)return y;
    const c=map(B,map(O,x));
    return y.map((v,j)=>(v+x[j]-c[j])&15);
  }
  return {blocks,rows:rowsOut,rank,combine,method:"commutant"};
}

function observers(home,active,wires,w,budget){
  const ms=matrices(home,w),arcs=[ms.map(M=>[0,M])];
  const ids=[...new Set(active.flatMap(t=>t.ids))].sort((a,b)=>a-b);
  const all=targets(wires,ids),cache=new Map();
  if(all.length<2)return;
  for(const j of all)cache.set(j,generators(closure(w,j,[0],arcs,budget)));
  charge(budget,"work",3*w**3+3*w*w*ids.length);
  const cones=all.map(k=>{
    const set=new Set([k]);
    for(const d of set)for(const j of all)if(cache.get(j).some(v=>v[d]))set.add(j);
    return set;
  });
  active=cones.filter((c,i)=>!cones.some((d,j)=>(d.size>c.size||d.size===c.size&&j<i)&&d.has(all[i])))
    .map(c=>({ids:ids.filter(j=>c.has(wires[j].action.digit)),factor:1}));
  if(active.length<2)return;
  const blocks=[],rows=[];
  for(const t of active){
    const digits=targets(wires,t.ids);
    const ports=new Set(digits),local=new Set(t.ids);
    const omitted=new Set();
    for(const term of active)for(const j of term.ids)if(!local.has(j)){
      const d=wires[j].action.digit;
      if(ports.has(d))return;
      omitted.add(d);
    }
    if(!omitted.size)return;
    const cols=[];
    for(const j of omitted)cols.push(...cache.get(j));
    charge(budget,"work",6*w*w*(cols.length+w));
    charge(budget,"space",w*(cols.length+4*w));
    if(cols.some(v=>digits.some(j=>v[j])))return;
    const {Q,diag}=smith(w,cols);
    const dual=Q.map((r,i)=>r.map((v,j)=>ports.has(j)?0:v*(16/diag[i])&15));
    const kernel=smith(w,dual);
    const O=digits.map(j=>unit(w,j)).concat(generators(kernel));
    ensure(O.length<=w&&O.every(r=>[...omitted].every(j=>!r[j])),"observer leakage");
    function represent(v){
      const z=map(kernel.Q,v.map((a,j)=>ports.has(j)?0:a));
      const c=digits.map(j=>v[j]);
      for(let j=0;j<w;j++){
        const p=kernel.diag[j];
        ensure(z[j]%p===0,"observer closure");
        if(p<16)c.push(z[j]/p);
      }
      return c;
    }
    const table=new Map();
    const ops=home.ops.map(op=>{
      const M=op.matrix;
      if(!table.has(M)){
        charge(budget,"work",4*w*w*O.length);
        const OM=prod(O,M.map(r=>r.slice(0,w)));
        const T=OM.map(represent);
        ensure(same(prod(T,O),OM),"observer dynamics");
        table.set(M,T.map((r,j)=>r.concat(dotColumn(O[j],M,w))));
      }
      return {...op,matrix:table.get(M)};
    });
    blocks.push({digits,O});
    rows.push({...home,ops});
  }
  const O=blocks.flatMap(b=>b.O),n=O.length;
  if(n<w||all.some(j=>O.every(row=>!row[j])))return;
  charge(budget,"work",2*w*w*n);
  charge(budget,"space",w*(2*n+w));
  const X=solve(trans(O).map((r,j)=>r.concat(unit(w,j))),n,w,budget);
  if(!X)return;
  const B=trans(X);
  ensure(same(prod(B,O),eye(w)),"observer reconstruction");
  let k=0;
  for(const b of blocks){
    b.B=B.map(r=>r.slice(k,k+b.O.length));
    k+=b.O.length;
  }
  const combine=(_,ys)=>map(B,ys.flat());
  return {active,blocks,rows,rank:w,combine,method:"observers"};
}

function dotColumn(row,A,j){
  return row.reduce((a,v,i)=>a+v*A[i][j],0)&15;
}

function reduce(home,terms,wires,w,budget){
  const prior=Axis.reduce(home,terms,wires,w,budget);
  if(prior)return {...prior,method:"paired"};
  const active=terms.filter(t=>t.ids.length);
  if(active.length<2||active.length>w)return;
  const digits=active.map(t=>targets(wires,t.ids)),all=digits.flat();
  if(new Set(all).size!==all.length){
    const unique=new Set(active.flatMap(t=>t.ids));
    if(unique.size!==targets(wires,[...unique]).length)return;
    return limited(budget,b=>observers(home,active,wires,w,b));
  }
  if(active.some(t=>t.factor!==1))return;
  const split=limited(budget,b=>commutant(home,digits,w,b));
  if(split)return {...split,active};
  return limited(budget,b=>observers(home,active,wires,w,b));
}

function reduceTerm(home,ids,wires,w,budget){
  const digits=targets(wires,ids);
  if(!digits.length||digits.length>=w)return;
  return limited(budget,b=>{
    const term=Axis.reduce(home,[{ids,factor:1}],wires,w,b);
    const excluded=[...new Set(wires.filter(a=>a.to===wires[ids[0]].to&&
      a.action.op!=="goto"&&!digits.includes(a.action.digit)).map(a=>a.action.digit))];
    const result=term??commutant(home,[digits],w,b,excluded);
    if(!result||result.rank===w)return;
    return {block:result.blocks[0],row:result.rows[0],method:term?"paired":result.method};
  });
}
module.exports={reduce,reduceTerm,map,certify,solve,project};
