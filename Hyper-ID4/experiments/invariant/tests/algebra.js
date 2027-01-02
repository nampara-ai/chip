"use strict";
const assert=require("node:assert/strict");
const {floors,weighted,stable,power}=require("../web/floors.js");

const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const stats={scalar:0,weighted:0,wideScalar:0,wideWeighted:0,projections:0,
  ranks:[0,0,0],maxLead:0,maxPeriod:0,orbitPowers:0,unreducedPowers:0};
const giant=(1n<<8192n)+(1n<<4095n)+809n;
const companion=d=>list(d,i=>list(d,j=>i===d-1?2*Number(j===0):Number(j===i+1)));
const dense=d=>list(d,i=>list(d,j=>(i*7+j*11+i*j*3+Number(i===j))%16));
const matrices=[
  [[0]],
  [[3]],
  [[0,1],[2,0]],
  [[1,2],[3,7]],
  [[5,3,1],[0,2,7],[0,0,6]]
];
const vector=A=>list(A.length,i=>(5+7*i)%16);
const term=(t,m)=>t>0n?Number((t/m)%16n):0;
function update(A,v,x,k){
  return A.map((row,i)=>row.reduce((s,a,j)=>s+a*x[j],k*v[i])%16);
}
function scalar(n,m,a,b,want){
  assert.equal(floors(n,m,a,b),want);
  stats.scalar++;
  if(n>0xffffffffn)stats.wideScalar++;
}
function check(A,v,n,m,a,b,want){
  assert.deepEqual(weighted(A,v,n,m,a,b),want);
  stats.weighted++;
  if(n>0xffffffffn)stats.wideWeighted++;
}

for(let m=1n;m<=16n;m++)for(let a=1n;a<=16n;a++)for(let b=-32n;b<=32n;b++){
  let sum=0;
  for(let n=0n;n<=33n;n++){
    scalar(n,m,a,b,sum);
    sum=(sum+term(a*n+b,m))%16;
  }
}

function literal(A,m,a,b,points){
  const v=vector(A);
  let x=v.map(()=>0),sum=0,i=0n;
  for(const n of points){
    while(i<n){
      const k=term(a*i+b,m);
      x=update(A,v,x,k);
      sum=(sum+k)%16;
      i++;
    }
    scalar(n,m,a,b,sum);
    check(A,v,n,m,a,b,x);
  }
}
for(const A of matrices)for(let m=1n;m<=7n;m++)for(let a=1n;a<=8n;a++)
  for(let b=-9n;b<=9n;b++)literal(A,m,a,b,[0n,1n,2n,4n,7n,13n,31n]);

let f=1n,g=1n;
for(let i=0;i<110;i++)[f,g]=[g,f+g];
for(const [m,a] of [[f,g],[g,f],[1n,giant],[giant,giant+1n],[g,17n*g]]){
  for(const b of [-23n*a-1n,-23n*a,-23n*a+1n,m-1n,m,m+1n,giant+f]){
    literal(matrices[4],m,a,b,[0n,1n,22n,23n,24n,25n,64n,193n]);
  }
}

function byResidue(n,m,a,b){
  let sum=0n;
  const whole=n/m,extra=n%m;
  for(let r=0n;r<m&&r<n;r++){
    const rows=whole+BigInt(r<extra),u=a*r+b;
    const q=u/m-BigInt(u%m<0n);
    const first=q>0n?0n:1n+(-q)/a;
    if(first>=rows)continue;
    const count=rows-first;
    sum+=count*(2n*q+a*(first+rows-1n))/2n;
  }
  return Number(sum%16n);
}
for(const [m,a,b] of [
  [32768n,32768n,65536n],[32769n,32768n,65536n],[32768n,32769n,65536n],
  [32768n,32768n,65537n],[32767n,32768n,-65536n],[32768n,1n,65536n],
  [37n,giant+2n,giant*giant],[71n,13n,-giant*13n+5n]
]){
  const end=m>1000n?(1n<<65n)+555n:giant;
  for(const n of [32n*m-1n,32n*m,32n*m+1n,end-1n,end,end+1n,end+333n])
    scalar(n,m,a,b,byResidue(n,m,a,b));
}

function orbit(A,n,m,a,b){
  const v=vector(A),seen=new Map();
  let x=v.map(()=>0),i=0n,sum=0;
  while(i<n){
    const u=a*i+b;
    if(u>=0n){
      const key=[u%(16n*m),sum,...x].join("/");
      const prev=seen.get(key);
      if(prev!==undefined){
        const span=i-prev,copies=(n-i)/span;
        if(copies){
          i+=copies*span;
          continue;
        }
      }else seen.set(key,i);
      assert(seen.size<=100000);
    }
    const k=term(u,m);
    x=update(A,v,x,k);
    sum=(sum+k)%16;
    i++;
  }
  assert(seen.size>0);
  scalar(n,m,a,b,sum);
  check(A,v,n,m,a,b,x);
}
for(const A of matrices.concat([companion(16)])){
  for(const [m,a,b] of [[13n,5n,-41n],[3n,4n,9n],[7n,giant-1n,giant+1n],[1n,1n,0n]])
    for(const n of [0xffffffffn,0x100000000n,giant-1n,giant,giant+1n])orbit(A,n,m,a,b);
  const v=vector(A),m=11n,a=17n;
  let x=v.map(()=>0);
  for(let t=-2n;t<=32n;t++){
    check(A,v,giant+t,m,a,-giant*a,x);
    x=update(A,v,x,term(a*t,m));
  }
}

function product(A,B){
  const n=A.length,C=[];
  for(const row of A){
    const out=[];
    for(let j=0;j<n;j++){
      let s=0;
      for(let k=0;k<n;k++)s+=row[k]*B[k][j];
      out.push(s%16);
    }
    C.push(out);
  }
  return C;
}
function directPower(A,n){
  let B=list(A.length,i=>list(A.length,j=>Number(i===j)));
  for(const bit of n.toString(2)){
    B=product(B,B);
    if(bit==="1")B=product(B,A);
  }
  return B;
}
for(const A of matrices.concat([companion(16),dense(16),dense(18)])){
  const warm=4n*BigInt(A.length);
  for(const n of [0n,1n,warm-1n,warm,warm+1n,0xffffffffn,0x100000000n,
    (1n<<4096n)-1n,giant]){
    assert.deepEqual(power(A,n),directPower(A,n));
    stats.unreducedPowers++;
  }
}

const decode=k=>[[k%16,(k>>4)%16],[(k>>8)%16,k>>12]];
const encode=([[a,b],[c,d]])=>a+16*b+256*c+4096*d;
const marks=new Uint32Array(65536),first=new Uint32Array(65536);
for(let id=0;id<65536;id++){
  const A=decode(id),path=[];
  let k=encode([[1,0],[0,1]]);
  while(marks[k]!==id+1){
    marks[k]=id+1;
    first[k]=path.length;
    path.push(k);
    k=encode(product(A,decode(k)));
  }
  const lead=first[k],period=path.length-lead;
  stats.maxLead=Math.max(stats.maxLead,lead);
  stats.maxPeriod=Math.max(stats.maxPeriod,period);
  assert(lead<=8);
  const P=decode(path[Math.ceil(lead/period)*period]);
  const [[a,b],[c,d]]=P;
  const rank=(a*d-b*c)%2?2:[a,b,c,d].some(x=>x%2)?1:0;
  assert.deepEqual(stable(A),{P,rank});
  stats.projections++;
  stats.ranks[rank]++;
  const n=giant+BigInt(id),target=lead+Number((n-BigInt(lead))%BigInt(period));
  assert.deepEqual(power(A,n),decode(path[target]));
  stats.orbitPowers++;
}
assert.equal(stats.projections,65536);
assert(stats.ranks.every(n=>n>0));
assert.equal(stats.maxLead,8);
console.log(JSON.stringify(stats));
