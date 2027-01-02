"use strict";
const {charge}=require("../../helix/web/clock.js");
const {ensure}=require("../../mosaic/web/schema.js");
const {gcd,solve}=require("../../axis/web/phases.js");
const {smith,inside,generators}=require("../../axis/web/module.js");
const list=(n,f)=>Array.from({length:n},(_,j)=>f(j));
const dot=(x,y)=>x.reduce((a,v,i)=>a+v*y[i],0)&15;
const mul=(M,x)=>M.map(r=>dot(x,r));
const transpose=M=>M[0].map((_,i)=>M.map(r=>r[i]));
const rowTimes=(x,M)=>mul(transpose(M),x);
const prod=(X,Y)=>X.map(x=>rowTimes(x,Y));
const eye=w=>list(w,i=>list(w,j=>+(i===j)));
function inverse(A){
  const w=A.length,B=eye(w),a=A.map((r,i)=>r.concat(B[i]));
  for(let i=0;i<w;i++){
    const k=a.findIndex((r,j)=>j>=i&&(r[i]&1));
    if(k<0)return;
    [a[k],a[i]]=[a[i],a[k]];
    let t=1;
    while((t*a[i][i]&15)!==1)t+=2;
    a[i]=a[i].map(x=>x*t&15);
    for(let j=0;j<w;j++)if(j!==i){
      const z=a[j][i];
      a[j]=a[j].map((x,l)=>(x-z*a[i][l])&15);
    }
  }
  const U=a.map(r=>r.slice(w));
  ensure(prod(U,A).every((r,i)=>r.every((x,j)=>x===B[i][j])),"frame inverse");
  return U;
}
function chart(i,system,program,s,budget){
  const {sources,incoming}=system,{wires}=program,home=sources[i],L=home.period,w=s.parts[i].x.length;
  if(home.head||!home.rounds||home.completion(home.rounds)[0]!==L)return;
  const frames=[],labels=[];
  let M=eye(w),bias=Array(w).fill(0);
  for(const op of home.ops){
    charge(budget,"space",2*w*w+w);
    charge(budget,"work",8*(w+1)**3);
    const B=inverse(M);
    if(!B)return;
    frames.push({M,bias,B});
    const A=op.matrix.map(r=>r.slice(0,w));
    M=prod(A,M);
    bias=op.matrix.map(row=>dot(bias.concat(1),row));
  }
  for(const j of incoming[i]){
    const wire=wires[j],src=sources[wire.from],d=BigInt(wire.every);
    if(src.head)return;
    charge(budget,"work",Number(src.pulses));
    const v=s.parts[wire.from].pulses+BigInt(wire.phase);
    for(let k=1n;k<=src.pulses;k++){
      const hit=solve(src.pulses,-v-k,d);
      if(!hit)continue;
      const first=src.arrival(k)+hit.first*src.period,step=hit.step*src.period;
      const repeats=L/gcd(step,L);
      if(repeats>BigInt(budget.tape))return;
      charge(budget,"work",Number(repeats)*w*4);
      charge(budget,"tape",Number(repeats));
      charge(budget,"space",Number(repeats)*(w+8));
      for(let m=0n;m<repeats;m++){
        const t=first+m*step,lap=(t-1n)/L,offset=t-lap*L;
        const stage=Number(home.at(offset).rounds%home.rounds);
        const frame=frames[stage],a=wire.action;
        const stride=step*repeats/L;
        ensure(lap<stride&&offset>0n&&offset<=L,"phase alias");
        labels.push({j,lap,stride,offset,stage,read:frame.M[a.digit],bias:frame.bias[a.digit],
          column:frame.B.map(r=>r[a.digit]),op:a.op,value:a.value});
      }
    }
  }
  labels.sort((a,b)=>a.offset<b.offset?-1:a.offset>b.offset?1:a.j-b.j);
  return {frames,M,bias,L,w,labels};
}
function bank(seeds,model,budget){
  const {w,labels,M,bias}=model,rows=[],used=new Set();
  let S=smith(w,[]);
  function add(v){
    charge(budget,"work",w*w);
    if(inside(S,v))return true;
    charge(budget,"work",4*(w+1)**3);
    rows.push(v);
    S=smith(w,[...generators(S),v]);
    return S.diag.filter(d=>d<16).length<=2;
  }
  for(const seed of seeds)if(!add(seed))return;
  for(const r of rows){
    charge(budget,"work",w*labels.length);
    if(!add(rowTimes(r,M)))return;
    for(const [k,a] of labels.entries())if(dot(r,a.column)){
      used.add(k);
      if(!add(a.read))return;
    }
  }
  const O=generators(S);
  function coordinates(x){
    const c=mul(S.Q,x).slice(0,O.length).map((v,i)=>v/S.diag[i]);
    ensure(c.every(Number.isInteger)&&rowTimes(c,O).every((a,i)=>a===x[i]),"observation leakage");
    return c;
  }
  const action=[];
  for(const [k,a] of labels.entries()){
    const column=mul(O,a.column);
    if(used.has(k))action.push({k,column,read:coordinates(a.read)});
    else ensure(column.every(x=>!x),"missing projected increment");
  }
  return {O,action,T:O.map(r=>coordinates(rowTimes(r,M))),bias:mul(O,bias)};
}
function banks(model,budget){
  const {labels,M,w}=model,rows=[],blocks=[],pending=labels.map(a=>a.read);
  let space=smith(w,[]);
  for(const r of pending){
    if(rows.length===w)break;
    if(inside(space,r))continue;
    charge(budget,"work",4*(w+1)**3);
    const next=smith(w,rows.concat([r]));
    if(next.diag[rows.length]!==1)continue;
    const block=bank([r],model,budget);
    if(!block)return;
    for(const o of block.O){
      const test=smith(w,rows.concat([o]));
      if(test.diag[rows.length]!==1)continue;
      space=test;
      rows.push(o);
      pending.push(rowTimes(o,M));
      block.selected??=[];
      block.selected.push(block.O.indexOf(o));
      if(rows.length===w)break;
    }
    blocks.push(block);
  }
  if(rows.length!==w)return;
  const B=inverse(rows);
  ensure(B,"missing frame coordinates");
  return {blocks,B};
}
module.exports={chart,banks,mul,dot};
