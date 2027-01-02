"use strict";
const {ensure}=require("../../mosaic/web/schema.js");
const {charge,Refusal}=require("../../helix/web/clock.js");
const {gaps}=require("../../lattice/web/gaps.js");
const {smith,inside,generators}=require("../../axis/web/module.js");
const {descriptor,decompose}=require("../../axis/web/coordinates.js");
const {volume}=require("../../residue/web/discover.js");
const {eye,gcd}=require("../../invariant/web/floors.js");
const {repeat,periodic}=require("./words.js");
const list=(n,f)=>Array.from({length:n},(_,j)=>f(j));
const dot=(a,b)=>b.reduce((x,v,j)=>x+v*a[j],0)&15;
const decline=why=>{throw new Refusal(why)};
function quotient(w,roots,rows,budget){
  let basis=smith(w,[]);
  const queue=[];
  function insert(x){
    charge(budget,"work",w*w);
    if(inside(basis,x))return;
    charge(budget,"work",4*w**3);
    basis=smith(w,generators(basis).concat([x]));
    queue.push(x);
    ensure(queue.length<=4*w,"dual length");
  }
  for(const {digit,period} of roots)if(period>1)insert(list(w,i=>i===digit?16/period:0));
  const times=(u,M)=>list(w,j=>u.reduce((a,v,i)=>a+v*M[i][j],0)&15);
  for(const u of queue)for(const M of rows)insert(times(u,M));
  const G=generators(basis);
  for(const u of G)for(const M of rows){
    charge(budget,"work",2*w*w);
    ensure(inside(basis,times(u,M)),"open dual");
  }
  const {Q,inverse,diag}=basis;
  charge(budget,"work",w**3+roots.length*w*w);
  for(const {digit,period} of roots)ensure(inside(basis,list(w,j=>j===digit?16/period&15:0)),"missing root");
  for(let i=0;i<w;i++)for(let j=0;j<w;j++){
    let v=0;
    for(let k=0;k<w;k++)v+=Q[i][k]*inverse[k][j];
    ensure((v&15)===+(i===j),"basis inverse");
  }
  const mod=diag.filter(x=>x<16).map(x=>16/x);
  const size=mod.reduce((a,b)=>a*b,1);
  const obs=mod.map((m,i)=>inverse.map(r=>r[i]));
  function key(x){
    let k=0;
    for(let i=mod.length-1;i>=0;i--)k=k*mod[i]+dot(obs[i],x)%mod[i];
    return k;
  }
  function represent(k){
    const x=Array(w).fill(0);
    for(let j=0;j<mod.length;j++){
      const v=k%mod[j];
      k=Math.floor(k/mod[j]);
      for(let i=0;i<w;i++)x[i]=(x[i]+v*Q[j][i])&15;
    }
    return x;
  }
  return {G,mod,obs,size,key,represent};
}
function packets(ids,wires){
  const active=new Map(),ports=[];
  for(const j of ids){
    const {from,every,phase,action}=wires[j],{digit}=action;
    let port=active.get(digit);
    if(!port||port.from!==from||port.every!==every||port.phase!==phase){
      port={digit,from,every,phase,items:[],image:list(16,x=>x)};
      active.set(digit,port);
      ports.push(port);
    }
    port.items.push(j);
    const {op,value}=action;
    port.image=port.image.map(x=>op==="set"?value:op==="xor"?x^value:(x+value)&15);
  }
  const factors=[1,2,4,8,16];
  for(const p of ports){
    const delta=p.image.map((v,x)=>(v-x)&15);
    p.multiple=factors.filter(m=>delta.every(d=>d%m===0)).at(-1);
    p.period=factors.find(m=>delta.every((d,x)=>d===delta[(x+m)&15]));
  }
  return ports;
}
function partition(w,ids,wires,rows,budget){
  charge(budget,"work",ids.length*256);
  const ports=packets(ids,wires),n=ports.length;
  charge(budget,"work",n*n*w*w);
  charge(budget,"space",n*(w*w*4+8));
  const duals=new Map();
  const edges=ports.map((v,i)=>{
    if(v.period<=1)return [];
    const code=v.digit*32+v.period;
    if(!duals.has(code))duals.set(code,quotient(w,[v],rows,budget).G);
    const G=duals.get(code),parents=[];
    for(let j=0;j<n;j++)if(j!==i){
      const {digit,multiple}=ports[j];
      if(G.some(r=>r[digit]*multiple&15))parents.push(j);
    }
    return parents;
  });
  const cover=decompose(edges,list(n,i=>i),budget);
  const weight=Array(n).fill(0);
  let sum=0;
  const parts=cover.map(({ids:indices,factor})=>{
    sum+=factor;
    const included=new Set(indices);
    const roots=indices.map(i=>ports[i]);
    const part=roots.flatMap(v=>v.items).sort((a,b)=>a-b);
    const space=quotient(w,roots,rows,budget);
    if(space.size>32768)decline("observation limit");
    for(const [i,v] of ports.entries()){
      if(included.has(i))weight[i]+=factor;
      else ensure(space.G.every(r=>!(r[v.digit]*v.multiple&15)),"external dependence");
    }
    return {ids:part,space,factor};
  });
  ensure((sum&15)===1&&weight.every(v=>(v&15)===1),"unbalanced cover");
  return parts;
}
function arithmetic(i,{sources},{nodes,wires},s,ids){
  if(nodes[i].rows.length!==1||wires.some(v=>v.to===i&&v.action.op==="goto"))return;
  const streams=[];
  for(const j of ids){
    const {from,phase,every}=wires[j],src=sources[from],d=BigInt(every);
    const k=d-(s.parts[from].pulses+BigInt(phase))%d;
    let a,b;
    const rows=nodes[from].rows;
    if(rows.length===1&&rows[0].emit&&!wires.some(v=>v.to===from&&v.action.op==="goto")){
      a=BigInt(rows[0].delay)*k-BigInt(s.parts[from].age);
      b=BigInt(rows[0].delay)*d;
    }else{
      if(!src.pulses||d%src.pulses||src.at(src.head).pulses>=k)return;
      a=src.arrival(k);
      b=src.period*(d/src.pulses);
    }
    streams.push({a,b,action:wires[j].action});
  }
  const first=streams.reduce((t,{a})=>t<a?t:a,streams[0].a);
  const stride=streams.reduce((n,{a,b})=>gcd(gcd(n,b),a-first),0n);
  let phases=1n;
  for(const {a,b} of streams){
    if(a-first>=b)return;
    const d=b/stride;
    phases=phases/gcd(phases,d)*d;
    if(phases>256n)return;
  }
  return {first,stride,phases:Number(phases),streams};
}
function pattern({streams,stride,first,phases}){
  const grid=list(phases,()=>[]);
  for(const {a,b,action} of streams){
    const step=Number(b/stride);
    for(let j=Number((a-first)/stride);j<phases;j+=step)grid[j].push(action);
  }
  return grid;
}
function calendar(i,system,program,s,ids,space,budget,total){
  const {sources}=system,{wires}=program,home=sources[i],w=s.parts[i].x.length;
  const {head,span,entries,deliveries}=total;
  if(deliveries>BigInt(budget.tape))decline("calendar limit");
  const count=Number(deliveries),cost=(w+1)**2;
  charge(budget,"tape",count);
  charge(budget,"space",cost*(count+home.ops.length+entries.toString(2).length+2)+space.size*(w+2));
  charge(budget,"work",(count+2)*cost*(space.size+1));
  const range=gaps(home,w,entries,budget),events=[];
  for(const j of ids){
    const {from,every,phase,action}=wires[j],src=sources[from],d=BigInt(every);
    const end=src.at(head+span).pulses;
    for(let k=d-(s.parts[from].pulses+BigInt(phase))%d;k<=end;k+=d){
      events.push({at:src.arrival(k),j,action});
    }
  }
  ensure(events.length===count,"delivery count");
  events.sort((a,b)=>a.at<b.at?-1:a.at>b.at?1:a.j-b.j);
  function segment(a,b){
    let last=home.at(a).rounds;
    const sequence=[];
    for(const {at,action} of events)if(at>a&&at<=b){
      const n=home.at(at).rounds;
      sequence.push({M:range(last,n,true),at,action,n});
      last=n;
    }
    const final=range(last,home.at(b).rounds,true);
    return function run(x,end=b){
      let y=x.slice(),cursor=home.at(a).rounds;
      for(const {M,at,action,n} of sequence){
        if(at>end)break;
        if(M)y=applyAffine(M,y);
        const {op,digit:j,value}=action;
        y[j]=op==="set"?value:op==="xor"?y[j]^value:(y[j]+value)&15;
        cursor=n;
      }
      const tail=end===b?final:range(cursor,home.at(end).rounds,false);
      return tail?applyAffine(tail,y):y;
    };
  }
  const pre=segment(0n,head),lap=segment(head,head+span);
  const M=range(home.at(head).rounds,entries,true)?.map(r=>r.slice(0,w))??eye(w);
  function applyAffine(A,x){return A.map(r=>(r[w]+dot(r,x))&15)}
  return (x,t)=>{
    if(t<=head)return pre(x,t);
    const n=(t-head)/span,r=(t-head)%span;
    const y=repeat(pre(x),n,space,M,lap);
    return r?lap(y,head+r):y;
  };
}
function signal(i,system,program,s,budget){
  const {sources,incoming}=system,{nodes,wires}=program,ids=incoming[i],w=nodes[i].width;
  if(!ids.length||!w||ids.every(j=>descriptor(wires[j].action).period===1))return;
  const home=sources[i],estimate=sub=>volume(home,sources,wires,sub,s);
  const total=estimate(ids);
  if(total.entries<2048n&&total.deliveries<2048n)return;
  const rows=[...new Set(home.ops.map(r=>r.matrix))];
  const parts=partition(w,ids,wires,rows,budget);
  const terms=[],proof={type:"Signal",groups:[]};
  let words=0;
  const plan=(sub,space,factor)=>{
    const bill=estimate(sub),sync=sub.length?arithmetic(i,system,program,s,sub):null;
    const use=sync&&(bill.deliveries>256n||bill.deliveries*BigInt(space.size)>32768n);
    const data={ids:sub,factor,obs:space.obs,mod:space.mod,size:space.size,calendar:bill};
    if(use){
      const {first,stride,phases}=sync;
      const D=BigInt(nodes[i].rows[0].delay),p=BigInt(phases);
      const repeat=D/gcd(D,stride),interval=repeat/gcd(repeat,p)*p;
      const bits=(stride+D+interval).toString(2).length,cost=(w+1)**2;
      const entries=space.size*phases;
      charge(budget,"work",6*bits*cost*(w+1+entries)+sub.length*entries);
      charge(budget,"space",cost*(entries+1)*(bits+2));
      charge(budget,"tape",entries);
      const run=periodic(nodes[i].rows[0],s.parts[i].age,[],first,stride,space,pattern(sync));
      words++;
      data.word={first,stride,interval,phases};
      terms.push(run);
    }else terms.push(calendar(i,system,program,s,sub,space,budget,bill));
    proof.groups.push(data);
  };
  for(const {ids:sub,space,factor} of parts)plan(sub,space,factor);
  function advance(x,t){
    if(parts.length===1)return terms[0](x,t);
    const y=Array(w).fill(0);
    for(let j=0;j<parts.length;j++){
      const z=terms[j](x,t),c=parts[j].factor;
      for(let k=0;k<w;k++)y[k]=(y[k]+c*z[k])&15;
    }
    return y;
  }
  const active=parts.filter(b=>b.ids.length);
  const {head,span:period}=total;
  return {advance,guard:false,proof,settle:head+period*32768n*BigInt(1+4*w),
    info:{type:"Signal",head,period,groups:active.length,words,sizes:active.map(b=>b.space.size)}};
}
module.exports={signal,partition,quotient};
