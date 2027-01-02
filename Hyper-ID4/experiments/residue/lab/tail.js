"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const Residue=require("../web/residue.js");
const Spectrum=require("../../spectrum/web/spectrum.js");
const {literal}=require("../../axis/lab/campaign.js");
const list=(n,f=i=>i)=>Array.from({length:n},(_,i)=>f(i));
const json=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
const hash=x=>createHash("sha256").update(json(x)).digest("hex");
const seed=process.argv[2];
assert(process.argv.length===3&&/^[0-9a-f]{32}$/.test(seed),"supply 32 lowercase hexadecimal digits");
const ceiling=(1n<<4096n)-1n;

function generate(index){
  let counter=0;
  const draw=n=>parseInt(hash(["residue-tail-v1",seed,index,counter++]).slice(0,8),16)%n;
  const odd=()=>2*draw(8)+1;
  function shuffle(a){
    for(let i=a.length-1;i>0;i--){
      const j=draw(i+1);
      [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  }
  const k=4+index%3,width=k+1,slot=shuffle(list(width));
  const a=list(k,odd),b=list(k,()=>draw(16)),d=odd(),c=draw(16),e=4+8*draw(2);
  const every=shuffle([43,47,53,59,61,67,71,73,79,83]).slice(0,k);
  const xor=shuffle([1,3,5,9,11,13]).slice(0,k);
  const matrix=list(width,()=>Array(width+1).fill(0));
  for(let i=0;i<k;i++){
    matrix[slot[i]][slot[i?i-1:k]]=a[i];
    matrix[slot[i]][width]=b[i];
  }
  matrix[slot[k]][slot[k]]=d;
  matrix[slot[k]][slot[k-1]]=e;
  matrix[slot[k]][width]=c;
  const t=(1n<<BigInt(100+draw(630)))+BigInt(draw(10000));
  const pulses=t-BigInt(draw(997)),rounds=pulses+BigInt(draw(431));
  const start={t,calls:t*5n,clocks:t*7n,counts:list(k,()=>t+BigInt(draw(891))),
    parts:[{q:0,age:0,x:list(width,()=>draw(16)),rounds,pulses}]};
  const first=8+draw(24),arrival=first+k-1;
  const wires=shuffle(every.map((stride,i)=>{
    const phase=(stride-Number((pulses+BigInt(first+i))%BigInt(stride)))%stride;
    return {from:0,to:0,event:"pulse",every:stride,phase,action:{op:"xor",digit:slot[i],value:xor[i]}};
  }));
  const spec={nodes:[{kind:"machine",width,rows:[{delay:1,emit:true,next:0,matrix}]}],wires};
  const bits=1024+draw(3072);
  const wide=(1n<<BigInt(bits-1))+BigInt("0x"+hash([seed,index,"tail"]));
  const period=every.reduce((s,q)=>s*BigInt(q),1n);
  const far=wide-wide%(16n*period)+BigInt(arrival);
  return {spec,start,k,slot,a,b,d,c,e,every,xor,first,arrival,wide,far,period,bits};
}

function histogram(every,n){
  const cells=[];
  let total=0n;
  for(let mask=(1<<every.length)-1;mask>=0;mask--){
    const h=every.reduce((p,v,i)=>mask&(1<<i)?p*BigInt(v):p,1n);
    const counts=list(4,r=>{
      const first=h*(h*BigInt(r)%4n);
      return first>=n?0n:1n+(n-1n-first)/(4n*h);
    });
    for(const c of cells)if((c.mask&mask)===mask){
      for(let r=0;r<4;r++)counts[r]-=c.counts[r];
    }
    for(const count of counts){
      assert(count>=0n);
      total+=count;
    }
    cells.push({mask,counts});
  }
  assert.equal(total,n);
  return cells;
}

function oracle(graph,start){
  const {spec,k,slot,a,b,d,c,e,every,xor,first,arrival}=graph;
  const A=BigInt(arrival),all=(1<<k)-1;
  const initial=slot.map(j=>start.parts[0].x[j]);
  function head(t,enabled){
    let x=initial;
    for(let u=1;u<=t;u++){
      const y=list(k,i=>{
        const hit=(enabled&(1<<i))&&u===first+i;
        return ((a[i]*x[i?i-1:k]+b[i])&15)^(hit?xor[i]:0);
      });
      y.push((d*x[k]+c+e*x[k-1])&15);
      x=y;
    }
    return x;
  }
  const pA=head(arrival,0)[k],powers=list(4,i=>d**i%16);
  const low=[initial[k]&3];
  for(let i=0;i<4;i++)low.push((d*low[i]+c)&3);
  assert.equal(low[4],low[0]);
  function chain(x,mask,end){
    for(let i=0;i<=end;i++)x=((a[i]*x+b[i])&15)^((mask&(1<<i))?xor[i]:0);
    return x;
  }
  const bottom=list(all+1,mask=>list(4,r=>chain(low[(first-1+r)&3],mask,k-1)&3));
  const maskAt=u=>every.reduce((m,v,i)=>u%BigInt(v)?m:m|(1<<i),0);
  const physical=x=>start.parts[0].x.map((_,j)=>x[slot.indexOf(j)]);
  function at(t){
    if(t<A)return enabled=>physical(head(Number(t),enabled));
    const n=t-A,cells=histogram(every,n),phase=Number(n%4n);
    return function digits(enabled){
      let p=pA*powers[phase];
      for(const {mask,counts} of cells)for(let r=0;r<4;r++){
        const increment=c+e*bottom[mask&enabled][r];
        p+=Number(counts[r]%16n)*powers[(phase-1-r)&3]*increment;
      }
      const x=Array(k+1);
      x[k]=p&15;
      for(let i=0;i<k;i++){
        const u=n-1n-BigInt(i);
        const last=bottom[maskAt(u)&enabled][Number(u&3n)];
        p=((p-c-e*last)*powers[3])&15;
        x[i]=chain(p,maskAt(t-BigInt(first+i))&enabled,i);
      }
      return physical(x);
    };
  }
  function exact(t){
    const state=structuredClone(start),part=state.parts[0];
    state.t+=t;
    part.rounds+=t;
    part.pulses+=t;
    part.x=at(t)(all);
    for(const [j,w] of spec.wires.entries()){
      const offset=t-BigInt(first+slot.indexOf(w.action.digit));
      if(offset>=0n)state.counts[j]+=1n+offset/BigInt(w.every);
    }
    return {state,hit:null};
  }
  return {at,exact};
}

function witness(graph,ref){
  const {k,slot,spec,start,arrival,far}=graph;
  const A=BigInt(arrival),last=slot[k-1],persistent=slot[k];
  const farFirst=ref.at(far),farNext=ref.at(far+1n);
  const responses=list(16,mask=>{
    const enabled=mask|(((1<<k)-1)^15);
    const keep=(_,i)=>enabled&(1<<slot.indexOf(spec.wires[i].action.digit));
    const sub={...spec,wires:spec.wires.filter(keep)};
    const input={...start,counts:start.counts.filter(keep)};
    const y=literal(sub,input,A).state.parts[0].x;
    const z=literal(sub,input,A+1n).state.parts[0].x;
    assert.deepEqual(farFirst(enabled),y);
    assert.deepEqual(farNext(enabled),z);
    return [y[last],z[persistent]];
  });
  const fourth=responses.reduce((s,[x],m)=>{
    const odd=(m^(m>>1)^(m>>2)^(m>>3))&1;
    return s+(odd?-x:x);
  },0)&15;
  const pair=(responses[3][1]-responses[2][1]-responses[1][1]+responses[0][1])&15;
  const single=(responses[1][1]-responses[0][1])&15;
  assert.equal(fourth,8);
  assert.equal(pair,8);
  assert.equal(single&7,4);
  return {fourth,pair,single,subsets:hash(responses)};
}

function exercise(graph,row){
  const {spec,start,k,slot,first,arrival,period,bits,wide,far}=graph;
  Object.assign(row,{input:hash(graph),k,first,arrival,period,bits});
  row.stage="witness";
  const ref=oracle(graph,start);
  Object.assign(row,witness(graph,ref));
  row.stage="spectrum";
  const prior=Spectrum.compile(structuredClone(spec)).feedback(structuredClone(start)).cost();
  Object.assign(row,{prior:prior.accepted,priorReason:prior.reason});
  row.stage="residue";
  const source=structuredClone(spec),entry=structuredClone(start);
  const p=Residue.compile(source),law=p.feedback(entry),info=law.info();
  Object.assign(row,{accepted:info.accepted,reason:info.reason,work:info.work,tape:info.tape});
  assert(info.accepted,info.reason);
  assert.equal(info.local[0].type,"Tail");
  assert.equal(info.local[0].period,period);
  assert(law.matches(entry));
  const proof=law.proof(),receiver=proof.receivers[0];
  assert.equal(receiver.type,"Tail");
  assert.equal(receiver.retain,k);
  assert.deepEqual(receiver.sizes,list(k+1,i=>2*(k-i)));
  assert.equal(receiver.terms.length,1+k+k*(k-1)/2);
  Object.assign(row,{tail:true,retain:receiver.retain,terms:receiver.terms.length,proof:hash(proof)});
  row.stage="verification";
  const imported=p.verifyFeedback(entry,structuredClone(proof));
  assert.deepEqual(imported.proof(),proof);
  assert(imported.matches(entry));
  for(const change of [r=>r.retain--,r=>r.terms[0].matrix[0][0]^=1]){
    const bad=structuredClone(proof);
    change(bad.receivers[0]);
    assert.notDeepEqual(bad,proof);
    assert.throws(()=>p.verifyFeedback(entry,bad),/receiver proof mismatch/);
    row.mutants++;
  }
  const answers=createHash("sha256");
  function test(t,giant,input=entry,reference=ref){
    row.stage=["oracle",row.bounded,row.giant];
    const expected=reference.exact(t);
    if(t<=5000n)assert.deepEqual(literal(spec,input,t),expected);
    if(giant)assert.deepEqual(literal(spec,reference.exact(t-37n).state,37n),expected);
    const routes={explicit:law.advance,imported:imported.advance,automatic:p.advance};
    if(!giant)routes.native=p.native;
    for(const [name,advance] of Object.entries(routes)){
      row.stage=[name,row.bounded,row.giant];
      const copy=structuredClone(input);
      const {state,hit,work}=advance(copy,t);
      assert.deepEqual({state,hit},expected);
      assert.deepEqual(copy,input);
      if(giant||name==="explicit"||name==="imported")assert.equal(work.route,"feedback");
      if(name==="native")assert.equal(work.skipped,0n);
      answers.update(json([name,t,state,hit,work.route]));
      row.comparisons++;
    }
    if(giant)row.giant++;
    else row.bounded++;
    return expected.state;
  }
  for(const t of [0,first-1,first,arrival-1,arrival,arrival+1,4093,99991])test(BigInt(t),false);
  for(const t of [far-1n,far,far+1n,ceiling-entry.t])test(t,true);
  const original=test(wide,true),changed=structuredClone(entry);
  changed.parts[0].x[slot[k]]^=1;
  assert(law.matches(changed)&&imported.matches(changed));
  const edited=test(wide,true,changed,oracle(graph,changed));
  assert.equal((original.parts[0].x[slot[k]]^edited.parts[0].x[slot[k]])&1,1);
  row.stage="guards";
  const shifted=structuredClone(entry);
  shifted.parts[0].pulses++;
  shifted.parts[0].rounds++;
  assert(!law.matches(shifted));
  assert.throws(()=>law.advance(entry,ceiling-entry.t+1n),/time overflow/);
  assert.deepEqual(source,spec);
  assert.deepEqual(entry,start);
  assert.equal(hash(graph),row.input);
  assert.equal(hash(law.proof()),row.proof);
  row.answers=answers.digest("hex");
  delete row.stage;
  row.ok=true;
}

const cases=list(12,index=>{
  const row={index,ok:false,stage:"generate",bounded:0,giant:0,comparisons:0,mutants:0};
  try{exercise(generate(index),row)}
  catch(error){row.error=String(error).slice(0,360)}
  return row;
});
const failures=cases.filter(r=>!r.ok).length;
const sum=k=>cases.reduce((n,r)=>n+Number(r[k]??0),0);
console.log(json({seed,graphs:cases.length,failures,accepted:sum("accepted"),tail:sum("tail"),prior:sum("prior"),
  priorTape:cases.filter(r=>r.priorReason==="tape limit").length,fourth:cases.filter(r=>r.fourth===8).length,
  pair:cases.filter(r=>r.pair===8).length,bounded:sum("bounded"),giant:sum("giant"),mutants:sum("mutants"),
  comparisons:sum("comparisons"),digest:hash([seed,cases]),cases}));
if(failures)process.exitCode=1;
