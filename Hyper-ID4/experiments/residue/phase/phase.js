"use strict";
const {isDeepStrictEqual}=require("node:util");
const Residue=require("../web/residue.js");
const {allocation}=require("../web/feedback.js");
const {ensure}=require("../../mosaic/web/schema.js");
const {time}=require("../../mosaic/web/state.js");
const {powers}=require("../../helix/web/fiber.js");
const {Refusal,charge}=require("../../helix/web/clock.js");
const {reduce,map}=require("../../spectrum/web/basis.js");
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const eye=n=>list(n,i=>list(n,j=>+(i===j)));
const mul=(A,B)=>A.map(r=>list(B[0].length,j=>r.reduce((s,x,k)=>s+x*B[k][j],0)&15));
const reject=reason=>{throw new Refusal(reason)};
function supported({nodes,wires}){
  return nodes.every(u=>u.kind==="machine"&&u.rows.length===1)&&wires.every(w=>w.action.op!=="goto");
}
function discover(program){
  const {nodes,wires}=program,budget=allocation({});
  if(!supported(program))reject("controls");
  const ports=nodes.map(()=>[]);
  wires.forEach((w,j)=>{
    if(nodes[w.from].rows[0].emit)ports[w.to].push(j);
  });
  const groups=nodes.map(({width:w,rows},i)=>{
    const ids=ports[i];
    if(!ids.length)return [];
    if(ids.length>w)reject("ports");
    const digits=ids.map(j=>wires[j].action.digit);
    if(new Set(digits).size!==ids.length)reject("shared port");
    const M=rows[0].matrix;
    for(const a of digits)for(const b of digits)if(a!==b&&M[a][b])reject("coupled ports");
    const periods=ids.map(j=>{
      const a=wires[j],period=BigInt(a.every)*BigInt(nodes[a.from].rows[0].delay);
      if(period%BigInt(rows[0].delay))reject("clock ratio");
      return period/BigInt(rows[0].delay);
    });
    let blocks,matrices;
    if(ids.length===1){
      const order=[digits[0],...list(w,j=>j).filter(j=>j!==digits[0])];
      const O=order.map(j=>eye(w)[j]);
      blocks=[{O,B:eye(w).map(r=>order.map(j=>r[j]))}];
      matrices=[order.map(t=>order.map(j=>M[t][j]).concat(M[t][w]))];
    }else{
      const plan=reduce({ops:rows},ids.map(j=>({ids:[j],factor:1})),wires,w,budget);
      if(!plan||plan.rank!==w)reject("incomplete basis");
      blocks=plan.blocks;
      matrices=plan.rows.map(s=>s.ops[0].matrix);
    }
    const G=blocks.map(({O,B},k)=>{
      if(O.length>3)reject("local width");
      charge(budget,"space",2*16**O.length);
      return {wire:ids[k],steps:periods[k],O,B,T:matrices[k]};
    });
    verifyGroup(rows[0].matrix,G,digits);
    return G;
  });
  return {type:"Phase",program,groups};
}
function verifyGroup(M,G,digits){
  const w=M.length,Z=eye(w),recovered=list(w,()=>Array(w).fill(0));
  ensure(G.length===digits.length,"block count");
  for(const [i,{O,B,T}] of G.entries()){
    ensure(isDeepStrictEqual(O[0],Z[digits[i]]),"port read");
    for(const [b,r] of O.entries())for(const [k,j] of digits.entries())
      ensure(r[j]===+(k===i&&!b),"port write");
    const expected=mul(O,M),induced=mul(T.map(r=>r.slice(0,O.length)),O);
    ensure(isDeepStrictEqual(expected,induced.map((r,j)=>r.concat(T[j][O.length]))),"row action");
    const L=mul(B,O);
    for(let a=0;a<w;a++)for(let b=0;b<w;b++)recovered[a][b]=(recovered[a][b]+L[a][b])&15;
  }
  ensure(isDeepStrictEqual(recovered,Z),"reconstruction");
}
function local({wire,steps,O,T},wires){
  const {op,value}=wires[wire].action,d=T.length,power=powers(T);
  const code=x=>x.reduce((n,v)=>(n<<4)|v,0);
  const size=16**d,position=new Int32Array(size),path=new Uint16Array(size);
  const decode=n=>list(d,i=>n>>(4*(d-i-1))&15);
  function write(z){
    z[0]=op==="add"?(z[0]+value)&15:op==="xor"?z[0]^value:value;
    return z;
  }
  return function compute(x,n,edge){
    const y=map(O,x);
    if(!edge.count)return power(y,n);
    let z=write(power(y,edge.first)),m=edge.count-1n;
    const remaining=n-edge.first-m*steps;
    ensure(remaining>=0n,"delivery order");
    position.fill(-1);
    let i=0;
    const max=m<BigInt(size)?Number(m):size;
    for(;i<max;i++){
      const key=code(z),at=position[key];
      if(at>=0){
        z=decode(path[at+Number((m-BigInt(at))%BigInt(i-at))]);
        break;
      }
      position[key]=i;
      path[i]=key;
      z=write(power(z,steps));
    }
    if(i===size&&m>BigInt(size)){
      const at=position[code(z)];
      z=decode(path[at+Number((m-BigInt(at))%BigInt(i-at))]);
    }
    return power(z,remaining);
  };
}
function build(p){
  let proof;
  try{proof=discover(p.program)}
  catch(e){
    if(e instanceof Refusal)return Object.freeze({accepted:false,reason:e.message,proof:()=>null});
    throw e;
  }
  const {nodes,wires}=p.program,rows=nodes.map(n=>n.rows[0]),delay=rows.map(r=>BigInt(r.delay));
  const parts=proof.groups.map((g,i)=>{
    if(!g.length)return powers(rows[i].matrix);
    const runs=g.map(b=>local(b,wires));
    return (x,n,edges)=>{
      const answer=Array(x.length).fill(0);
      for(const [k,b] of g.entries()){
        const contribution=map(b.B,runs[k](x,n,edges[b.wire]));
        for(let j=0;j<x.length;j++)answer[j]=(answer[j]+contribution[j])&15;
      }
      return answer;
    };
  });
  function advance(s,dt,watch){
    const state=p.native(s,0n,watch).state,v=state.parts;
    time(state.t+time(dt));
    let stop=dt,hit=null;
    if(watch!=null){
      const j=watch.node,t=delay[j]-BigInt(v[j].age);
      if(rows[j].emit&&t<=stop){stop=t;hit={node:j,event:"pulse",lanes:[],t:state.t+t}}
    }
    const count=v.map((u,i)=>(stop+BigInt(u.age))/delay[i]);
    const edges=wires.map(({from:i,to:j,every,phase},k)=>{
      if(!rows[i].emit)return;
      const d=BigInt(every),r=(v[i].pulses+BigInt(phase))%d;
      const t=(d-r)*delay[i]-BigInt(v[i].age);
      const due=(count[i]+r)/d;
      state.counts[k]+=due;
      return {count:due,first:(t+BigInt(v[j].age))/delay[j]};
    });
    for(const [i,u] of v.entries()){
      u.x=parts[i](u.x,count[i],edges);
      u.age=Number((stop+BigInt(u.age))%delay[i]);
      u.rounds+=count[i];
      if(rows[i].emit)u.pulses+=count[i];
    }
    state.t+=stop;
    return {state,hit,work:{route:"phase",cuts:0,skipped:0n,calls:0n,clocks:0n}};
  }
  return Object.freeze({accepted:true,advance,proof:()=>structuredClone(proof)});
}
function compile(spec){
  const p=Residue.compile(spec),{nodes,wires}=p.program;
  const phase=()=>build(p);
  function verifyPhase(claim){
    const law=phase();
    ensure(law.accepted&&isDeepStrictEqual(law.proof(),structuredClone(claim)),"phase mismatch");
    return law;
  }
  function session(options){
    const fallback=p.session(options);
    if(!wires.length||!supported(p.program))return fallback;
    const density=nodes.reduce((a,n)=>a+1/n.rows[0].delay,0);
    const cost=16*(wires.length+nodes.reduce((a,n)=>a+(1+n.width)**2,0));
    let law;
    function advance(s,t,watch){
      if(!law&&watch==null&&Number(t)*density>=cost)law=phase();
      if(law?.accepted)return law.advance(s,t,watch);
      return fallback.advance(s,t,watch);
    }
    return {advance};
  }
  return Object.freeze({initial:p.initial,program:p.program,native:p.native,phase,verifyPhase,session});
}
module.exports={compile};
