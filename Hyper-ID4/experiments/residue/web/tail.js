"use strict";
const {charge}=require("../../helix/web/clock.js");
const {smith,generators,inside}=require("../../axis/web/module.js");
const {ensure}=require("../../mosaic/web/schema.js");
const {bounded,memory}=require("./memory.js");
const {series}=require("./series.js");
const unit=(w,j,v)=>Array.from({length:w},(_,k)=>k===j?v:0);
const size=S=>S.diag.reduce((a,d)=>a+4-Math.log2(d),0);
const apply=(M,x)=>M.map(r=>x.reduce((a,b,k)=>a+b*r[k],0)&15);
function annihilate(w,home,actions,budget){
  const lap=Number(home.rounds),pre=home.ops.length-lap;
  if(!lap||actions.some(a=>a.op==="set"))return;
  const input=new Set(),sign=new Set();
  for(const a of actions)if(a.op==="xor"&&(a.value&7)){
    input.add(a.digit);
    if(a.value&4)sign.add(a.digit);
  }
  if(!input.size)return;
  const maps=[...new Set(home.ops.map(r=>r.matrix))];
  const pending=[...input].map(j=>unit(w,j,4));
  const weight=w**3;
  charge(budget,"work",4*weight);
  let base=smith(w,pending);
  for(const x of pending)for(const M of maps){
    charge(budget,"work",2*w*w);
    const y=apply(M,x);
    if(!inside(base,y)){
      charge(budget,"work",4*weight);
      pending.push(y);
      base=smith(w,generators(base).concat([y]));
    }
  }
  charge(budget,"space",6*w*w+pre+lap);
  const sizes=[size(base)];
  let state=base;
  for(let k=0;k<2*w;k++){
    const before=state;
    for(let j=0;j<lap;j++){
      charge(budget,"work",6*weight);
      const V=generators(state).map(x=>apply(home.ops[pre+j].matrix,x));
      for(const d of sign)if(V.some(x=>x[d]&4))V.push(unit(w,d,8));
      state=smith(w,V);
      if(!size(state)){
        const depth=k*lap+j+1;
        return {base,sizes:sizes.concat(0),depth,retain:depth};
      }
    }
    ensure(generators(state).every(x=>inside(before,x)),"tail inclusion");
    const bits=size(state);
    if(bits===sizes.at(-1))return;
    sizes.push(bits);
  }
}
function tail(i,system,program,s,budget,group){
  const {sources,incoming}=system,{wires}=program,inputs=incoming[i],home=sources[i];
  const cert=annihilate(group.width,home,inputs.map(j=>wires[j].action),budget);
  if(!cert)return;
  const c=bounded(home,sources,wires,inputs,budget,cert,{type:"Tail"},group.terms[0]);
  if(!c)return;
  const proxy=series(i,system,program,s,budget,4);
  c.terms=proxy.terms;
  const g=memory(i,system,program,s,c,budget,proxy.advance);
  g.info.ops+=proxy.ops;
  g.info.terms=c.terms.length;
  g.settle+=BigInt(4*group.width)*c.period;
  return g;
}
module.exports={tail,annihilate};
