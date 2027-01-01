"use strict";
const PrismFactor=(()=>{
  const {bits,width,indices}=typeof module!=="undefined"?require("./diagram.js"):PrismDiagram;
  const {reject}=typeof module!=="undefined"?require("../../confluence/web/stages.js"):Stages;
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
  function pairs(d,g,next){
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
    return candidates;
  }
  const selector=bits.map((_,i)=>1n<<BigInt(width-i)),rhs=1n<<BigInt(width+1);
  const exhausted=Symbol("affine budget");
  function affine(d,g,next,budget){
    const caches=[new Map(),new Map()],stride=d.size();
    const same=[1n],opposite=[1n|rhs],free=[];
    function charge(n){
      if((budget.work-=n)<0)throw exhausted;
    }
    function meet(a,b){
      if(!a||!b)return null;
      if(a===b||!b.length)return a;
      if(!a.length)return b;
      if(a.length<b.length)[a,b]=[b,a];
      charge(b.length*(a.length+b.length));
      const out=a.slice();
      for(let v of b){
        for(const row of out)if(v&(row&-row))v^=row;
        if(!v)continue;
        if(v===rhs)return null;
        const pivot=v&-v;
        let k=0;
        for(let i=0;i<out.length;i++){
          const r=out[i];
          if((r&-r)<pivot)k++;
          if(r&pivot)out[i]^=v;
        }
        out.splice(k,0,v);
      }
      return out;
    }
    function combine(a,b,bit){
      if(a===b)return a;
      if(!a)return b.concat(bit|rhs);
      if(!b)return a.concat(bit);
      if(a.length!==b.length)throw Error("shift dimensions disagree");
      const out=a.slice();
      for(let i=0;i<out.length;i++){
        if(a[i]===b[i])continue;
        if((a[i]^b[i])!==rhs)throw Error("shift coefficients disagree");
        out[i]^=bit;
      }
      return out;
    }
    function relation(x,y,sign){
      if(d.support(x)!==d.support(y))return null;
      const i=d.variable(x);
      if(i===width)return sign?(x===y?same:opposite):(x===y?free:null);
      const cache=caches[sign],key=Math.min(x,y)*stride+Math.max(x,y);
      const hit=cache.get(key);
      if(hit!==undefined)return hit;
      if(--budget.pairs<0)throw exhausted;
      const [x0,x1]=d.children(x),[y0,y1]=d.children(y);
      const a=relation(x0,y0,sign),b=relation(x0,y1,sign);
      const v=combine(a&&meet(a,relation(x1,y1,sign)),b&&meet(b,relation(x1,y0,sign)),selector[i]);
      charge(1+(v?v.length:0));
      cache.set(key,v);
      return v;
    }
    let space=free;
    for(const node of g.terms.map(t=>t.node).concat(g.hit)){
      space=meet(space,relation(node,node,0));
      if(space.length===g.bits.length)return [];
    }
    for(const i of g.bits){
      const local=relation(next[i],next[i],1);
      if(!(local[0]&1n))throw Error("missing output sign");
      space=meet(space,local.slice(1));
      if(space.length===g.bits.length)return [];
    }
    const pivots=new Map();
    for(const row of space){
      if(row&(rhs|1n))throw Error("inhomogeneous translation space");
      pivots.set(row&-row,row);
    }
    const rows=[];
    for(const i of g.bits){
      if(pivots.has(selector[i]))continue;
      let mask=bits[i],image=0n;
      for(const j of g.bits)if((pivots.get(selector[j])||0n)&selector[i])mask|=bits[j];
      for(const j of g.bits)if(d.evaluate(next[j],mask)!==d.evaluate(next[j],0n))image|=bits[j];
      insert(rows,mask,image);
    }
    return rows;
  }
  function translations(d,g,next,cfg,budget){
    const charges=g.terms.map(t=>t.node).concat(g.hit);
    let candidates;
    g.complete=g.bits.length<=2;
    if(!g.complete&&cfg.complete!==false){
      try{
        candidates=affine(d,g,next,budget);
        g.complete=true;
      }catch(e){
        if(e!==exhausted)throw e;
        if(cfg.complete===true)reject("affine translation budget");
      }
    }
    const basis=close(candidates||pairs(d,g,next));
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
    const budget={pairs:32768,work:2097152};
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
      g.complete=false;
      g.basis=cfg.symmetry?translations(d,g,next,cfg,budget):[];
      g.rank=g.basis.length;
      g.coupled=g.basis.filter(r=>r.mask&(r.mask-1n)).length;
    }
    const count=k=>components.reduce((s,g)=>s+g[k],0);
    return {components,delay,erased,active,passive,fixed,halt:hit===1,rank:count("rank"),coupled:count("coupled")};
  }
  return {reduce,analyze};
})();
if(typeof module!=="undefined")module.exports=PrismFactor;
