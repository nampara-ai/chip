"use strict";
const {time}=require("../../mosaic/web/state.js");
const {compile}=require("../../helix/web/fiber.js");
const {Refusal}=require("../../helix/web/clock.js");
const mask=0x0f0f0f0f;
const shift=i=>(i&3)*8+(i>>2)*4;
function pack(x){
  let z=0;
  for(let i=0;i<x.length;i++)z|=x[i]<<shift(i);
  return z;
}
function unpack(z,w){
  const x=Array(w);
  for(let i=0;i<w;i++)x[i]=z>>>shift(i)&15;
  return x;
}
function op(a){
  const M=a.matrix;
  if(!M){
    const pos=shift(a.digit);
    return {a,m:15<<pos,b:a.value<<pos,k:a.op==="add"?1:a.op==="set"?2:3,cols:null};
  }
  const w=M.length,n=w>4?2:1,cols=Array(n*(w+1)).fill(0);
  for(let i=0;i<w;i++)for(let j=0;j<=w;j++)cols[j*n+(i>>2)]|=M[i][j]<<((i&3)*8);
  return {a,m:0,b:0,k:0,cols};
}
function walk(x,w,ops,end){
  for(let p=0;p<end;p++){
    const v=ops[p];
    if(v.k===0){
      const M=v.cols;
      if(w<=4){
        let a=M[w];
        for(let j=0;j<w;j++)a=(a+Math.imul(M[j],x>>>(8*j)&15))&mask;
        x=a;
      }else{
        let a=M[2*w],b=M[2*w+1];
        for(let j=0;j<w;j++){
          const u=x>>>shift(j)&15;
          a=(a+Math.imul(M[2*j],u))&mask;
          b=(b+Math.imul(M[2*j+1],u))&mask;
        }
        x=a|(b<<4);
      }
    }else if(v.k===1)x=(x&~v.m)|((x+v.b)&v.m);
    else if(v.k===2)x=(x&~v.m)|v.b;
    else x^=v.b;
  }
  return x;
}
function repeat(x,w,body,n,budget){
  const k=body.length;
  if(!k||!n)return x;
  let anchor=x,len=1,span=0;
  const cap=Math.min(Math.floor(budget.direct/(2*k)),2048);
  const bound=n>BigInt(cap)?cap:Number(n);
  for(let j=1;j<=bound;j++){
    x=walk(x,w,body,k);
    span++;
    if(x===anchor){
      const left=Number((n-BigInt(j))%BigInt(span));
      budget.direct-=(j+left)*k;
      for(let a=0;a<left;a++)x=walk(x,w,body,k);
      return x;
    }
    if(span===len){anchor=x;span=0;len*=2}
  }
  budget.direct-=bound*k;
  if(n===BigInt(bound))return x;
  const y=unpack(x,w),lift=compile(body.map(z=>z.a),y,budget);
  return pack(lift.advance(y,n-BigInt(bound)));
}
function gcd(a,b){
  while(b){const t=a%b;a=b;b=t}
  return a;
}
function discover(nodes,wires,actions,rows,s,offset){
  const n=nodes.length;
  const q=[],age=[],rounds=[],pulses=[],emit=[],first=[],streams=[];
  for(let i=0;i<n;i++){
    q.push(s.parts[i].q);
    age.push(s.parts[i].age);
    rounds.push(0);
    pulses.push(0);
    streams.push([]);
  }
  const states=[],ticks=[];
  let t=0,anchor=0,width=1;
  for(let k=0;k<=256;k++){
    if(k){
      const base=states[anchor];
      let same=true;
      for(let i=0;i<n;i++)if(base.q[i]!==q[i]||base.age[i]!==age[i]){same=false;break}
      if(same)for(let j=0;j<wires.length;j++)if(!actions[j]){
        const {every,from}=wires[j];
        if((pulses[from]-base.pulses[from])%every){same=false;break}
      }
      if(same){
        const head=ticks[anchor],period=t-head;
        const dr=rounds.map((x,i)=>x-base.rounds[i]),dp=pulses.map((x,i)=>x-base.pulses[i]);
        return {head,period,states,ticks,dr,dp,first,streams};
      }
      if(k-anchor===width){anchor=k;width*=2}
    }
    ticks.push(t);
    states.push({q:q.slice(),age:age.slice(),rounds:rounds.slice(),pulses:pulses.slice()});
    let delta=Infinity;
    for(let i=0;i<n;i++)delta=Math.min(delta,nodes[i].rows[q[i]].delay-age[i]);
    t+=delta;
    for(let i=0;i<n;i++){
      emit[i]=false;
      const r=nodes[i].rows[q[i]];
      age[i]+=delta;
      if(age[i]===r.delay){
        streams[i].push({t,op:rows[i][q[i]]??=op(r),id:-1,k:0});
        rounds[i]++;
        age[i]=0;
        q[i]=r.next|0;
        if(r.emit){
          emit[i]=true;
          if(!first[i])first[i]=t;
          pulses[i]++;
        }
      }
    }
    for(let j=0;j<wires.length;j++){
      const {from,to,every,action}=wires[j];
      if(!emit[from])continue;
      if(actions[j])streams[to].push({t,op:actions[j],id:j,k:pulses[from]});
      else if((offset[j]+pulses[from])%every===0){q[to]=action.value|0;age[to]=0}
    }
  }
}
function aligned(control,s,old,offset,actions){
  if(!control)return false;
  const base=control.states[0];
  for(let i=0;i<s.parts.length;i++){
    const p=s.parts[i];
    if(p.q!==base.q[i]||p.age!==base.age[i])return false;
  }
  for(let j=0;j<actions.length;j++)if(!actions[j]&&offset[j]!==old[j])return false;
  return true;
}
function words(c,wires,offset){
  let remaining=16384;
  const result=[];
  for(const stream of c.streams){
    let stride=1;
    for(const item of stream)if(item.id>=0&&item.t>c.head){
      const w=wires[item.id],d=w.every/gcd(w.every,c.dp[w.from]);
      stride=stride/gcd(stride,d)*d;
      if(stride>remaining)return;
    }
    remaining-=stream.length*stride;
    if(remaining<0)return;
    const ops=[],times=[];
    for(let h=0;h<stride;h++){
      for(const {t,op,id,k} of stream){
        if(h&&t<=c.head)continue;
        if(id>=0){
          const w=wires[id];
          if((offset[id]+k+h*c.dp[w.from])%w.every)continue;
        }
        ops.push(op);
        times.push(t+h*c.period);
      }
    }
    let pre=0;
    while(pre<times.length&&times[pre]<=c.head)pre++;
    result.push({stride:BigInt(stride),ops,times,pre,body:ops.slice(pre)});
  }
  return result;
}
function upper(a,t){
  let l=0,r=a.length;
  while(l<r){
    const m=(l+r)>>1;
    if(a[m]<=t)l=m+1;
    else r=m;
  }
  return l;
}
function build(p){
  const {nodes,wires}=p.program;
  if(nodes.length>16||wires.length>128||nodes.some(n=>n.kind!=="machine"||n.width>8)||!wires.some(w=>w.action.op==="goto"))return null;
  const rows=nodes.map(()=>[]),actions=wires.map(w=>w.action.op==="goto"?null:op(w.action));
  let c,old,lists;
  function advance(s,t,watch){
    const state=p.native(s,0n,watch).state;
    time(state.t+time(t));
    const offset=wires.map(w=>w.every===1?0:Number((state.parts[w.from].pulses+BigInt(w.phase))%BigInt(w.every)));
    if(!aligned(c,state,old,offset,actions)){
      c=discover(nodes,wires,actions,rows,state,offset);
      if(!c)return;
      lists=undefined;
    }
    if(!lists||offset.some((v,j)=>v!==old[j])){
      old=offset;
      lists=words(c,wires,offset);
      if(!lists)return;
    }
    let stop=t,hit=null;
    if(watch!=null){
      const node=watch.node,at=c.first[node];
      if(at&&BigInt(at)<=stop){stop=BigInt(at);hit={t:state.t+stop,node,event:"pulse",lanes:[]}}
    }
    const head=BigInt(c.head),period=BigInt(c.period);
    const laps=stop<head?0n:(stop-head)/period;
    const cut=Number(stop-laps*period),j=upper(c.ticks,cut)-1,base=c.states[j];
    const budget={work:4000000,direct:65536,lifts:8192};
    for(let i=0;i<nodes.length;i++){
      const part=state.parts[i],w=part.x.length;
      if(w){
        const {pre,ops,times,body,stride}=lists[i];
        const tail=upper(times,cut+Number(laps%stride)*c.period);
        let x=walk(pack(part.x),w,ops,Math.min(pre,tail));
        try{x=repeat(x,w,body,laps/stride,budget)}
        catch(e){if(e instanceof Refusal)return;throw e}
        part.x=unpack(walk(x,w,body,Math.max(0,tail-pre)),w);
      }
      part.q=base.q[i]|0;
      part.age=base.age[i]+(cut-c.ticks[j]);
      part.rounds+=BigInt(base.rounds[i])+laps*BigInt(c.dr[i]);
      part.pulses+=BigInt(base.pulses[i])+laps*BigInt(c.dp[i]);
    }
    for(let j=0;j<wires.length;j++){
      const {from,phase,every}=wires[j],d=BigInt(every),h=BigInt(phase);
      state.counts[j]+=(state.parts[from].pulses+h)/d-(s.parts[from].pulses+h)/d;
    }
    state.t+=stop;
    return {state,hit,work:{route:"paired",cuts:0,calls:0n,clocks:0n,skipped:0n}};
  }
  return Object.freeze({advance});
}
module.exports={build};
