"use strict";
const {time}=require("../../mosaic/web/state.js");
const {powers}=require("../../helix/web/fiber.js");
const stabilizer=4n*3n,exponent=16n*4n*3n*7n;
const list=(n,f)=>Array.from({length:n},(_,j)=>f(j));
const dot=(row,x)=>{
  let v=0;
  for(let j=0;j<row.length;j++)v+=row[j]*x[j];
  return v&15;
};
function inverse(M){
  const n=M.length;
  const B=list(n,i=>list(n,j=>+(i===j))),A=M.map(r=>r.slice());
  for(let j=0;j<n;j++){
    let p=j;
    while(p<n&&!(A[p][j]&1))p++;
    if(p===n)return;
    [A[j],A[p]]=[A[p],A[j]];
    [B[j],B[p]]=[B[p],B[j]];
    const a=A[j],b=B[j];
    let inv=1;
    while((inv*a[j]&15)!==1)inv+=2;
    for(let k=0;k<n;k++){a[k]=a[k]*inv&15;b[k]=b[k]*inv&15}
    for(let i=0;i<n;i++){
      const v=A[i][j];
      if(i===j||!v)continue;
      for(let k=0;k<n;k++){
        A[i][k]=(A[i][k]-v*a[k])&15;
        B[i][k]=(B[i][k]-v*b[k])&15;
      }
    }
  }
  return B;
}
function chart(M,ports){
  const w=M.length,O=[],blocks=[];
  if(ports.length*2<w||ports.length>w)return;
  for(const {digit:j} of ports){
    const u=M[j].slice(0,w);
    u[j]=0;
    for(const p of ports)if(u[p.digit])return;
    const k=O.length;
    O.push(list(w,i=>+(i===j)));
    const d=u.some(Boolean)?2:1;
    if(d===2)O.push(u);
    blocks.push({k,d});
  }
  if(O.length!==w)return;
  const B=inverse(O);
  if(!B)return;
  for(const b of blocks){
    const {k,d}=b;
    const j=O[k].indexOf(1);
    if(d===1){
      b.map=[M[j][j],0,M[j][w],0,0,0];
      continue;
    }
    const u=O[k+1],v=Array(w+1).fill(0);
    for(let r=0;r<w;r++)if(u[r])for(let h=0;h<=w;h++)v[h]+=u[r]*M[r][h];
    const a=v[j]&15;
    let c=0;
    for(let r=0;r<w;r++)c+=v[r]*B[r][k+1];
    c&=15;
    for(let r=0;r<w;r++)if((v[r]-a*O[k][r]-c*u[r])&15)return;
    b.map=[M[j][j],1,M[j][w],a,c,v[w]&15];
  }
  return {O,B,blocks};
}
function product(a,b){
  const [x,y,z,r,s,t]=a,[i,j,k,l,m,n]=b;
  return [(x*i+y*l)&15,(x*j+y*m)&15,(x*k+y*n+z)&15,
    (r*i+s*l)&15,(r*j+s*m)&15,(r*k+s*n+t)&15];
}
function apply(a,z){
  if(!a)return z;
  const x=z&15,y=z>>4;
  return (a[0]*x+a[1]*y+a[2]&15)|((a[3]*x+a[4]*y+a[5]&15)<<4);
}
function local(b,{step,action:{op,value}}){
  const squared=[b.map],path=new Uint8Array(256),position=new Int16Array(256),jump=new Int16Array(256);
  jump.fill(-1);
  function power(n){
    if(n>0xffffffffn)n=stabilizer+(n-stabilizer)%exponent;
    let y;
    for(let i=0;n;n>>=1n,i++){
      if(!squared[i])squared[i]=product(squared[i-1],squared[i-1]);
      if(n&1n)y=y?product(squared[i],y):squared[i];
    }
    return y;
  }
  function write(z){
    return op==="xor"?z^value:(z&240)|(op==="set"?value:(z+value)&15);
  }
  const gap=power(step);
  return function run(z,n,count,first){
    if(!count)return apply(power(n),z);
    z=write(apply(power(first),z));
    const m=count-1n,limit=m<256n?Number(m):256;
    if(limit){
      position.fill(-1);
      let i=0;
      while(i<limit&&position[z]<0){
        position[z]=i;
        path[i++]=z;
        if(jump[z]<0)jump[z]=write(apply(gap,z));
        z=jump[z];
      }
      if(m>BigInt(i)){
        const start=position[z];
        z=path[start+Number((m-BigInt(start))%BigInt(i-start))];
      }
    }
    return apply(power(n-first-m*step),z);
  };
}
function build(p){
  const {nodes,wires}=p.program;
  if(nodes.some(n=>n.kind!=="machine"||n.rows.length!==1))return;
  const rows=nodes.map(n=>n.rows[0]),delays=rows.map(r=>BigInt(r.delay));
  const groups=nodes.map(()=>[]);
  for(const [j,w] of wires.entries()){
    if(w.action.op==="goto")return;
    if(!rows[w.from].emit)continue;
    const d=BigInt(w.every),stride=delays[w.from]*d,D=delays[w.to];
    if(stride%D)return;
    groups[w.to].push({j,d,h:BigInt(w.phase),from:w.from,digit:w.action.digit,step:stride/D,action:w.action});
  }
  const charts=[],runs=[];
  for(const [i,g] of groups.entries()){
    if(!g.length){
      charts.push(null);
      runs.push(powers(rows[i].matrix));
      continue;
    }
    const c=chart(rows[i].matrix,g);
    if(!c)return;
    const {O,B,blocks}=c,localRuns=blocks.map((b,k)=>local(b,g[k]));
    charts.push(c);
    runs.push((x,n,s,age,rounds,counts)=>{
      const y=O.map(row=>dot(row,x));
      for(let a=0;a<g.length;a++){
        const {from,d,h,j}=g[a],v=s.parts[from];
        const r=(v.pulses+h)%d,count=(rounds[from]+r)/d;
        counts[j]+=count;
        const first=((d-r)*delays[from]-BigInt(v.age)+age)/delays[i];
        const {k,d:dim}=blocks[a],z=localRuns[a](y[k]|(dim>1?y[k+1]<<4:0),n,count,first);
        y[k]=z&15;
        if(dim>1)y[k+1]=z>>4;
      }
      return B.map(row=>dot(row,y));
    });
  }
  function advance(s,t,w){
    const state=p.native(s,0n,w).state;
    time(state.t+time(t));
    let hit=null;
    if(w!=null){
      const j=w.node,at=delays[j]-BigInt(state.parts[j].age);
      if(rows[j].emit&&at<=t){
        t=at;
        hit={node:j,event:"pulse",lanes:[],t:state.t+t};
      }
    }
    const rounds=state.parts.map((v,i)=>(t+BigInt(v.age))/delays[i]);
    for(let i=0;i<rows.length;i++){
      const v=state.parts[i],n=rounds[i],age=BigInt(v.age);
      v.x=runs[i](v.x,n,s,age,rounds,state.counts);
      v.rounds+=n;
      if(rows[i].emit)v.pulses+=n;
      v.age=Number((age+t)%delays[i]);
    }
    state.t+=t;
    return {state,hit,work:{route:"kernel",cuts:0,skipped:0n,clocks:0n,calls:0n}};
  }
  return Object.freeze({advance,proof:()=>structuredClone({type:"Kernel",program:p.program,charts})});
}
module.exports={build,chart};
