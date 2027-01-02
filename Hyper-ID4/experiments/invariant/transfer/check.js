'use strict'
const {createHash}=require('node:crypto')
const assert=require('node:assert/strict')
const {compile}=require('../web/invariant.js')
const key=process.argv[2]
assert.match(key,/^[0-9a-f]{32}$/i)
const hash=s=>createHash('sha256').update(s).digest('hex')
const encode=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?v+'n':v)
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const zeros=n=>list(n,()=>0)
const unit=(n,j)=>list(n,i=>+(i===j))
const add=(x,y)=>x.map((v,i)=>(v+y[i])&15)
const scale=(c,x)=>x.map(v=>c*v&15)
const dot=(a,x)=>a.reduce((sum,c,j)=>sum+c*x[j],0)&15
const apply=(A,x)=>A.map(row=>dot(row,x))
const cols=A=>A[0].map((_,j)=>A.map(row=>row[j]))
const mul=(A,B)=>cols(cols(B).map(v=>apply(A,v)))
const identity=n=>list(n,i=>unit(n,i))
const gcd=(a,b)=>b?gcd(b,a%b):a
function power(A,b,x,n){
  while(n){
    if(n&1n)x=add(apply(A,x),b)
    n>>=1n
    if(n){
      b=add(apply(A,b),b)
      A=mul(A,A)
    }
  }
  return x
}
function generate(kind,index){
  let counter=0
  const pick=n=>parseInt(hash(['gauge1',key.toLowerCase(),kind,index,counter++].join('/')).slice(0,8),16)%n
  const digit=()=>pick(16)
  const odd=()=>1+2*pick(8)
  const r=4+pick(3),w=r+3,laps=3+pick(3)
  const vec=()=>list(r,digit)
  function basis(){
    const U=identity(r),V=identity(r)
    for(let k=0;k<5*r;k++){
      const i=pick(r),j=(i+1+pick(r-1))%r,c=1+pick(15)
      U[i]=add(U[i],scale(c,U[j]))
      for(const row of V)row[j]=(row[j]-c*row[i])&15
    }
    assert.deepEqual(mul(U,V),identity(r))
    return {U,V}
  }
  const rows=list(laps,i=>({
    ...basis(),A:basis().U,b:vec(),delay:i?2+pick(7):1,
    H:list(r,()=>[[8,4,1][kind]*odd()&15,0,digit()]),
    F:list(3,vec),B:list(3,()=>list(3,digit)),d:list(3,digit)
  }))
  const read=(q,x)=>add(apply(rows[q].U,x.slice(0,r)),apply(rows[q].H,x.slice(r)))
  const pack=(q,y,m)=>apply(rows[q].V,add(y,scale(-1,apply(rows[q].H,m)))).concat(m)
  const receiver={kind:'machine',width:w,rows:rows.map(({A,b,delay,F,B,d},q)=>{
    const next=(q+1)%laps
    function step(x){
      const y=read(q,x),m=x.slice(r)
      return pack(next,add(apply(A,y),b),add(add(apply(F,y),scale(2,apply(B,m))),d))
    }
    const bias=step(zeros(w))
    const matrix=cols(identity(w).map(e=>add(step(e),scale(-1,bias))).concat([bias]))
    return {delay,next,emit:q%2===0,matrix}
  })}
  const nodes=[receiver],wires=[],drives=[]
  const pulses=()=>2n**70n+BigInt(pick(10000))
  const part=(age,x)=>({q:0,age,x,rounds:2n**75n,pulses:pulses()})
  const parts=[part(0,list(w,digit))]
  function stream(delay,every,digit,op,value){
    const from=nodes.length
    nodes.push({kind:'machine',width:0,rows:[{delay,next:0,emit:true,matrix:[]}]})
    const src=part(delay-1,[])
    parts.push(src)
    const phase=every-1-Number(src.pulses%BigInt(every))
    function write(op,value){
      wires.push({from,to:0,event:'pulse',every,phase,action:{op,digit,value}})
    }
    if(op==='pair'){
      write('xor',value)
      write('add',8)
      write('xor',value)
      value=8
    }else write(op,value)
    if(digit!==r+1)drives.push({period:delay*every,digit,value})
  }
  stream(2,1,r+1,'set',digit())
  stream(3,1,r+1,'add',odd())
  stream(5,1,r+1,'xor',odd())
  stream(7,1,r,kind===2?'pair':'xor',kind===1?(2*odd()&15):odd())
  stream(11,1,r,'add',odd())
  const delays=[13,17,19,23,29],strides=[17,19,23,29,31,37,41,43]
  for(let j=0;j<5;j++)stream(delays[j],strides[(index+j)%8],j===4?r+2:pick(r),'add',odd())
  const state={t:2n**90n+BigInt(pick(100)),parts,counts:wires.map(pulses),calls:0n,clocks:0n}
  return {nodes,wires,state,read,pack,rows,drives,r,wide:(1n<<1024n)+BigInt(pick(65536))}
}
function oracle({nodes,wires,state,rows,drives,read,pack,r},t){
  const out=structuredClone(state),dst=out.parts[0]
  const L=rows.reduce((s,row)=>s+row.delay,0)
  const n=t/BigInt(L),cut=n>4n?n-4n:0n,at=cut*BigInt(L)
  out.t+=t
  for(let i=1;i<nodes.length;i++){
    const part=out.parts[i],d=BigInt(nodes[i].rows[0].delay)
    const span=t+BigInt(part.age),count=span/d
    part.rounds+=count
    part.pulses+=count
    part.age=Number(span%d)
  }
  const periods=wires.map(w=>nodes[w.from].rows[0].delay*w.every)
  out.counts=out.counts.map((v,j)=>v+(t?1n+(t-1n)/BigInt(periods[j]):0n))
  if(cut){
    let A=identity(r),b=zeros(r)
    for(const row of rows){
      A=mul(row.A,A)
      b=add(apply(row.A,b),row.b)
    }
    let y=power(A,b,read(0,dst.x),cut)
    for(const {period,digit,value} of drives){
      const k=period/gcd(period,L)
      const pulses=rows.map((_,q)=>read(q,scale(value,unit(r+3,digit))))
      const prefix=Number(cut%BigInt(k))
      let z=zeros(r),rem=z,M=identity(r),next=1,now=0
      for(let lap=0;lap<k;lap++){
        for(const [q,row] of rows.entries()){
          now+=row.delay
          while(next<now){
            z=add(z,pulses[q])
            next+=period
          }
          z=apply(row.A,z)
          if(next===now){
            z=add(z,pulses[(q+1)%rows.length])
            next+=period
          }
        }
        M=mul(A,M)
        if(lap+1===prefix)rem=z
      }
      const whole=power(M,z,zeros(r),cut/BigInt(k))
      y=add(y,add(power(A,zeros(r),whole,BigInt(prefix)),rem))
    }
    dst.x=pack(0,y,zeros(3))
    dst.rounds+=cut*BigInt(rows.length)
    dst.pulses+=cut*BigInt(nodes[0].rows.filter(row=>row.emit).length)
  }
  for(let tick=at+1n;tick<=t;tick++){
    const row=nodes[0].rows[dst.q]
    if(++dst.age===row.delay){
      dst.x=apply(row.matrix,dst.x.concat(1))
      dst.age=0
      dst.q=row.next
      dst.rounds++
      if(row.emit)dst.pulses++
    }
    wires.forEach(({action:{op,digit,value}},j)=>{
      if((tick-1n)%BigInt(periods[j]))return
      const x=dst.x[digit]
      dst.x[digit]=op==='set'?value:op==='xor'?x^value:(x+value)&15
    })
  }
  return out
}
const groups=['oddXor','evenXor','pairedXor']
const labels=['zero','tie','prefix','quintillion','wide','watch']
const report={
  key:key.toLowerCase(),cases:24,accepted:0,refused:0,mismatches:0,
  nativeChecks:0,orderChecks:0,proofChecks:0,mutationChecks:0,
  queries:144,matched:0,unanswered:0,distant:48,distantMatched:0,
  byQuery:Object.fromEntries(labels.map(s=>[s,0])),
  byGroup:{},methods:{},reasons:{},records:[]
}
const tally=(obj,name)=>obj[name]=(obj[name]||0)+1
const observe=({state,hit})=>({state,hit})
function trial(kind,index,record){
  const c=generate(kind,index),{nodes,wires,state,wide}=c
  const spec={nodes,wires},p=compile(structuredClone(spec))
  const snapshot=structuredClone(state),watch={node:0,event:'pulse'}
  const times=[0n,1n,2617n,10n**18n,wide]
  const expected=times.map(t=>({state:oracle(c,t),hit:null}))
  expected.push({state:expected[1].state,hit:{...watch,t:state.t+1n,lanes:[]}})
  times.push(10n**18n)
  record.input=hash(encode([spec,state,wide]))
  record.answers=hash(encode(expected))
  for(const j of [0,1,2,5]){
    assert.deepEqual(observe(p.native(state,j===5?2617n:times[j],j===5?watch:undefined)),expected[j])
    report.nativeChecks++
  }
  const swapped=[wires[1],wires[0],...wires.slice(2)]
  assert.notDeepEqual(oracle({...c,wires:swapped},1n).parts[0].x,expected[1].state.parts[0].x)
  report.orderChecks++
  const law=p.feedback(state),info=law.info()
  const group=report.byGroup[groups[kind]]
  if(!law.cost().accepted){
    assert.equal(law.proof(),null)
    record.refusal=info.reason
    tally(report.reasons,info.reason)
    group.refused++
    report.refused++
    report.unanswered+=times.length
    return
  }
  const proof=structuredClone(law.proof()),verified=p.verifyFeedback(state,proof)
  assert.ok(law.matches(state)&&verified.matches(state)&&verified.cost().accepted)
  report.proofChecks++
  proof.program.wires[0].action.value^=1
  assert.throws(()=>p.verifyFeedback(state,proof))
  report.mutationChecks++
  record.method=info.local[0].type
  record.order=info.local[0].order
  tally(report.methods,record.method)
  for(const [j,t] of times.entries()){
    const result=verified.advance(state,t,j===5?watch:undefined)
    assert.equal(result.work.route,'feedback')
    assert.deepEqual(observe(result),expected[j])
    report.matched++
    report.byQuery[labels[j]]++
    if(j===3||j===4)report.distantMatched++
  }
  assert.deepEqual(state,snapshot)
  group.accepted++
  report.accepted++
}
for(const [kind,name] of groups.entries()){
  report.byGroup[name]={cases:8,accepted:0,refused:0,mismatches:0}
  for(let i=0;i<8;i++){
    const record={id:name+'/'+i}
    report.records.push(record)
    try{
      trial(kind,i,record)
    }catch(error){
      record.error=error.message
      report.byGroup[name].mismatches++
      report.mismatches++
      process.exitCode=1
    }
  }
}
console.log(encode(report))
