"use strict";
const {ensure,num,freeze}=require("./schema.js");
const {nat}=require("./state.js");
const {isDeepStrictEqual:same}=require("node:util");
function euclid(a,b){
  let s=1n,t=0n;
  while(b){
    const q=a/b;
    [a,b]=[b,a-q*b];
    [s,t]=[t,s-q*t];
  }
  return [a,s];
}
function rates(program){
  const issued=new WeakSet();
  function own(r){ensure(issued.has(r),"unbound rate");return r}
  function issue(x){issued.add(freeze(x));return x}
  function rate(id){
    const w=program.wires[num(id,0,program.wires.length-1)];
    ensure(w.event==="pulse","expected machine source");
    return issue({type:"Rate",source:w.from,id,d:BigInt(w.every),h:BigInt(w.phase)});
  }
  function refine(parent,divisor,phase=0n){
    const {d,h,source}=own(parent);
    ensure(d&&nat(divisor)>nat(phase));
    const result={type:"Refine",parent,source,divisor,phase,d:d*divisor,h:h+d*phase};
    ensure(result.d<(1n<<4096n),"rate bound");
    return issue(result);
  }
  function meet(left,right){
    const a=own(left),b=own(right);
    ensure(a.source===b.source&&a.d&&b.d,"different reference streams");
    const record={type:"Coincidence",source:a.source,left,right};
    const [g,s]=euclid(a.d,b.d);
    if((a.h-b.h)%g)return issue({...record,d:0n,h:0n});
    const d=a.d/g*b.d;
    ensure(d<(1n<<4096n),"rate bound");
    const h=((a.h+a.d*s*((b.h-a.h)/g))%d+d)%d;
    return issue({...record,d,h});
  }
  function verify(claim){
    const done=new WeakMap();
    function visit(x,depth){
      ensure(depth<=256&&x&&typeof x==="object","invalid rate proof");
      if(done.has(x))return done.get(x);
      let r;
      if(x.type==="Rate")r=rate(x.id);
      else if(x.type==="Refine")r=refine(visit(x.parent,depth+1),x.divisor,x.phase);
      else if(x.type==="Coincidence")r=meet(visit(x.left,depth+1),visit(x.right,depth+1));
      else throw RangeError("unknown rate proof");
      const {parent,left,right,...scalar}=r;
      ensure(same(x,{...scalar,...(parent?{parent:x.parent}:left?{left:x.left,right:x.right}:{})}),"false rate");
      done.set(x,r);
      return r;
    }
    return visit(structuredClone(claim),0);
  }
  function rank(r,n){const {d,h}=own(r);nat(n);return d?(n+h)/d:0n}
  function select(r,k){const {d,h}=own(r);ensure(nat(k)>0n);return d?k*d-h:null}
  function wire(r,to,action){
    const {source,d,h}=own(r);
    ensure(d>0n&&d<=1000000000n,"outside wire range");
    return {from:source,event:"pulse",every:Number(d),phase:Number(h),to,action:structuredClone(action)};
  }
  return Object.freeze({rate,refine,meet,verify,rank,select,wire});
}
module.exports={rates};
