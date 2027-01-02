"use strict";
const {time}=require("../../mosaic/web/state.js");
function jumps(matrix){
  const d=matrix.length,width=d+1;
  const powers=[Uint8Array.from(matrix.flat())],memo=[];
  function product(A,B){
    const C=new Uint8Array(d*width);
    for(let i=0;i<C.length;i+=width){
      C[i+d]=A[i+d];
      for(let k=0;k<d;k++){
        const v=A[i+k];
        if(v)for(let j=0;j<width;j++)C[i+j]+=v*B[k*width+j];
      }
      for(let j=i;j<i+width;j++)C[j]&=15;
    }
    return C;
  }
  function compose(n){
    let out;
    for(let j=0;n;j++,n>>>=1){
      if(!powers[j])powers[j]=product(powers[j-1],powers[j-1]);
      if(n&1)out=out?product(out,powers[j]):powers[j];
    }
    return out;
  }
  const temp=new Int32Array(Math.ceil(d/4));
  function pack(M){
    const cols=new Int32Array(temp.length*width);
    for(let r=0;r<d;r++){
      const base=(r>>2)*width;
      for(let j=0;j<width;j++)cols[base+j]|=M[r*width+j]<<((r&3)*8);
    }
    return cols;
  }
  return function advance(x,n){
    if(!n)return;
    const M=n<=128?(memo[n]??=pack(compose(n))):pack(compose(n));
    for(let i=0,r=0;i<temp.length;i++,r+=width){
      let v=M[r+d];
      for(let j=0;j<d;j++)v=(v+Math.imul(M[r+j],x[j]))&0x0f0f0f0f;
      temp[i]=v;
    }
    for(let j=0;j<d;j++)x[j]=temp[j>>2]>>>((j&3)*8)&15;
  };
}
function sparse(p){
  const {nodes,wires}=p.program;
  if(nodes.some(n=>n.kind!=="machine"||n.rows.length!==1)||wires.some(w=>w.action.op==="goto"))return;
  const rows=nodes.map(n=>n.rows[0]),runs=rows.map(r=>jumps(r.matrix)),ports=nodes.map(()=>[]);
  for(const [j,w] of wires.entries())if(rows[w.from].emit){
    const delay=rows[w.from].delay;
    ports[w.to].push({...w,j,delay,stride:Math.min(w.every*delay,1000000001)});
  }
  return function advance(s,dt,watch){
    if(time(dt)>1000000000n)return;
    const state=p.native(s,0n,watch).state;
    time(state.t+dt);
    let stop=Number(dt),hit=null,deliveries=0;
    if(watch!=null){
      const j=watch.node,at=rows[j].delay-state.parts[j].age;
      if(rows[j].emit&&at<=stop){
        stop=at;
        hit={node:j,event:"pulse",lanes:[],t:state.t+BigInt(at)};
      }
    }
    for(let i=0;i<nodes.length;i++){
      const {delay,emit}=rows[i],u=state.parts[i],x=u.x,group=ports[i],advance=runs[i];
      const next=group.map(w=>{
        const a=s.parts[w.from],r=Number((a.pulses+BigInt(w.phase))%BigInt(w.every));
        const time=(w.every-r)*w.delay;
        if(time>stop+a.age)return stop+1;
        const first=time-a.age;
        state.counts[w.j]+=BigInt(1+Math.floor((stop-first)/w.stride));
        return first;
      });
      let done=0;
      for(;;){
        let index=-1,at=stop+1;
        for(let k=0;k<next.length;k++)if(next[k]<at){index=k;at=next[k]}
        if(index===-1)break;
        const n=Math.floor((at+u.age)/delay);
        advance(x,n-done);
        done=n;
        const w=group[index],{digit,op,value}=w.action;
        x[digit]=op==="add"?(x[digit]+value)&15:op==="xor"?x[digit]^value:value|0;
        next[index]+=w.stride;
        deliveries++;
      }
      const rounds=Math.floor((stop+u.age)/delay);
      advance(x,rounds-done);
      u.rounds+=BigInt(rounds);
      if(emit)u.pulses+=BigInt(rounds);
      u.age=(stop+u.age)%delay;
    }
    state.t+=BigInt(stop);
    return {state,hit,work:{route:"sparse",deliveries,cuts:0,skipped:0n,calls:0n,clocks:0n}};
  };
}
module.exports={sparse};
