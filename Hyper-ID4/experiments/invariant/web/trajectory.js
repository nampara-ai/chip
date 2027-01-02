"use strict";
const {ensure}=require("../../mosaic/web/schema.js");
const {time}=require("../../mosaic/web/state.js");
const {machine}=require("../../mosaic/web/machine.js");
const {Refusal,charge}=require("../../helix/web/clock.js");
const {powers}=require("../../helix/web/fiber.js");
const {map,reduce}=require("../../spectrum/web/basis.js");
const {allocation}=require("../../residue/web/feedback.js");

const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const eye=n=>list(n,i=>list(n,j=>+(i===j)));
const mul=(A,B)=>A.map(r=>list(B[0].length,j=>r.reduce((v,a,k)=>v+a*B[k][j],0)&15));
const same=(A,B)=>A.length===B.length&&A.every((r,i)=>r.length===B[i].length&&r.every((x,j)=>x===B[i][j]));
const gcd=(a,b)=>b?gcd(b,a%b):a;
const reject=why=>{throw new Refusal(why)};

function clock({rows}){
  const paths=[],cycles=[];
  for(let i=0;i<rows.length;i++){
    const stack=[],seen=new Set();
    let q=i;
    while(!paths[q]&&!seen.has(q)){
      stack.push(q);
      seen.add(q);
      q=rows[q].next;
    }
    if(!paths[q]){
      const cycle=cycles.length;
      let ticks=0n,hits=0n;
      do{
        const j=stack.pop();
        paths[j]={cycle,head:0n};
        ticks+=BigInt(rows[j].delay);
        hits+=BigInt(rows[j].emit);
      }while(!paths[q]);
      cycles.push({ticks,hits});
    }
    while(stack.length){
      const j=stack.pop(),r=rows[j],next=paths[r.next];
      paths[j]={cycle:next.cycle,head:BigInt(r.delay)+next.head};
    }
  }
  return {paths,cycles};
}

function word(a,b,d){
  if(!a.hits)return {span:b.ticks,length:0n};
  const g=gcd(a.hits,d),s=a.ticks*(d/g),copies=b.ticks/gcd(b.ticks,s);
  return {span:s*copies,length:(a.hits/g)*copies};
}

function bound(clocks,{from,to,every},size,budget){
  const A=clocks[from].cycles,B=clocks[to].cycles;
  charge(budget,"work",A.length*B.length);
  let limit=0n;
  for(const a of A)for(const b of from===to?[a]:B){
    const {length}=word(a,b,BigInt(every));
    if(length>limit)limit=length;
  }
  if(limit>BigInt(budget.steps))reject("delivery limit");
  charge(budget,"steps",Number(limit));
  charge(budget,"space",3*size+32*Number(limit));
  charge(budget,"work",size*(1+Number(limit)));
  return limit;
}

function physical(rows,w,digits){
  const Z=eye(w),groups=[];
  for(const digit of digits){
    const part=new Set([digit]);
    for(const i of part)for(const {matrix:M} of rows)for(let j=0;j<w;j++)if(M[i][j]||M[j][i]){
      part.add(j);
      if(part.size>3)return;
    }
    if(digits.some(j=>j!==digit&&part.has(j)))return;
    const order=[...part];
    groups.push({O:order.map(j=>Z[j]),B:Z.map(r=>order.map(j=>r[j])),
      T:rows.map(({matrix:M})=>order.map(i=>order.map(j=>M[i][j]).concat(M[i][w])))});
  }
  return groups;
}

function certify(rows,w,digits,blocks){
  const Z=eye(w),R=eye(w);
  ensure(blocks.length===digits.length,"wire partition");
  for(const [i,{O,B,T}] of blocks.entries()){
    ensure(same([O[0]],[Z[digits[i]]]),"read port");
    for(const [k,j] of digits.entries())for(const [h,r] of O.entries())
      ensure(r[j]===+(k===i&&h===0),"write port");
    for(const [q,{matrix:M}] of rows.entries()){
      const D=T[q].map(r=>r.slice(0,-1));
      ensure(same(mul(O,M),mul(D,O).map((r,k)=>r.concat(T[q][k].at(-1)))),"induced affine map");
    }
    const P=mul(B,O);
    for(let a=0;a<w;a++)for(let b=0;b<w;b++)R[a][b]=(R[a][b]-P[a][b])&15;
  }
  if(!R.some(r=>r.some(Boolean)))return null;
  for(const j of digits)ensure(R.every(r=>!r[j]),"residual port");
  for(const {matrix:M} of rows){
    const A=M.map(r=>r.slice(0,w));
    ensure(same(mul(A,R),mul(R,A)),"residual leakage");
  }
  return R;
}

function discover(program){
  const {nodes,wires}=program,budget=allocation({});
  if(nodes.some(n=>n.kind!=="machine")||wires.some(w=>w.action.op==="goto"))reject("controls");
  const clocks=nodes.map(clock),ports=nodes.map(()=>[]);
  wires.forEach(({from,to},j)=>{
    if(nodes[from].rows.some(r=>r.emit))ports[to].push(j);
  });
  const groups=nodes.map(({rows,width:w},i)=>{
    const ids=ports[i];
    if(!ids.length)return null;
    const digits=ids.map(j=>wires[j].action.digit);
    if(new Set(digits).size!==ids.length)reject("shared port");
    charge(budget,"work",rows.length*w*w*(8*w+8*ids.length));
    for(const {matrix:M} of rows)for(const a of digits)for(const b of digits)
      if(a!==b&&M[a][b])reject("coupled ports");
    let blocks=physical(rows,w,digits);
    if(!blocks){
      const plan=reduce({ops:rows},ids.map(j=>({ids:[j],factor:1})),wires,w,budget);
      if(!plan||plan.blocks.length!==ids.length)reject("basis");
      blocks=plan.blocks.map(({O,B},k)=>({O,B,T:plan.rows[k].ops.map(r=>r.matrix)}));
    }
    for(const [k,b] of blocks.entries()){
      if(b.O.length>3)reject("local width");
      b.wire=ids[k];
      b.limit=bound(clocks,wires[b.wire],16**b.O.length,budget);
    }
    const residual=certify(rows,w,digits,blocks);
    return {blocks,residual};
  });
  return {type:"Trajectory",program,clocks,groups};
}

function writes(x,{op,value},n=1n){
  if(!n)return x;
  if(op==="set")x[0]=value;
  else if(op==="xor")x[0]^=value*Number(n&1n);
  else x[0]=(x[0]+value*Number(n&15n))&15;
  return x;
}

function orbit(d){
  const size=16**d,position=new Int32Array(size),path=new Uint16Array(size),next=new Int32Array(size);
  const decode=v=>list(d,i=>(v>>4*i)&15);
  const encode=x=>x.reduce((v,a,i)=>v|(a<<4*i),0);
  let saved;
  return function power(x,n,step){
    if(!n)return x;
    if(step!==saved){saved=step;next.fill(-1)}
    if(n===1n)return step(x);
    position.fill(-1);
    let k=encode(x),i=0;
    while(BigInt(i)<n){
      const a=position[k];
      if(a>=0)return decode(path[a+Number((n-BigInt(a))%BigInt(i-a))]);
      position[k]=i;
      path[i++]=k;
      if(next[k]<0)next[k]=encode(step(decode(k)));
      k=next[k];
    }
    return decode(k);
  };
}

function autonomous(node,group){
  if(node.rows.length!==1)return machine(node);
  const row=node.rows[0],delay=BigInt(row.delay);
  const apply=group&&!group.residual?null:powers(row.matrix);
  const completed=(s,t)=>(BigInt(s.age)+t)/delay;
  const count=(s,t)=>row.emit?completed(s,t):0n;
  const select=(s,k)=>row.emit?k*delay-BigInt(s.age):null;
  function advance(s,t){
    const rounds=completed(s,t),age=Number((BigInt(s.age)+t)%delay);
    return {q:0,age,x:apply?apply(s.x,rounds):s.x,
      pulses:s.pulses+(row.emit?rounds:0n),rounds:s.rounds+rounds};
  }
  return {advance,select,count};
}

function integral(b,w,delaySrc,delayDst){
  const steps=delaySrc*BigInt(w.every)/delayDst,apply=powers(b.T[0]),repeat=orbit(b.O.length);
  const step=x=>writes(apply(x,steps),w.action);
  return (x,src,dst,stop,{count,first})=>{
    const n=(stop+BigInt(dst.age))/delayDst;
    if(!count)return apply(x,n);
    const firstRow=(first*delaySrc-BigInt(src.age)+BigInt(dst.age))/delayDst;
    const z=writes(apply(x,firstRow),w.action);
    return apply(repeat(z,count-1n,step),n-firstRow-(count-1n)*steps);
  };
}

function gap(machine,state,t){
  const d=state.x.length;
  const sample=j=>machine.advance({...state,x:list(d,k=>+(j===k))},t);
  const end=sample(-1),base=end.x;
  if(end.rounds===state.rounds)return {end,apply:x=>x};
  const cols=list(d,j=>sample(j).x.map((v,i)=>(v-base[i])&15));
  function apply(x){
    const y=base.slice();
    for(let j=0;j<d;j++)for(let i=0;i<d;i++)y[i]+=cols[j][i]*x[j];
    for(let i=0;i<d;i++)y[i]&=15;
    return y;
  }
  return {end,apply};
}

function calendar(b,w,clocks,models,nodes){
  const {from,to,action}=w,A=clocks[from],B=clocks[to],source=models[from],rows=nodes[to].rows;
  const d=BigInt(w.every),width=b.O.length;
  if(nodes[from].rows.length===1&&rows.length===1){
    const a=BigInt(nodes[from].rows[0].delay),r=BigInt(rows[0].delay);
    if(!(a*d%r))return integral(b,w,a,r);
  }
  const local=machine({kind:"machine",width,rows:rows.map((r,i)=>({...r,matrix:b.T[i]}))});
  const repeat=orbit(width);
  let cache;
  function build(src,dst,first,span,length,key){
    const gaps=[];
    let last=0n,p=dst;
    for(let j=0n;j<length;j++){
      const at=source.select(src,first+d*j);
      ensure(at>last&&at<=span,"word order");
      const {end,apply}=gap(local,p,at-last);
      gaps.push(apply);
      p=end;
      last=at;
    }
    const tail=gap(local,p,span-last);
    ensure(tail.end.q===dst.q&&tail.end.age===dst.age,"word clock");
    function step(x){
      for(const apply of gaps)x=writes(apply(x),action);
      return tail.apply(x);
    }
    return {key,step};
  }
  return function run(x,src,dst,stop,{count,first}){
    let p={...dst,x},t=0n,k=0n;
    if(!count)return local.advance(p,stop).x;
    const a=A.paths[src.q],r=B.paths[dst.q];
    const until=(u,v)=>u.head?u.head-BigInt(v.age):0n;
    const ha=until(a,src),hr=until(r,dst);
    const due=t=>(source.count(src,t)+d-first)/d;
    function move(end){p=local.advance(p,end-t);t=end}
    function consume(n){writes(p.x,action,n-k);k=n}
    while(t<stop&&t<hr){
      const next=t+BigInt(rows[p.q].delay-p.age),end=next<stop?next:stop;
      consume(due(end-1n));
      move(end);
      consume(due(end));
    }
    function through(end,n){
      while(k<n){
        move(source.select(src,first+k*d));
        writes(p.x,action);
        k++;
      }
      move(end);
    }
    if(t<ha&&t<stop){
      const end=ha<stop?ha:stop;
      through(end,due(end));
    }
    if(t===stop)return p.x;
    const {span,length}=word(A.cycles[a.cycle],B.cycles[r.cycle],d);
    ensure(length<=b.limit,"calendar bound");
    const laps=(stop-t)/span;
    if(length&&laps){
      const u=t?source.advance(src,t):src;
      const ord=d-(u.pulses+BigInt(w.phase))%d;
      const key=[u.q,u.age,ord,p.q,p.age].join("/");
      if(cache?.key!==key)cache=build(u,p,ord,span,length,key);
      p.x=repeat(p.x,laps,cache.step);
      t+=laps*span;
      k+=laps*length;
    }
    ensure(k<=count&&count-k<=length,"suffix count");
    through(stop,count);
    return p.x;
  };
}

function build(p){
  let proof;
  try{proof=discover(p.program)}
  catch(e){
    if(e instanceof Refusal)return Object.freeze({accepted:false,reason:e.message,proof:()=>null});
    throw e;
  }
  const {nodes,wires}=p.program,{clocks,groups}=proof,models=nodes.map((n,i)=>autonomous(n,groups[i]));
  const runs=groups.map(g=>g?.blocks.map(b=>calendar(b,wires[b.wire],clocks,models,nodes)));
  function advance(s,dt,watch){
    const state=p.native(s,0n,watch).state,v=state.parts;
    time(state.t+time(dt));
    let stop=dt,hit=null;
    if(watch!=null){
      const j=watch.node,at=models[j].select(v[j],1n);
      if(at!==null&&at<=stop){stop=at;hit={node:j,event:"pulse",lanes:[],t:state.t+at}}
    }
    const end=models.map((m,i)=>m.advance(v[i],stop));
    const edges=wires.map(({from:i,every,phase},k)=>{
      const d=BigInt(every),r=(v[i].pulses+BigInt(phase))%d;
      const count=(end[i].pulses-v[i].pulses+r)/d;
      state.counts[k]+=count;
      return {count,first:d-r};
    });
    for(const [i,g] of groups.entries())if(g){
      const answer=g.residual?map(g.residual,end[i].x):Array(nodes[i].width).fill(0);
      for(const [k,b] of g.blocks.entries()){
        const x=map(b.O,v[i].x),src=v[wires[b.wire].from];
        const y=map(b.B,runs[i][k](x,src,v[i],stop,edges[b.wire]));
        for(let h=0;h<y.length;h++)answer[h]=(answer[h]+y[h])&15;
      }
      end[i].x=answer;
    }
    for(const a of end){a.q|=0;a.x=a.x.map(x=>x|0)}
    state.parts=end;
    state.t+=stop;
    return {state,hit,work:{route:"trajectory",cuts:0,skipped:0n,calls:0n,clocks:0n}};
  }
  return Object.freeze({accepted:true,proof:()=>structuredClone(proof),advance});
}
module.exports={build};
