"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {compile}=require("../web/invariant.js");
const frozen=require("../../residue/web/residue.js");

const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const hash=x=>createHash("sha256").update(JSON.stringify(x,(_,v)=>typeof v==="bigint"?v+"n":v)).digest("hex");
function generate(seed,index){
  let serial=0;
  const draw=n=>createHash("sha256").update(["long",seed,index,serial++].join("/")).digest().readUInt32LE()%n;
  const sizes=[[3,7],[5,7],[3,11],[5,9]][index%4],w=sizes[0]+sizes[1];
  const order=4*sizes[0]*sizes[1],scale=[3,5,11,13][draw(4)];
  const slots=list(w,i=>i),perm=Array(w);
  for(const size of sizes){
    const cycle=list(size,()=>slots.splice(draw(slots.length),1)[0]);
    cycle.forEach((x,j)=>perm[x]=cycle[(j+1)%size]);
  }
  const D=850000000+draw(100000000);
  const matrix=list(w,()=>Array(w).fill(0).concat(draw(16)));
  perm.forEach((j,i)=>matrix[j][i]=scale);
  const make=(delay,matrix)=>({kind:"machine",width:matrix.length,rows:[{delay,emit:true,next:0,matrix}]});
  const meet=index%2?2+draw(100000):D;
  const nodes=[make(D,matrix)],wires=[];
  const base=1n<<BigInt(152+draw(70));
  const part=(age,x=[])=>{
    const pulses=base+BigInt(draw(1000000));
    return {q:0,age,x,pulses,rounds:pulses+base};
  };
  const parts=[part(D-meet,list(w,()=>draw(16)))];
  for(let j=0;j<4;j++){
    const every=2+draw(19),dir=(j%2?1:-1);
    const delay=dir<0?Math.floor((D-1)/every)-draw(2):Math.floor(D/every)+1+draw(2);
    const gap=delay*every,first=j<2?meet:1+draw(gap);
    const age=(delay-first%delay)%delay,p=part(age);
    const rank=BigInt((first+age)/delay),d=BigInt(every);
    const phase=Number((d-(p.pulses+rank)%d)%d);
    nodes.push(make(delay,[]));
    parts.push(p);
    const digit=j===1?wires[0].action.digit:draw(w);
    wires.push({from:j+1,to:0,every,phase,event:"pulse",action:{op:"add",digit,value:1+2*draw(8)}});
  }
  const start={t:base<<5n,calls:base,clocks:3n*base,parts,counts:wires.map(()=>base+BigInt(draw(2000)))};
  return {spec:{nodes,wires},start,order,meet:BigInt(meet),sizes};
}

function weights(n,gap,D,u,order){
  const P=BigInt(order),delta=gap-D;
  function window(t){
    const bins=Array(order).fill(0);
    let k=0n;
    while(k<t){
      const a=u+delta*k,r=(a%D+D)%D,h=(a-r)/D;
      const run=delta>0n?(D-r+delta-1n)/delta:r/(-delta)+1n;
      const count=run<t-k?run:t-k;
      const start=Number(((k+h)%P+P)%P);
      const full=Number(count/P%16n),tail=Number(count%P);
      for(let j=0;j<order;j++)bins[(start+j)%order]+=full+Number(j<tail);
      k+=count;
    }
    return bins;
  }
  const bins=Array(order).fill(0);
  function rotate(a,i,c){
    const shift=Number(i*gap%P);
    for(let j=0;j<order;j++)bins[(j+shift)%order]+=c*a[j];
  }
  const blocks=n/D;
  if(blocks){
    const full=window(D);
    for(let j=0n;j<P;j++)rotate(full,j,Number((blocks/P+BigInt(j<blocks%P))%16n));
  }
  rotate(window(n%D),blocks,1);
  return bins;
}

function oracle(g,t){
  const {spec:{nodes,wires},start,order}=g,state=structuredClone(start);
  state.t+=t;
  for(const [i,p] of state.parts.entries()){
    const elapsed=t+BigInt(p.age),delay=BigInt(nodes[i].rows[0].delay);
    p.age=Number(elapsed%delay);
    p.rounds+=elapsed/delay;
    p.pulses+=elapsed/delay;
  }
  const {matrix,delay}=nodes[0].rows[0],D=BigInt(delay),w=matrix.length;
  const {age,x}=start.parts[0],N=state.parts[0].rounds-start.parts[0].rounds;
  const P=BigInt(order),offset=Number(N%P),y=Array(w).fill(0);
  const successors=list(w,i=>matrix.findIndex(r=>r[i]!==0));
  const target=list(w,i=>{
    let j=i,value=1;
    const table=list(order,()=>{
      const pair=[j,value];
      value=value*matrix[successors[j]][j]%16;
      j=successors[j];
      return pair;
    });
    assert.equal(j,i);
    assert.equal(value,1);
    return table;
  });
  function add(i,k,n){
    const [j,v]=target[i][k];
    y[j]=(y[j]+v*n)%16;
  }
  for(let i=0;i<w;i++){
    add(i,offset,x[i]);
    for(let k=0;k<order;k++)add(i,k,matrix[i][w]*(Number(N/P%16n)+Number(k<offset)));
  }
  for(const [i,{from,every,phase,action}] of wires.entries()){
    const src=start.parts[from],a=BigInt(nodes[from].rows[0].delay);
    const d=BigInt(every),first=(d-(src.pulses+BigInt(phase))%d)*a-BigInt(src.age),gap=d*a;
    const count=t<first?0n:1n+(t-first)/gap;
    state.counts[i]+=count;
    const bins=weights(count,gap,D,BigInt(age)+first,order);
    for(let k=0;k<order;k++)add(action.digit,(offset+order-k)%order,bins[k]*action.value);
  }
  state.parts[0].x=y;
  return {state,hit:null};
}

const view=({state,hit})=>({state,hit});
function trial(seed,index,record){
  const g=generate(seed,index),{spec,start,meet,order}=g;
  const p=compile(spec),law=p.feedback(start);
  const D=BigInt(spec.nodes[0].rows[0].delay);
  Object.assign(record,{order,D:Number(D),meet:Number(meet),input:hash(g),width:spec.nodes[0].width,
    offsets:spec.wires.map(w=>w.every*spec.nodes[w.from].rows[0].delay-Number(D))});
  const previous=frozen.compile(spec).feedback(start).cost();
  record.frozen={accepted:previous.accepted,reason:previous.reason};
  const small=structuredClone(g);
  small.spec.nodes[0].rows[0].delay=997;
  for(const wire of small.spec.wires){
    const row=small.spec.nodes[wire.from].rows[0];
    row.delay=Math.floor(997/wire.every)+(wire.from%2?0:1);
  }
  for(const [i,part] of small.start.parts.entries())part.age%=small.spec.nodes[i].rows[0].delay;
  const reduced=compile(small.spec);
  const span=3971203n;
  assert.deepEqual(view(reduced.native(small.start,span)),oracle(small,span));
  record.scaled++;
  const info=law.info();
  assert(info.accepted,info.reason);
  const local=info.local[0];
  assert.equal(local.type,"Observer");
  assert.equal(local.order,0);
  assert.equal(local.rank,record.width);
  assert.equal(local.streams,4);
  const gcd=(a,b)=>b?gcd(b,a%b):a;
  let spanAll=D;
  for(const w of spec.wires){
    const gap=BigInt(w.every*spec.nodes[w.from].rows[0].delay);
    spanAll=spanAll/gcd(spanAll,gap)*gap;
  }
  assert.equal(local.period,spanAll);
  assert(local.period>10n**18n);
  record.period=String(local.period);
  const checked=p.verifyFeedback(start,law.proof());
  const answer=[];
  function check(t,watch=false){
    const expected=oracle(g,t);
    if(watch)expected.hit={node:0,event:"pulse",lanes:[],t:start.t+t};
    const args=[start,t,watch?{node:0,event:"pulse"}:undefined];
    if(t<=1000000000n){
      assert.deepEqual(view(p.native(...args)),expected);
      record.native++;
    }
    const out=checked.advance(...args);
    assert.equal(out.work.route,"feedback");
    assert.deepEqual(view(out),expected);
    record.passed++;
    if(t>1000000000n)record.large++;
    answer.push(expected);
  }
  const huge=(1n<<4094n)+BigInt(index*73+1);
  for(const t of [0n,meet-1n,meet,meet+1n,1000000000n])check(t);
  check(meet,true);
  const joint=meet+spanAll*((1n<<297n)+11n);
  for(const t of [10n**18n,joint-1n,joint,joint+1n,huge])check(t);
  for(const j of [0,1])assert.equal(answer[8].state.counts[j]-answer[7].state.counts[j],1n);
  for(const edit of [r=>r.order=order,r=>r.A[0][0]^=1,r=>r.streams++]){
    const claim=law.proof();
    edit(claim.receivers[0]);
    assert.throws(()=>p.verifyFeedback(start,claim),/receiver proof mismatch/);
    record.mutations++;
  }
  const shifted=structuredClone(start);
  shifted.parts[1].pulses++;
  assert.equal(checked.matches(shifted),false);
  record.mutations++;
  assert.equal(hash(g),record.input);
  record.output=hash(answer);
  record.credit=1;
}

function run(seed){
  const trials=list(8,index=>{
    const row={index,scaled:0,native:0,passed:0,large:0,mutations:0,credit:0};
    try{trial(seed,index,row)}
    catch(e){row.failure=e.message}
    return row;
  });
  const sum=k=>trials.reduce((s,t)=>s+t[k],0);
  const results={seed,graphs:8,credit:sum("credit"),native:sum("native"),passed:sum("passed"),
    large:sum("large"),scaled:sum("scaled"),mutations:sum("mutations"),frozenAccepted:trials.filter(t=>t.frozen?.accepted).length,trials};
  console.log(JSON.stringify(results));
  if(results.credit!==8)process.exitCode=1;
}

if(require.main===module){
  assert(process.argv.length===3&&/^[0-9a-f]{32}$/i.test(process.argv[2]));
  run(process.argv[2].toLowerCase());
}
module.exports={generate,oracle};
