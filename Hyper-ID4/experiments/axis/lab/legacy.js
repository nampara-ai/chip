const A=require("../../axis/web/axis.js");
function between(c){
  const {wires,nodes}=c.spec;
  const [a,b]=nodes[0].rows[0].matrix[0];
  const span=wires[0].every*wires[1].every;
  assert(Number.isSafeInteger(span));
  const first=wires.map(w=>w.every-Number((c.start.parts[0].pulses+BigInt(w.phase))%BigInt(w.every)));
  const cache=new Map();
  function gap(d){
    if(!cache.has(d)){
      let u=1,v=0,m=a,k=b;
      for(let n=d;n;n=Math.floor(n/2)){
        if(n%2){u=u*m%16;v=(m*v+k)%16}
        k=(k*m+k)%16;m=m*m%16;
      }
      cache.set(d,[u,v]);
    }
    return cache.get(d);
  }
  const deadlines=[c.wide,c.wide+5n,(1n<<4088n)-7n];
  const rem=deadlines.map(t=>Number(t%BigInt(span)));
  const prefix=new Map(),y=seq(16),next=first.slice();
  let past=0,tie=0,events=0;
  const stops=rem.slice().sort((x,y)=>x-y).concat(span);
  while(stops.length){
    const t=Math.min(...next,stops[0]);
    const [u,v]=gap(t-past);
    for(let j=0;j<16;j++)y[j]=(u*y[j]+v)%16;
    if(next[0]===next[1]&&next[0]===t)tie=t;
    for(let i=0;i<2;i++)if(next[i]===t){
      events++;
      next[i]+=wires[i].every;
      for(let j=0;j<16;j++)y[j]^=wires[i].action.value;
    }
    past=t;
    while(stops[0]===t){prefix.set(t,y.slice());stops.shift()}
  }
  assert(tie&&events===wires[0].every+wires[1].every);
  function expected(t,x){
    const start=structuredClone(c.start),p=start.parts[0];
    let n=t/BigInt(span),m=prefix.get(span);
    while(n){
      if(n&1n)x=m[x];
      m=m.map(v=>m[v]);n>>=1n;
    }
    p.x[0]=prefix.get(Number(t%BigInt(span)))[x];
    start.t+=t;p.rounds+=t;p.pulses+=t;
    wires.forEach((w,j)=>start.counts[j]+=(t+BigInt(w.every-first[j]))/BigInt(w.every));
    return start;
  }
  return {span,events,expected,deadlines};
}
const seed=process.argv[2],rows=[];
for(let index=0;index<48;index++){
  const c=generate(seed,index),p=A.compile(c.spec),g=p.feedback(c.start),m=g.info();
  const row={index,kind:c.kind,accepted:m.accepted,reason:m.reason,checked:0,wide:0};
  rows.push(row);
  assert(m.accepted,JSON.stringify(row));
  for(const t of [0n,1n,BigInt(c.test),901n]){
    const q=g.advance(c.start,t);
    assert.deepEqual(q.state,literal(c,c.start,t).state);row.checked++;
  }
  if(c.kind!=="limit")continue;
  const v=between(c),a=m.local[0];
  Object.assign(row,{span:v.span,events:v.events,stored:a.ops,type:a.type});
  const imported=p.verifyFeedback(c.start,g.proof());
  for(const t of v.deadlines)for(let x=0;x<16;x++){
    const s=structuredClone(c.start);
    s.parts[0].x[0]=x;
    const law=g.matches(s)?x%2?g:imported:p.feedback(s);
    assert(law.matches(s));
    assert.deepEqual(law.advance(s,t).state,v.expected(t,x));row.wide++;
  }
}
console.log(JSON.stringify(rows));
