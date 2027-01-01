"use strict";
function record(x,keys){
  if(!x||Object.getPrototypeOf(x)!==Object.prototype||Object.keys(x).length!==keys.length||
    keys.some(k=>!Object.hasOwn(x,k)))throw TypeError("machine fields");
}
function integer(x,lo,hi){
  if(!Number.isInteger(x)||x<lo||x>hi)throw RangeError("machine integer");
  return x;
}
function natural(x,lo=0n){
  if(typeof x!=="bigint"||x<lo)throw RangeError("machine BigInt");
  return x;
}
function list(a,n){
  if(!Array.isArray(a)||a.length!==n)throw TypeError("machine vector");
  for(let i=0;i<n;i++)if(!Object.hasOwn(a,i))throw TypeError("machine hole");
  return a;
}
function digits(a,n){
  list(a,n);
  for(let i=0;i<n;i++)integer(a[i],0,15);
  return a;
}
function check(rows,width,s){
  record(s,["q","age","x","rounds","pulses"]);
  integer(s.q,0,rows.length-1);
  integer(s.age,0,rows[s.q].delay-1);
  digits(s.x,width);
  if(natural(s.pulses)>natural(s.rounds))throw RangeError("pulses exceed rounds");
  return s;
}
function exponent(d){
  let period=1n;
  for(let i=1n;i<=d;i++){
    let a=period,b=(1n<<i)-1n;
    const product=a*b;
    while(b)[a,b]=[b,a%b];
    period=product/a;
  }
  let power=1n;
  while(power<d)power*=2n;
  const start=8n*d,span=8n*power*period;
  return n=>n<start+span?n:start+(n-start)%span;
}
function machine(spec){
  record(spec,["kind","width","rows"]);
  if(spec.kind!=="machine"||!Array.isArray(spec.rows))throw TypeError("machine spec");
  const width=integer(spec.width,0,16),d=width+1,n=integer(spec.rows.length,1,256);
  const reduce=exponent(BigInt(d));
  const rows=Array.from(list(spec.rows,n),r=>{
    record(r,["next","delay","emit","matrix"]);
    const next=integer(r.next,0,n-1),delay=integer(r.delay,1,1000000000);
    if(typeof r.emit!=="boolean")throw TypeError("machine emit");
    const matrix=Array.from(list(r.matrix,width),a=>Array.from(digits(a,d)));
    const mat=new Uint8Array(d*d);
    for(let i=0;i<width;i++)mat.set(matrix[i],d*i);
    mat[d*d-1]=1;
    return {next,delay,matrix,mat,size:1,hits:+r.emit};
  });
  function multiply(a,b){
    const c=new Uint8Array(d*d);
    for(let i=0;i<d*d;i+=d)for(let j=0;j<d;j++){
      const v=a[i+j];
      if(v)for(let k=0;k<d;k++)c[i+k]+=v*b[j*d+k];
    }
    for(let i=0;i<c.length;i++)c[i]&=15;
    return c;
  }
  function apply(m,x){
    const out=Array(width);
    for(let i=0;i<width;i++){
      let y=m[i*d+width];
      for(let j=0;j<width;j++)y+=m[i*d+j]*x[j];
      out[i]=y&15;
    }
    return out;
  }
  function join(a,b){
    return {next:b.next,size:a.size+b.size,delay:a.delay+b.delay,hits:a.hits+b.hits,a,b};
  }
  function matrix(r){
    return r.mat??=multiply(matrix(r.b),matrix(r.a));
  }
  const jumps=[rows];
  for(let span=2;span<n;span*=2){
    const last=jumps.at(-1);
    jumps.push(last.map(r=>join(r,last[r.next])));
  }
  const routes=[],seen=new Set();
  function trace(q){
    if(routes[q])return routes[q];
    if(seen.has(q)){
      let lap=rows[q];
      const offsets=[];
      for(;;){
        if(lap.hits>offsets.length)offsets.push(lap.delay);
        if(lap.next===q)break;
        lap=join(lap,rows[lap.next]);
      }
      const cycle={lap,offsets,time:BigInt(lap.delay),size:BigInt(lap.size),hits:BigInt(lap.hits),powers:[]};
      return routes[q]={cycle,head:null,time:0n,size:0n,hits:0n};
    }
    seen.add(q);
    const tail=trace(rows[q].next);
    if(routes[q])return routes[q];
    const head=tail.head?join(rows[q],tail.head):rows[q];
    return routes[q]={cycle:tail.cycle,head,time:BigInt(head.delay),size:BigInt(head.size),hits:BigInt(head.hits)};
  }
  for(let q=0;q<n;q++)trace(q);
  function repeat(cycle,laps,x){
    const p=cycle.powers;
    let k=reduce(laps);
    for(let i=0;k;i++,k>>=1n){
      if(i===p.length)p.push(i?multiply(p[i-1],p[i-1]):matrix(cycle.lap));
      if(k&1n)x=apply(p[i],x);
    }
    return x;
  }
  const initial=()=>({q:0,age:0,x:Array(width).fill(0),rounds:0n,pulses:0n});
  const validate=s=>check(rows,width,s);
  function project(s,dt,full){
    validate(s);
    let time=natural(dt)+BigInt(s.age),q=s.q,x=full&&width?s.x:null;
    let rounds=0n,hits=0n;
    const path=routes[q];
    if(time>=path.time){
      const c=path.cycle;
      time-=path.time;
      const laps=time/c.time;
      time%=c.time;
      q=c.lap.next;
      hits=path.hits+laps*c.hits;
      if(full)rounds=path.size+laps*c.size;
      if(x&&path.head)x=apply(matrix(path.head),x);
      if(x&&laps)x=repeat(c,laps,x);
    }
    let age=Number(time),steps=0,extra=0;
    for(let i=jumps.length-1;i>=0;i--){
      const r=jumps[i][q];
      if(r.delay>age)continue;
      age-=r.delay;
      steps+=r.size;
      extra+=r.hits;
      if(x)x=apply(matrix(r),x);
      q=r.next;
    }
    hits+=BigInt(extra);
    if(!full)return hits;
    return {q,age,x:x&&x!==s.x?x:s.x.slice(),rounds:s.rounds+rounds+BigInt(steps),pulses:s.pulses+hits};
  }
  function select(s,k){
    validate(s);
    natural(k,1n);
    let q=s.q;
    const path=routes[q],c=path.cycle;
    if(k>path.hits){
      if(!c.hits)return null;
      const i=k-path.hits-1n;
      return path.time+i/c.hits*c.time+BigInt(c.offsets[Number(i%c.hits)]-s.age);
    }
    let rank=Number(k),t=-s.age;
    for(let i=jumps.length-1;i>=0;i--){
      const r=jumps[i][q];
      if(r.hits>=rank)continue;
      t+=r.delay;
      rank-=r.hits;
      q=r.next;
    }
    return BigInt(t+rows[q].delay);
  }
  function direct(s,dt){
    validate(s);
    natural(dt);
    let {q,age,rounds,pulses}=s,x=s.x.slice();
    for(let i=0n;i<dt;i++){
      const r=rows[q];
      if(++age<r.delay)continue;
      age=0;
      x=r.matrix.map(a=>x.reduce((v,b,j)=>v+b*a[j],a[width])%16);
      q=r.next;
      rounds++;
      if(r.hits)pulses++;
    }
    return {q,age,x,rounds,pulses};
  }
  return Object.freeze({initial,validate,direct,select,advance:(s,t)=>project(s,t,true),count:(s,t)=>project(s,t,false)});
}
function bind(program){
  const {verify}=require("../../foundry/web/discovery.js");
  const {one}=require("../../confluence/web/stages.js");
  const {devices,wires,start,proof}=structuredClone(program);
  const {rows,controls,guard}=verify(devices,wires,proof);
  const s=one(start);
  if(devices[0].publish!==0n||s.pc!==guard.pc||s.flags!==guard.flags||s.regs!==guard.regs||
    s.ram.some(Boolean))throw RangeError("expected unpublished Foundry reset");
  const spec={kind:"machine",width:16-controls.length,
    rows:rows.map(({next,cost,matrix})=>({next,delay:cost,emit:true,matrix}))};
  return {devices,wires,controls,s,spec};
}
function fromFoundry(program){
  return bind(program).spec;
}
function guest(program,state){
  const {prepare}=require("../../confluence/web/stages.js");
  const {create}=require("../../continuity/web/scalar.js");
  const {devices,wires,controls,s,spec}=bind(program);
  const {q,age,x}=check(spec.rows,spec.width,state);
  for(let i=0,j=0;i<16;i++){
    const k=controls.indexOf(i);
    s.ram[i]=k<0?x[j++]:(q>>(4*k))&15;
  }
  const run=create(prepare(devices,wires));
  for(let i=0;i<age;i++)run.tick(s,[]);
  return s;
}
module.exports={machine,fromFoundry,guest};
