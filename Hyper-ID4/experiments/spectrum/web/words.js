"use strict";
const {ensure}=require("../../mosaic/web/schema.js");
const {charge,Refusal}=require("../../helix/web/clock.js");
const {gcd}=require("../../axis/web/phases.js");
const {chart,banks,mul,dot}=require("./frames.js");
const lcm=(a,b)=>a/gcd(a,b)*b;
const encode=x=>x.reduceRight((a,b)=>16*a+b,0);
const decode=(v,d)=>Array.from({length:d},(_,i)=>(v>>(4*i))&15);
function word(block,model,budget){
  const {O,T,bias,action}=block,{labels,L}=model;
  const d=O.length,N=16**d;
  const letters=action.map(a=>({...labels[a.k],...a}));
  const length=letters.reduce((p,a)=>lcm(p,a.stride),1n);
  if(length.toString(2).length>256)throw new Refusal("word depth");
  const size=4**d,small=encode(Array(d).fill(7)),high=encode(Array(d).fill(8));
  const low=[],upper=[],base=[],lift=[];
  for(let i=0;i<N;i++){
    const v=decode(i,d);
    low[i]=v.reduceRight((s,a)=>s*4+(a&3),0);
    upper[i]=v.reduceRight((s,a)=>s*4+(a>>2),0);
    if(!upper[i])base[low[i]]=i;
    if(!low[i])lift[upper[i]]=i;
  }
  function evaluate(table,x){
    const u=table[low[x]],v=table[size+upper[x]];
    return ((u&small)+(v&small))^((u^v)&high);
  }
  const memo=new Map(),ops=[],pairs=new Map(),leaves=new Map(),maps=[];
  function step(x){
    return mul(T,x).map((v,i)=>(v+bias[i])&15);
  }
  function change(x,a){
    const z=(dot(a.read,x)+a.bias)&15;
    const delta=(a.op==="xor"?z^a.value:a.op==="set"?a.value:z+a.value)-z;
    return x.map((v,j)=>(v+a.column[j]*delta)&15);
  }
  function intern(left,right,table){
    charge(budget,"space",2*size+3);
    charge(budget,"tape",1);
    const id=ops.length;
    ops.push([left,right]);maps.push(table);
    return id;
  }
  function join(left,right){
    let cache=pairs.get(left);
    if(!cache){cache=new Map();pairs.set(left,cache)}
    if(cache.has(right))return cache.get(right);
    charge(budget,"work",size*4);
    const table=new Uint8Array(2*size),a=maps[left],b=maps[right];
    for(let j=0;j<size;j++){
      table[j]=evaluate(b,a[j]);
      table[j+size]=b[size+upper[a[size+j]]];
    }
    const k=intern(left,right,table);
    cache.set(right,k);
    return k;
  }
  function leaf(indices){
    const key=indices.join(",");
    if(leaves.has(key))return leaves.get(key);
    charge(budget,"work",N*(d+1)*(d+1+indices.length*2));
    const table=new Uint8Array(N);
    for(let i=0;i<N;i++){
      let x=decode(i,d);
      for(const j of indices)if(letters[j].offset<L)x=change(x,letters[j]);
      x=step(x);
      for(const j of indices)if(letters[j].offset===L)x=change(x,letters[j]);
      table[i]=encode(x);
    }
    const packed=new Uint8Array(2*size);
    const zero=decode(table[0],d);
    for(let j=0;j<size;j++){
      packed[j]=table[base[j]];
      const delta=decode(table[lift[j]],d).map((x,k)=>(x-zero[k])&15);
      ensure(delta.every(x=>!(x&3)),"low quotient");
      packed[j+size]=encode(delta);
    }
    ensure(table.every((x,j)=>evaluate(packed,j)===x),"invalid leaf response");
    const k=intern(-1,-1,packed);
    leaves.set(key,k);
    return k;
  }
  function build(t,n){
    charge(budget,"work",1+letters.length);
    const key=[n],indices=[];
    for(const [i,a] of letters.entries()){
      const v=((a.lap-t)%a.stride+a.stride)%a.stride;
      if(v<n){key.push(i,v);indices.push(i)}
    }
    if(n===1n)return leaf(indices);
    const id=key.join(",");
    if(memo.has(id))return memo.get(id);
    charge(budget,"space",key.length+1);
    const k=n>>1n,j=join(build(t,k),build(t+k,n-k));
    memo.set(id,j);
    return j;
  }
  const root=build(0n,length);
  function prefix(id,n,r,x){
    if(!r)return x;
    if(r===n)return evaluate(maps[id],x);
    const [left,right]=ops[id],k=n>>1n;
    return r<=k?prefix(left,k,r,x):prefix(right,n-k,r-k,evaluate(maps[left],x));
  }
  function repeat(v,n){
    const seen=new Map();
    let k=0n;
    while(k<n){
      if(seen.has(v)){
        let r=(n-k)%(k-seen.get(v));
        while(r-->0n)v=evaluate(maps[root],v);
        break;
      }
      seen.set(v,k++);v=evaluate(maps[root],v);
    }
    return v;
  }
  function advance(x,n,tail){
    const v=repeat(encode(mul(O,x)),n/length);
    let y=decode(prefix(root,length,n%length,v),d);
    for(const a of letters)if(a.offset<=tail&&n%a.stride===a.lap)y=change(y,a);
    return block.selected.map(i=>y[i]);
  }
  const proof={length,states:N,nodes:ops.length,leaves:leaves.size,table:Array.from(maps[root])};
  return {advance,proof};
}
function words(i,system,program,s,budget){
  const home=system.sources[i];
  const model=chart(i,system,program,s,budget);
  if(!model)return;
  const frame=banks(model,budget);
  if(!frame)return;
  const {blocks,B}=frame,{L}=model;
  const runs=blocks.map(block=>word(block,model,budget));
  const proof={type:"Frames",model,frame,words:runs.map(g=>g.proof)};
  function advance(x,t){
    const z=mul(B,runs.flatMap(g=>g.advance(x,t/L,t%L)));
    const f=model.frames[Number(home.at(t%L).rounds)];
    return mul(f.M,z).map((v,j)=>(v+f.bias[j])&15);
  }
  const period=runs.reduce((p,g)=>lcm(p,g.proof.length),1n)*L;
  const ops=runs.reduce((n,g)=>n+g.proof.nodes,0);
  const settle=runs.reduce((n,g)=>{
    const b=BigInt(g.proof.states)*g.proof.length*L;
    return n>b?n:b;
  },0n);
  const info={head:0n,period,ops,depth:null,type:"Frames",compressed:true,widths:blocks.map(b=>b.O.length),labels:model.labels.length};
  return {proof,advance,guard:false,info,settle};
}
module.exports={words};
