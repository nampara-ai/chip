"use strict";
const PrismDiagram=(()=>{
  const {reject}=typeof module!=="undefined"?require("../../confluence/web/stages.js"):Stages;
  const width=72,stride=1048576,bits=Array.from({length:width},(_,i)=>1n<<BigInt(i));
  function indices(mask){
    const out=[];
    for(let i=0;i<width;i++)if(mask&bits[i])out.push(i);
    return out;
  }
  function create(){
    const v=[],lo=[],hi=[],support=[],values=[],leaves=new Map();
    const unique=bits.map(()=>new Map()),table=new Map(),muxes=new Map();
    let budget=6000000,muxSize=0;
    function spend(){
      if(--budget<0||v.length>=131072)reject("decision diagram budget");
    }
    function leaf(x){
      if(leaves.has(x))return leaves.get(x);
      spend();
      const id=v.length;
      leaves.set(x,id);
      v.push(width);lo.push(id);hi.push(id);values.push(x);support.push(0n);
      return id;
    }
    leaf(0);leaf(1);
    function node(i,a,b){
      if(a===b)return a;
      const dict=unique[i],key=a*stride+b;
      let id=dict.get(key);
      if(id!==undefined)return id;
      spend();
      id=v.length;
      dict.set(key,id);
      v.push(i);lo.push(a);hi.push(b);values.push(null);
      support.push(support[a]|support[b]|bits[i]);
      return id;
    }
    function apply(op,a,b,fn){
      let cache=table.get(op);
      if(!cache)table.set(op,cache=new Map());
      function pair(x,y){
        spend();
        if(v[x]===width&&v[y]===width)return leaf(fn(values[x],values[y]));
        const key=x*stride+y;
        let id=cache.get(key);
        if(id!==undefined)return id;
        const j=Math.min(v[x],v[y]),p=v[x]===j,q=v[y]===j;
        id=node(j,pair(p?lo[x]:x,q?lo[y]:y),pair(p?hi[x]:x,q?hi[y]:y));
        if(cache.size>=131072)cache.clear();
        cache.set(key,id);
        return id;
      }
      return pair(a,b);
    }
    function choose(c,a,b){
      if(!c||a===b)return b;
      if(c===1)return a;
      if(a===1&&!b)return c;
      spend();
      let cache=muxes.get(c);
      if(muxSize>=131072){muxes.clear();cache=null;muxSize=0}
      if(!cache)muxes.set(c,cache=new Map());
      const key=a*stride+b;
      let id=cache.get(key);
      if(id!==undefined)return id;
      const i=Math.min(v[c],v[a],v[b]),z=v[c]===i,p=v[a]===i,q=v[b]===i;
      id=node(i,choose(z?lo[c]:c,p?lo[a]:a,q?lo[b]:b),choose(z?hi[c]:c,p?hi[a]:a,q?hi[b]:b));
      cache.set(key,id);muxSize++;
      return id;
    }
    const and=(a,b)=>choose(a,b,0),or=(a,b)=>choose(a,1,b),not=a=>choose(a,0,1);
    const plus=(a,b)=>!a?b:!b?a:apply("+",a,b,(x,y)=>x+y);
    const minus=(a,b)=>a===b?0:!b?a:apply("-",a,b,(x,y)=>x-y);
    const bit=(a,j)=>apply("bit",a,leaf(j),(x,k)=>(x>>>k)&1);
    function specialize(root,mask,ones=0n,invert=false){
      const cache=new Map();
      function walk(r){
        if(!(mask&support[r]))return r;
        let q=cache.get(r);
        if(q!==undefined)return q;
        spend();
        const i=v[r];
        if(mask&bits[i])q=invert?node(i,walk(hi[r]),walk(lo[r])):walk(ones&bits[i]?hi[r]:lo[r]);
        else q=node(i,walk(lo[r]),walk(hi[r]));
        cache.set(r,q);
        return q;
      }
      return walk(root);
    }
    function evaluate(r,x){
      while(v[r]!==width)r=(x&bits[v[r]])?hi[r]:lo[r];
      return values[r];
    }
    function limits(root){
      const visited=new Set();
      let min=Infinity,max=-Infinity;
      function walk(r){
        if(visited.has(r))return;
        visited.add(r);
        if(v[r]===width){min=Math.min(min,values[r]);max=Math.max(max,values[r])}
        else{walk(lo[r]);walk(hi[r])}
      }
      walk(root);
      return {min,max};
    }
    function discard(){
      table.clear();muxes.clear();leaves.clear();
      for(const m of unique)m.clear();
    }
    const inputs=bits.map((_,i)=>node(i,0,1));
    function digit(i){
      let r=0;
      for(let j=0;j<4;j++)r=plus(r,choose(inputs[4*i+j],leaf(1<<j),0));
      return r;
    }
    return {node,leaf,apply,choose,plus,minus,bit,and,or,not,inputs,digit,evaluate,limits,specialize,discard,
      children:r=>[lo[r],hi[r]],variable:r=>v[r],size:()=>v.length,support:r=>support[r]};
  }
  return {create,width,bits,indices};
})();
if(typeof module!=="undefined")module.exports=PrismDiagram;
