'use strict'
const {createHash}=require('node:crypto')
const {isDeepStrictEqual:eq}=require('node:util')
const {compile}=require('../lift/compile.js')
const key=process.argv[2]
if(process.argv.length!==3||!/^[0-9a-f]{32}$/.test(key)) throw Error('expected a 32-digit lowercase hex key')
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const encode=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?v+'n':v)
const digest=x=>createHash('sha256').update(encode(x)).digest('hex')
const copy=s=>({...s,counts:s.counts.slice(),parts:s.parts.map(p=>({...p,x:p.x.slice()}))})
function generate(i){
  let j=0
  const draw=n=>parseInt(digest(['outside',key,i,j++]).slice(0,8),16)%n
  const digit=()=>draw(16), mask=()=>[1,2,4,5,10,13][draw(6)]
  const d=2+i%5,w=d+2+draw(15-d),tail=w-1
  const D=6+draw(7),first=2+draw(3),g=1+draw(D-2),h=g%(D-2)+1
  const span=[1,2,4,5][Math.floor(i/6)]
  const row=(next,delay,emit=true,matrix=[])=>({next,delay,emit,matrix})
  const machine=(width,...rows)=>({kind:'machine',width,rows})
  function parity(r,c){
    if(r===d-1) return +(c===0||c===(d===5?2:1))
    return +(c===r+1&&c<tail)
  }
  const mat=f=>seq(w,r=>seq(w+1,c=>c===w?digit():2*draw(8)+f(r,c)))
  const nodes=[
    machine(w,row(1,first+2,true,mat(()=>draw(2))),row(3,D-1,false,mat(parity)),
      row(3,D-1,false,mat(parity)),row(1,1,true,mat((r,c)=>+(r===c)))),
    machine(0,row(1,first+1),row(2,h),row(1,D-h)),
    machine(0,row(3,first),row(2,g),row(3,D-g),row(3,D+2,false)),
    machine(0,row(0,D,false))
  ]
  const base=()=> (1n<<BigInt(60+draw(80)))+BigInt(draw(997))
  const parts=nodes.map((n,k)=>{
    const pulses=base()
    return {q:0,age:[2,1,0,draw(D)][k],x:seq(n.width,digit),pulses,rounds:pulses+base()}
  })
  const wires=[]
  function send(from,to,action,every=1,ordinal=1){
    const phase=(every-Number((parts[from].pulses+BigInt(ordinal))%BigInt(every)))%every
    wires.push({from,to,event:'pulse',every,phase,action})
  }
  const go=value=>({op:'goto',value})
  const put=(op,digit,value)=>({op,digit,value})
  const sides=draw(2)?[1,2]:[2,1]
  send(sides[0],0,put('set',tail,digit()),2)
  send(sides[1],0,put('xor',tail,mask()),2)
  send(2,0,go(1+i%2),2)
  send(1,0,go(2-i%2),2)
  send(0,2,go(1))
  const port=draw(d)
  send(1,0,put('xor',port,mask()))
  send(0,0,put('add',port,1+2*draw(8)))
  send(2,0,put('xor',draw(d),mask()),2,2)
  send(1,0,put('add',draw(w),digit()),2*span,1+draw(2*span))
  send(3,0,put('set',port,0))
  const start={t:base(),parts,counts:wires.map(base),calls:71n,clocks:531n}
  const fault=copy(start)
  fault.parts[0].x[draw(w)]^=1<<draw(4)
  return {spec:{nodes,wires},start,fault,D,first,d,w,span}
}
function step(spec,s){
  s.t++
  const emitted=s.parts.map((p,k)=>{
    const row=spec.nodes[k].rows[p.q]
    if(++p.age<row.delay) return false
    p.age=0
    p.q=row.next
    p.rounds++
    p.x=row.matrix.map(a=>a.reduce((v,b,j)=>v+b*(p.x[j]??1),0)%16)
    if(row.emit) p.pulses++
    return row.emit
  })
  spec.wires.forEach(({from,to,action,every,phase},k)=>{
    if(!emitted[from]||(s.parts[from].pulses+BigInt(phase))%BigInt(every)) return
    s.counts[k]++
    const p=s.parts[to],{op,digit,value}=action
    if(op==='goto'){p.age=0;p.q=value}
    else if(op==='set') p.x[digit]=value
    else if(op==='xor') p.x[digit]^=value
    else if(op==='add') p.x[digit]=(p.x[digit]+value)%16
    else throw Error('action')
  })
  return emitted
}
function oracle({spec,D,first},start){
  const seen=new Map(),saved=[],s=copy(start),pulse=[]
  let tick=0
  function walk(){
    tick++
    step(spec,s).forEach((v,k)=>{if(v&&pulse[k]===undefined) pulse[k]=BigInt(tick)})
  }
  while(tick<first) walk()
  for(;;){
    const k=encode([s.parts.map(p=>[p.q,p.age,p.x]),spec.wires.map(w=>Number(s.parts[w.from].pulses%BigInt(w.every)))])
    if(seen.has(k)){
      const a=seen.get(k),b=saved.length-a,enter=saved[a]
      function answer({dt,watch}){
        const at=watch&&pulse[watch.node]
        const hit=at&&at<=dt?{...watch,lanes:[],t:start.t+at}:null
        const stop=hit?at:dt,delta=stop-BigInt(first)
        const block=delta<0?0n:delta/BigInt(D)
        const reps=block<BigInt(a)?0n:(block-BigInt(a))/BigInt(b)
        const out=copy(delta<0?start:saved[Number(block-reps*BigInt(b))])
        out.t+=reps*(s.t-enter.t)
        out.counts=out.counts.map((v,j)=>v+reps*(s.counts[j]-enter.counts[j]))
        out.parts.forEach((p,j)=>{
          for(const field of ['rounds','pulses']) p[field]+=reps*(s.parts[j][field]-enter.parts[j][field])
        })
        while(out.t<start.t+stop) step(spec,out)
        return {state:out,hit}
      }
      return {a,b,answer}
    }
    if(saved.length>=32768) throw Error('reference bound')
    seen.set(k,saved.length)
    saved.push(copy(s))
    for(let j=0;j<D;j++) walk()
  }
}
function requests({D,first,start},{a,b}){
  const t=BigInt(first),end=(1n<<4096n)-1n-start.t
  const boundary=t+(BigInt(a)+(1n<<1277n)*BigInt(b))*BigInt(D)
  const near=v=>[v-1n,v,v+1n]
  const cases=[0n,...near(t),...near(t+BigInt(D)),...near(t+BigInt(a*D)),
    10n**18n,...near(boundary),end].map(dt=>({dt}))
  for(const node of [0,1,2,3]){
    for(const dt of [t-1n,t,end]) cases.push({dt,watch:{node,event:'pulse'}})
  }
  return cases
}
const totals={graphs:24,accepted:0,refused:0,errors:0,expected:0,compared:0,wrong:0,hits:0,
  faults:0,orderChecks:0,proofChecks:0,invalidChecks:0,failures:0}
const rows=seq(totals.graphs,i=>{
  const data=generate(i),{spec,start,fault,first,w,d,D,span}=data
  const refs=[start,fault].map(s=>{
    const ref=oracle(data,s),queries=requests(data,ref)
    return {a:ref.a,b:ref.b,queries,answers:queries.map(ref.answer)}
  })
  const r={i,w,d,D,span,input:digest([data,refs.map(v=>v.queries)]),
    reference:digest(refs.map(v=>v.answers)),cycles:refs.map(v=>[v.a,v.b]),compared:0,wrong:0}
  totals.expected+=refs.reduce((n,v)=>n+v.queries.length,0)
  const altered=structuredClone(spec)
  for(const k of [0,2]) [altered.wires[k],altered.wires[k+1]]=[altered.wires[k+1],altered.wires[k]]
  const control=copy(start)
  for(let j=0;j<first;j++) step(altered,control)
  const tied=refs[0].answers[2].state.parts[0]
  if(tied.q===control.parts[0].q||tied.x[w-1]===control.parts[0].x[w-1]) throw Error('tie control')
  totals.orderChecks++
  try{
    const p=compile(structuredClone(spec)),law=p.feedback(copy(start)),cost=law.cost()
    if(!cost.accepted){
      totals.refused++
      return {...r,status:'refused',reason:cost.reason}
    }
    totals.accepted++
    r.status='accepted'
    const proof=law.proof(),local=law.info().local[0]
    r.type=proof.type
    r.receiver=[local.type,local.a,local.r]
    const checked=p.verifyFeedback(copy(start),structuredClone(proof))
    const reject=f=>{try{f()}catch{return true}return false}
    const bad=structuredClone(proof)
    if(bad.receivers?.[0]?.M) bad.receivers[0].M[0]^=1
    else bad.type='corrupted'
    if(!reject(()=>p.verifyFeedback(copy(start),bad))) throw Error('accepted altered claim')
    totals.proofChecks++
    const invalid=copy(start)
    invalid.parts[0].x[0]=16
    if(!reject(()=>law.advance(invalid,1n))||!reject(()=>law.advance(copy(start),1n<<4096n,{node:0,event:'pulse'}))) throw Error('accepted invalid request')
    totals.invalidChecks+=2
    for(const [k,ref] of refs.entries()){
      const model=k?checked:law
      for(const [j,{dt,watch}] of ref.queries.entries()){
        const origin=k?fault:start,s=copy(origin),w=structuredClone(watch)
        const {state,hit}=model.advance(s,dt,w)
        totals.compared++
        r.compared++
        if(k) totals.faults++
        if(hit) totals.hits++
        if(!eq({state,hit},ref.answers[j])||!eq(s,origin)||!eq(w,watch)){
          totals.wrong++
          r.wrong++
          r.firstMismatch??=[k,j]
        }
      }
    }
  }catch(e){
    if(!r.status){r.status='error';totals.errors++}
    r.error=e.message
  }
  if(r.error||r.wrong) totals.failures++
  return r
})
console.log(encode({key,totals,rows}))
if(totals.failures) process.exitCode=1
