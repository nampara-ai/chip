"use strict";
const {isDeepStrictEqual:same}=require("node:util");
const {normalize,ensure,freeze,list,num}=require("./schema.js");
function equal(a,b){
  ensure(same(a,b),"invalid proof");
}
function table(a){
  return Array.from({length:16},(_,x)=>{
    switch(a.op){
      case "set":return a.value;
      case "xor":return a.value^x;
      case "add":return (x+a.value)&15;
      default:throw RangeError("expected digit operation");
    }
  });
}
function gcd(a,b){return b?gcd(b,a%b):a}
function rowCheck(node,a){
  const d=a.digit,t=table(a),n=node.width;
  for(const r of node.rows)for(let i=0;i<n;i++){
    let g=16;
    const row=r.matrix[i];
    for(let j=0;j<n;j++)if(d!==j)g=gcd(g,row[j]);
    for(let b=row[n]%g;b<16;b+=g)for(let x=0;x<16;x++){
      const before=(row[d]*x+b)&15;
      const moved=(row[d]*t[x]+b)&15;
      ensure(moved===(i===d?t[before]:before),"row interference");
    }
  }
}
function prove(source,proof){
  const program=normalize(source),{nodes,wires}=program;
  const p=structuredClone(proof);
  equal(Object.keys(p).sort(),["laws","links","program","version"]);
  equal(p.version,1);
  equal(p.program,program);
  list(p.laws,nodes.length,nodes.length);
  for(const [i,l] of p.laws.entries()){
    const n=nodes[i];
    if(n.kind==="cell"){
      const c=n.config;
      equal(l,{type:"Sorter",node:i,clocks:[[c.period,c.phase],...c.lanes.map(x=>[x.period,x.phase])],
        capacities:c.lanes.map(x=>x.capacity)});
    }else{
      equal(Object.keys(l).sort(),["node","rows","type"]);
      equal(l.type,"Affine");equal(l.node,i);
      list(l.rows,n.rows.length,n.rows.length);
      for(let j=0;j<l.rows.length;j++){
        const [next,delay,emit,matrix]=list(l.rows[j],4,4);
        equal({next,delay,emit,matrix},n.rows[j]);
      }
    }
  }
  const proven=new Set();
  list(p.links,wires.length,wires.length);
  for(const [id,link] of p.links.entries()){
    const w=wires[id],a=w.action;
    const edge={type:"Deliver",id,clock:{type:"Every",source:w.from,event:w.event,divisor:w.every,phase:w.phase},
      target:w.to,action:a};
    if(link.type==="Deliver"){equal(link,edge);continue}
    ensure(nodes[w.from].kind==="machine"&&nodes[w.to].kind==="machine"&&a.digit!==undefined);
    const code=[w.to,a.op,a.digit,a.value].join(",");
    if(!proven.has(code)){
      rowCheck(nodes[w.to],a);
      proven.add(code);
    }
    const ids=[],t=table(a);
    for(const [j,v] of wires.entries()){
      if(j===id||w.to!==v.to||a.digit!==v.action.digit)continue;
      ids.push(j);
      const u=table(v.action);
      for(let k=0;k<16;k++)ensure(t[u[k]]===u[t[k]],"wire interference");
    }
    equal(link,{type:"Accumulate",observation:"boundary",delivery:edge,
      under:[{type:"CommutesWithSteps",node:w.to,wire:id},{type:"CommutesWithInputs",ids,wire:id}]});
  }
  return freeze(p);
}
function algebra(program){
  const {nodes,wires}=program,n=nodes.length,owners=new WeakSet();
  const index=i=>num(i,0,n-1);
  const unique=xs=>[...new Set(list(xs,1,n).map(index))].sort((a,b)=>a-b);
  const edges=nodes.map(()=>[]);
  for(const w of wires)edges[w.to].push(w.from);
  function cone(xs){
    const seen=new Set(unique(xs));
    for(const i of seen)for(const j of edges[i])seen.add(j);
    return Array.from(seen).sort((a,b)=>a-b);
  }
  function issue(data){
    const proof=freeze(data);
    owners.add(proof);
    return proof;
  }
  function independent(xs,ys){
    const left=unique(xs),right=unique(ys),lc=cone(left),rc=cone(right);
    const roots=new Set(lc);
    ensure(!rc.some(i=>roots.has(i)),"causal cones overlap");
    return issue({type:"Independent",left,right,ancestors:[lc,rc],observation:"local histories"});
  }
  function check(t){
    ensure(owners.has(t),"unbound relationship");
    return t;
  }
  function tensor(...proofs){
    ensure(proofs.length>=2,"expected relationships");
    const right=check(proofs[0]).right,all=new Set();
    for(const p of proofs){
      equal(check(p).right,right);
      for(const i of p.left)all.add(i);
    }
    return independent([...all],right);
  }
  function verify(claim){
    const p=independent(claim.left,claim.right);
    equal(p,claim);
    return p;
  }
  function unaffected(proof,editTarget,observed){
    const p=check(proof);
    return p.left.includes(index(editTarget))&&p.right.includes(index(observed));
  }
  return Object.freeze({independent,verify,tensor,unaffected,cone,rates:require("./rates.js").rates(program)});
}
module.exports={prove,algebra};
