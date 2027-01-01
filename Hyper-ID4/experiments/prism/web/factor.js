"use strict";
const PrismFactor=(()=>{
  const {bits,width,indices}=typeof module!=="undefined"?require("./diagram.js"):PrismDiagram;
  const all=(1n<<BigInt(width))-1n;
  function reduce(rows,x){
    let image=0n;
    for(const r of rows)if(r.pivot&x){
      x^=r.mask;
      image^=r.image;
    }
    return {rest:x,image};
  }
  function insert(rows,mask,image){
    const a=reduce(rows,mask);
    if(!a.rest)return false;
    rows.push({pivot:a.rest&-a.rest,mask:a.rest,image:image^a.image});
    return true;
  }
  function close(rows){
    for(;;){
      const seen=[],result=[];
      for(const r of rows){
        const out=reduce(rows,r.image).rest;
        const {rest,image}=reduce(seen,out);
        if(rest)insert(seen,out,r.mask);
        else{
          const x=r.mask^image;
          insert(result,x,reduce(rows,x).image);
        }
      }
      if(result.length===rows.length)return rows;
      rows=result;
    }
  }
  function translations(d,g,next){
    const groups=new Map(),candidates=[];
    const outputs=g.bits.map(j=>next[j]);
    const charges=g.terms.map(t=>t.node).concat(g.hit);
    for(const i of [-1,...g.bits]){
      const m=i<0?0n:bits[i];
      const flip=r=>d.specialize(r,m,0n,true);
      const id=charges.map(flip);
      let value=0n;
      for(let j=0;j<outputs.length;j++){
        const node=flip(outputs[j]),inv=d.not(node);
        if(node>inv)value|=bits[g.bits[j]];
        id.push(Math.min(node,inv));
      }
      const key=id.join(",");
      const prev=groups.get(key);
      if(prev)insert(candidates,prev.m^m,prev.value^value);
      else groups.set(key,{m,value});
    }
    const basis=close(candidates);
    for(const row of basis){
      const flip=r=>d.specialize(r,row.mask,0n,true);
      if(reduce(basis,row.image).rest||charges.some(y=>flip(y)!==y)||
        g.bits.some(j=>flip(next[j])!==(bits[j]&row.image?d.not(next[j]):next[j])))
        throw Error("translation certificate failed");
    }
    return basis;
  }
  function analyze(trace,cfg){
    const {d,next,hit,rewards}=trace;
    const union=arr=>arr.reduce((a,r)=>a|d.support(r),0n);
    const observed=union(rewards)|d.support(hit);
    let active=all,delay=0;
    if(cfg.erase)for(;;){
      const keep=observed|union(indices(active).map(i=>next[i]));
      if(keep===active)break;
      active=keep;
      delay++;
    }
    const erased=indices(all^active);
    let passive=0n;
    for(const i of indices(active)){
      if(next[i]!==d.inputs[i]||(observed&bits[i]))continue;
      if(!indices(active^bits[i]).some(j=>d.support(next[j])&bits[i]))passive|=bits[i];
    }
    active^=passive;
    const owner=Array.from({length:width},(_,i)=>i);
    function root(i){
      while(owner[i]!==i)i=owner[i];
      return i;
    }
    function join(mask){
      if(!(mask&(mask-1n)))return;
      const [i,...rest]=indices(mask);
      for(const j of rest)owner[root(j)]=root(i);
    }
    function partition(){
      const set=new Map();
      for(const i of indices(active)){
        const r=root(i);
        if(!set.has(r))set.set(r,{bits:[],mask:0n,terms:[],hit:0});
        const row=set.get(r);
        row.bits.push(i);row.mask|=bits[i];
      }
      return [...set.values()];
    }
    if(cfg.split){
      for(const j of indices(active))join(bits[j]|d.support(next[j]));
      for(const f of rewards){
        for(const i of indices(d.support(f))){
          const off=d.specialize(f,bits[i]),on=d.specialize(f,bits[i],bits[i]);
          join(bits[i]|d.support(d.minus(on,off)));
        }
      }
    }else join(active);
    let components=partition();
    if(hit>1){
      let center=0n,r=hit;
      for(const b of bits){
        const off=d.specialize(r,b);
        if(off===1){center|=b;r=d.specialize(r,b,b)}
        else r=off;
      }
      if(r!==0)throw Error("missing safe assignment");
      let combined=0;
      for(const g of components){
        g.hit=d.specialize(hit,all^g.mask,center);
        combined=d.or(combined,g.hit);
      }
      if(combined!==hit){
        join(d.support(hit));
        components=partition();
        const g=components.find(g=>g.mask&d.support(hit));
        g.hit=hit;
      }
    }
    const fixed=rewards.map(y=>d.evaluate(y,0n));
    for(const [i,y] of rewards.entries()){
      let sum=d.leaf(fixed[i]);
      for(const g of components){
        if(!(g.mask&d.support(y)))continue;
        const node=d.minus(d.specialize(y,all^g.mask),d.leaf(fixed[i]));
        if(!node)continue;
        g.terms.push({i,node});
        sum=d.plus(sum,node);
      }
      if(sum!==y)throw Error("reward decomposition failed");
    }
    for(const g of components){
      if(g.bits.some(i=>d.support(next[i])&~g.mask)||d.support(g.hit)&~g.mask||
        g.terms.some(t=>d.support(t.node)&~g.mask))throw Error("dependency escaped component");
      g.basis=cfg.symmetry?translations(d,g,next):[];
      g.rank=g.basis.length;
      g.coupled=g.basis.filter(r=>r.mask&(r.mask-1n)).length;
    }
    const count=k=>components.reduce((s,g)=>s+g[k],0);
    return {components,delay,erased,active,passive,fixed,halt:hit===1,rank:count("rank"),coupled:count("coupled")};
  }
  return {reduce,analyze};
})();
if(typeof module!=="undefined")module.exports=PrismFactor;
