const {createHash}=require("node:crypto")
const {isDeepStrictEqual}=require("node:util")
const L=require("../web/lattice.js")
const seed=process.argv[2]
if(!seed||process.argv.length!==3) throw Error("Expected one seed")
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const encode=v=>JSON.stringify(v,(_,x)=>typeof x==="bigint"?x+"n":x)
const digest=v=>createHash("sha256").update(encode(v)).digest("hex")

function design(index){
  let cursor=0
  const draw=n=>parseInt(digest([seed,index,cursor++]).slice(0,12),16)%n
  const D=12+2*draw(5)
  const primes=[11,13,17,19,23,29,31,37,41,43,47,53]
  const periods=seq(10,i=>i===2?[257,263,269,271][draw(4)]:primes.splice(draw(primes.length),1)[0])
  const nodes=periods.map((p,i)=>{
    const width=i<4?1:2
    const rows=seq(i<4?1:3,j=>{
      const delay=[D,D/2,1,D+1][i]??1+draw(5)
      const matrix=seq(width,()=>seq(width+1,()=>draw(16)))
      if(i===2) matrix[0]=[draw(8)*2+1,draw(8)*2+1]
      return {delay,matrix,next:i<4?0:draw(3),emit:i<4||j===0||draw(2)===1}
    })
    return {kind:"machine",width,rows}
  })
  const wires=[]
  const wire=(from,to,every,phase,action)=>wires.push({from,to,every,phase,event:"pulse",action})
  const jump=(from,to,value)=>wire(from,to,1,0,{op:"goto",value})
  for(const [to,p] of periods.entries()){
    const digit=draw(nodes[to].width)
    const f=draw(p)
    if(to===2) wire(0,to,p,f,{op:"set",digit,value:draw(16)})
    wire(0,to,p,f,{op:"xor",digit,value:1+2*draw(8)})
    if(to>=4){
      jump(1,to,1)
      jump(4+(to-4+2)%6,to,draw(3))
      jump(4+(to-4+5)%6,to,2)
    }
    wire(0,to,p,f,{op:"add",digit,value:1+2*draw(8)})
    wire(1,to,p,draw(p),{op:"xor",digit,value:draw(16)})
    wire(4+draw(6),to,p,draw(p),{op:to%3?"add":"set",digit:0,value:draw(16)})
  }
  for(let i=1;i<nodes.length;i++) jump(0,i,0)
  const t=(1n<<117n)+BigInt(draw(1000))
  const parts=nodes.map(({width,rows},i)=>{
    const q=draw(rows.length)
    const age=i===3?0:draw(rows[q].delay)
    const pulses=(1n<<79n)+BigInt(draw(10000))
    return {q,age,x:seq(width,()=>draw(16)),pulses,rounds:pulses+BigInt(draw(200))}
  })
  const start={parts,t,calls:53n,clocks:1234n,counts:wires.map(()=>BigInt(draw(100)))}
  const sync=BigInt(D-parts[0].age)
  const sparse=sync+BigInt(periods[2]*D)
  const wide=(1n<<4096n)-1n-t
  const durations=[0n,sync-1n,sync,sync+1n,sparse-1n,sparse,sparse+1n,
    (1n<<257n)+BigInt(draw(700)),(1n<<1103n)+BigInt(draw(700)),wide]
  const queries=durations.map(dt=>({dt}))
  const watch=(dt,node)=>queries.push({dt,watch:{node,event:"pulse"}})
  watch(0n,2)
  watch(sync-1n,0)
  watch(sync,0)
  for(const i of [1,2,3,4+draw(6)]) watch(wide,i)
  return {spec:{nodes,wires},D,periods,start,queries}
}

function reference({spec:{nodes,wires},D,periods,start}){
  const incoming=nodes.map((_,i)=>wires.flatMap((w,j)=>w.to===i?[j]:[]))
  const first=nodes.map(()=>null)
  function tick(s){
    s.t++
    const marks=s.parts.map((a,i)=>{
      const row=nodes[i].rows[a.q]
      if(++a.age<row.delay) return false
      a.age=0
      a.q=row.next
      a.rounds++
      a.x=row.matrix.map(r=>a.x.reduce((sum,v,j)=>sum+v*r[j],r.at(-1))%16)
      if(row.emit){
        a.pulses++
        first[i]??=s.t
      }
      return row.emit
    })
    wires.forEach(({from,to,action,every,phase},j)=>{
      if(!marks[from]||(s.parts[from].pulses+BigInt(phase))%BigInt(every)!==0n) return
      s.counts[j]++
      const a=s.parts[to]
      const {op,value,digit}=action
      if(op==="goto"){
        a.q=value
        a.age=0
      }else if(op==="xor") a.x[digit]^=value
      else if(op==="set") a.x[digit]=value
      else if(op==="add") a.x[digit]=(a.x[digit]+value)%16
      else throw Error(op)
    })
  }
  const s=structuredClone(start)
  const lead=BigInt(D-start.parts[0].age)
  while(s.t<start.t+lead) tick(s)
  const records=nodes.map(()=>({trace:[],keys:new Map()}))
  let frame=0
  while(true){
    if(s.parts.some(a=>a.age||a.q)) throw Error("Synchronization failed")
    records.forEach((r,i)=>{
      if(r.period) return
      const {x,pulses,rounds}=s.parts[i]
      const key=[frame%periods[i],...x].join("/")
      r.trace.push({x:[...x],pulses,rounds,counts:incoming[i].map(j=>s.counts[j])})
      if(r.keys.has(key)){
        r.head=r.keys.get(key)
        r.period=frame-r.head
      }else r.keys.set(key,frame)
      if(frame>periods[i]*16**nodes[i].width) throw Error("Finite bound exceeded")
    })
    if(records.every(r=>r.period)) break
    for(let j=0;j<D;j++) tick(s)
    frame++
  }
  function solve({dt,watch}){
    let hit=null
    if(watch&&first[watch.node]!==null&&first[watch.node]<=start.t+dt){
      hit={...watch,t:first[watch.node],lanes:[]}
      dt=hit.t-start.t
    }
    const state=structuredClone(start)
    if(dt>=lead){
      const n=(dt-lead)/BigInt(D)
      state.t+=lead+n*BigInt(D)
      records.forEach(({trace,head,period},i)=>{
        const cycles=n<BigInt(head)?0n:(n-BigInt(head))/BigInt(period)
        const u=trace[Number(n-cycles*BigInt(period))]
        const a=trace[head],b=trace.at(-1)
        const lift=(v,lo,hi)=>v+cycles*(hi-lo)
        state.parts[i]={q:0,age:0,x:[...u.x],rounds:lift(u.rounds,a.rounds,b.rounds),pulses:lift(u.pulses,a.pulses,b.pulses)}
        incoming[i].forEach((j,k)=>state.counts[j]=lift(u.counts[k],a.counts[k],b.counts[k]))
      })
    }
    while(state.t<start.t+dt) tick(state)
    return {state,hit}
  }
  return {solve,frames:frame,cycles:records.map(r=>[r.head,r.period])}
}

const routes=["automatic","feedback","import"]
const totals={networks:0,queries:0,hits:0,accepted:0,comparisons:0,passed:0,failures:0}
const failures=[]
const results=seq(12,index=>{
  const input=design(index)
  const result={index,input:digest(input),passed:routes.map(()=>0)}
  totals.networks++
  const fail=(route,error,query)=>failures.push({index,route,query,error:String(error)})
  try{
    const oracle=reference(input)
    const answers=input.queries.map(oracle.solve)
    result.frames=oracle.frames
    result.cycles=oracle.cycles
    result.answers=digest(answers)
    result.hits=answers.filter(a=>a.hit).length
    totals.queries+=answers.length
    totals.hits+=result.hits
    const plan=L.compile(structuredClone(input.spec))
    const law=plan.feedback(structuredClone(input.start))
    result.accepted=law.info().accepted
    if(result.accepted) totals.accepted++
    else fail("feedback",law.info().reason)
    const engines=[plan]
    if(result.accepted){
      engines.push(law)
      try{
        engines.push(plan.verifyFeedback(structuredClone(input.start),structuredClone(law.proof())))
      }catch(e){fail("import",e)}
    }
    engines.forEach((engine,r)=>{
      input.queries.forEach(({dt,watch},j)=>{
        totals.comparisons++
        try{
          const {state,hit}=engine.advance(structuredClone(input.start),dt,structuredClone(watch))
          if(!isDeepStrictEqual({state,hit},answers[j])) fail(routes[r],"State or hit mismatch",j)
          else{
            result.passed[r]++
            totals.passed++
          }
        }catch(e){fail(routes[r],e,j)}
      })
    })
  }catch(e){fail("setup",e)}
  return result
})
totals.failures=failures.length
const inputs=digest(results.map(r=>r.input))
const answers=digest(results.map(r=>r.answers))
console.log(encode({seed,inputs,answers,routes,totals,results,failures}))
if(totals.failures||totals.passed!==12*17*3) process.exitCode=1
