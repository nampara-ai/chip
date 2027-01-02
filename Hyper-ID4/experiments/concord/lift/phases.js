"use strict";
const {ensure}=require("../../mosaic/web/schema.js");
const {charge,Refusal}=require("../../helix/web/clock.js");
const {powers}=require("../../helix/web/fiber.js");
const {volume}=require("../../residue/web/discover.js");
const {partition,quotient}=require("../web/signal.js");
const {apply,repeat}=require("../web/words.js");
const {gcd,eye,mul}=require("../../invariant/web/floors.js");
const list=(n,f)=>Array.from({length:n},(_,j)=>f(j));
const no=reason=>{throw new Refusal(reason)};
const lcm=(a,b)=>a/gcd(a,b)*b;
function fit(image){
  for(const period of [1,2,4,8,16])for(let slope=0;slope<16;slope++){
    if(image.every((y,x)=>!((image[x+period&15]-y-period*slope)&15)))return {period,slope};
  }
  no("digit fit");
}
function clock(ids,{nodes,wires},s){
  let B=0n,P=1n,f;
  const streams=[];
  for(const j of ids){
    const {from,action,every,phase}=wires[j],rows=nodes[from].rows;
    if(rows.length!==1||!rows[0].emit||wires.some(v=>v.to===from&&v.action.op==="goto"))no("grid source");
    const d=BigInt(every),u=s.parts[from],delay=BigInt(rows[0].delay);
    const a=(d-(u.pulses+BigInt(phase))%d)*delay-BigInt(u.age),b=delay*d;
    streams.push({a,b,action});
    f=f===undefined||f>a?a:f;
  }
  for(const {a,b} of streams)B=gcd(gcd(B,b),a-f);
  for(const {b} of streams){
    P=lcm(P,b/B);
    if(P>256n)no("selector period");
  }
  const grid=list(Number(P),()=>[]);
  for(const {a,b,action} of streams){
    ensure(a-f>=0n&&a-f<b,"grid entry");
    for(let i=Number((a-f)/B);i<grid.length;i+=Number(b/B))grid[i].push(action);
  }
  return {f,B,grid};
}
function tables(row,grid,budget){
  const w=row.matrix.length,L=grid.length,A=row.matrix.map(r=>r.slice(0,w)),b=row.matrix.map(r=>r[w]);
  charge(budget,"work",L*w*16*16*5+grid.reduce((n,g)=>n+16*g.length,0));
  charge(budget,"space",L*w*(20+w));
  const roots=[],linear=[A],forms=[];
  for(const batch of grid){
    const images=list(w,()=>list(16,x=>x));
    for(const {op,digit:j,value} of batch)images[j]=images[j].map(x=>op==="add"?x+value&15:op==="set"?value:x^value);
    const S=eye(w);
    const shape=images.map((image,digit)=>{
      const {slope,period}=fit(image);
      S[digit][digit]=slope;
      roots.push({period,digit});
      return {slope,period};
    });
    linear.push(S);
    forms.push({images,S,shape});
  }
  const space=quotient(w,roots,linear,budget),N=space.size;
  if(N>32768)no("lift keys");
  let nodes=0;
  function make(length,inc,fn,left,right){
    charge(budget,"space",L*(w*w+N*(w+1)+4));
    charge(budget,"work",L*(w**3+N*(w+1)**2));
    const maps=list(L,fn);
    nodes++;
    return {length,inc,maps,left,right};
  }
  const H=make(1n,1%L,i=>{
    const {images,S}=forms[i],next=[];
    const v=list(N,k=>{
      const x=space.represent(k);
      ensure(space.key(x)===k,"key representative");
      const y=x.map((t,j)=>images[j][t]);
      next.push(space.key(y));
      return y.map((t,j)=>t-S[j][j]*x[j]&15);
    });
    return {M:S,next,v};
  });
  const step={M:A,next:list(N,k=>space.key(apply(A,space.represent(k),b))),v:Array(N).fill(b)};
  const V=make(0n,0,()=>step);
  function join(l,r){
    if(!l)return r;
    if(!r)return l;
    return make(l.length+r.length,(l.inc+r.inc)%L,i=>{
      const a=l.maps[i],d=r.maps[(i+l.inc)%L];
      const M=mul(d.M,a.M),next=a.next.map(j=>d.next[j]);
      const v=a.v.map((x,j)=>apply(d.M,x,d.v[a.next[j]]));
      return {M,next,v};
    },l,r);
  }
  function copies(g,n){
    let u;
    while(n){
      if(n&1n)u=join(u,g);
      if(n>>=1n)g=join(g,g);
    }
    return u;
  }
  function merge(n,m,a,b,h,v){
    if(!n)return;
    if(a>=m){h=join(h,copies(v,a/m));a%=m}
    const r=(a*n+b)/m;
    if(!r)return copies(h,n);
    const s=m-b+a-1n,first=s/a,last=(m*r-b+a-1n)/a;
    return join(join(join(copies(h,first),merge(r-1n,a,m,s%a,v,h)),v),copies(h,n-last));
  }
  return {H,V,space,merge,forms:forms.map(f=>f.shape),size:()=>nodes};
}
function component(ids,row,age,program,s,budget){
  const {f,B,grid}=clock(ids,program,s),p=BigInt(grid.length),D=BigInt(row.delay);
  const {H,V,space,merge,forms,size}=tables(row,grid,budget);
  const offset=f+BigInt(age),pre=offset/D,J=lcm(p,D/gcd(D,B));
  const lap=merge(J,D,B,offset%D,H,V),rows=powers(row.matrix);
  ensure(!lap.inc&&lap.length===J,"open phase");
  const proof={ids,f,B,J,forms,obs:space.obs,mod:space.mod,keys:space.size,nodes:size()};
  const run=(node,i,x)=>{
    const {M,v}=node.maps[i];
    return apply(M,x,v[space.key(x)]);
  };
  function advance(x,t){
    const n=(t+BigInt(age))/D;
    if(t<f)return rows(x,n);
    const k=(t-f)/B;
    let z=repeat(rows(x,pre),k/J,space,lap.maps[0].M,y=>run(lap,0,y));
    let a=lap,m=k%J,i=0;
    while(a.left){
      const l=a.left;
      if(m<l.length){a=l;continue}
      z=run(l,i,z);
      m-=l.length;
      i=(i+l.inc)%grid.length;
      a=a.right;
    }
    ensure(a===H&&m===0n&&BigInt(i)===k%p,"prefix boundary");
    z=run(H,i,z);
    return rows(z,n-(offset+k*B)/D);
  }
  return {advance,proof};
}
function phases(i,system,program,s,budget){
  const {nodes,wires}=program,{width:w,rows}=nodes[i],ids=system.incoming[i];
  if(!w||!ids.length||rows.length!==1||wires.some(v=>v.to===i&&v.action.op==="goto"))no("grid home");
  const row=rows[0],age=s.parts[i].age,D=BigInt(row.delay);
  const cover=partition(w,ids,wires,[row.matrix],budget),solo=powers(row.matrix);
  const parts=cover.map(({ids,factor})=>{
    const t=ids.length?component(ids,row,age,program,s,budget):{
      advance:(x,t)=>solo(x,(t+BigInt(age))/D),proof:{ids}
    };
    return {advance:t.advance,factor,proof:{...t.proof,factor}};
  });
  function advance(x,t){
    const y=Array(w).fill(0);
    for(const {advance,factor} of parts){
      const z=advance(x,t);
      for(let j=0;j<w;j++)y[j]=y[j]+factor*z[j]&15;
    }
    return y;
  }
  const {head,span:period}=volume(system.sources[i],system.sources,wires,ids,s);
  const proof={type:"Phases",groups:parts.map(p=>p.proof)};
  const info={type:proof.type,head,period,keys:proof.groups.map(g=>g.keys??1),nodes:proof.groups.map(g=>g.nodes??0)};
  return {guard:false,proof,info,advance,settle:head+period*32768n*BigInt(1+4*w)};
}
module.exports={fit,phases};
