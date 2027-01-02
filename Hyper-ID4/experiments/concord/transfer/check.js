"use strict"
const {compile}=require("../web/concord.js")
const {createHash}=require("node:crypto")
const assert=require("node:assert/strict")
const KEY=process.argv[2]
assert.match(KEY,/^[a-f0-9]{32}$/)
const sha=s=>createHash("sha256").update(s).digest()
const json=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?v+"n":v)
const digest=x=>sha(json(x)).toString("hex")
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const F=[0,1]
while(F.length<=44) F.push(F.at(-1)+F.at(-2))
const watch=node=>({node,event:"pulse"})
const change=(a,x)=>a.op==="add"?(x+a.value)&15:x^a.value
const sum=a=>a.reduce((x,y)=>x+y,0)
const wide=10n**18n
const deep=(1n<<2579n)+wide+37n

function design(family,i,small=false){
  let k=0
  const r=n=>sha("interlace|"+KEY+"|"+(family==="fib"?"F":"C")+"|"+i+"|"+k++).readUInt32BE()%n
  const odd=()=>2*r(8)+1
  const fib=family==="fib",dense=family==="dense"
  const n=small?13:37+i
  const U=100003+r(4900000),B=F[n-1],D=F[n]
  const roots=fib?(i<4?2:3):6,w=fib?roots+3:12
  const remaining=list(w,x=>x),id=list(w,()=>remaining.splice(r(remaining.length),1)[0])
  const pairs=list(w-roots,j=>[j%roots,(j+1+(fib?0:i%2))%roots])
  const matrices=list(fib?1:6,q=>list(w,x=>{
    const j=id.indexOf(x)
    const row=list(w+1,()=>0)
    row[x]=odd()
    row[w]=r(16)
    if(j>=roots){
      const coeff=list(roots,odd)
      for(const a of list(roots,j=>j)){
        if((fib||q===a)&&(dense||pairs[j-roots].includes(a))) row[id[a]]=coeff[a]
      }
    }
    return row
  }))
  const nodes=[{kind:"machine",width:w,rows:matrices.map((matrix,q)=>({
    next:(q+1)%matrices.length,delay:fib?D:[1,3,2,1,2,3][q]*U,
    emit:i%2===0&&(fib||q%2===0),matrix
  }))}]
  for(let j=0;j<w;j++){
    const len=[3,4,5,7,8,6][(j+i)%6],a=1+r(len-1)
    nodes.push({kind:"machine",width:0,rows:fib?[{next:0,delay:B,emit:true,matrix:[]}]:
      [{next:1,delay:a*U,emit:true,matrix:[]},{next:0,delay:(len-a)*U,emit:false,matrix:[]}]})
  }
  const shift=fib?r(B):0,f=fib?B-shift:1+r(U)
  const parts=nodes.map(({rows,width},j)=>{
    const pulses=(1n<<BigInt(61+r(190)))+BigInt(r(65536))
    const age=fib?shift:rows[0].delay-(j<2||i%2===0?f:1+r(rows[0].delay))
    return {q:0,age,x:list(width,()=>r(16)),rounds:pulses+65537n,pulses}
  })
  const wires=[]
  const add=(j,op,value,every,offset=0)=>{
    const from=j+1,phase=every-1-Number((parts[from].pulses+BigInt(offset))%BigInt(every))
    wires.push({from,to:0,event:"pulse",every,phase,action:{digit:id[j],op,value}})
  }
  add(0,"add",odd(),2)
  add(0,"xor",1,1)
  for(let j=1;j<w;j++){
    const mask=fib?[1,2,3,5][i%4]:i<4?1:5
    add(j,"xor",mask,fib?[1,2,3][j%3]:1)
  }
  if(fib) add(roots,"add",odd(),2,1)
  const s={t:(1n<<300n)+BigInt(r(1024)),parts,counts:wires.map(()=>BigInt(r(64))),calls:0n,clocks:0n}
  const period=fib?BigInt(B)*BigInt(D)*6n:BigInt(U)*1680n
  return {spec:{nodes,wires},s,f,n,B,D,shift,roots,pairs,id,period}
}

function fibonacci(g){
  const {id,pairs,roots,s,n,B,D,shift,spec:{nodes,wires}}=g
  const A=nodes[0].rows[0].matrix
  const solvers=pairs.map(([l,r],leaf)=>{
    const [a,b,c]=[l,r,roots+leaf].map(j=>id[j])
    const ix=[a,b,c],w=A.length
    const start=ix.reduceRight((v,j)=>16*v+s.parts[0].x[j],0)
    const row=v=>{
      const x=v&15,y=(v>>4)&15,z=v>>8
      return ((A[a][a]*x+A[a][w])&15)+16*((A[b][b]*y+A[b][w])&15)
        +256*((A[c][a]*x+A[c][b]*y+A[c][c]*z+A[c][w])&15)
    }
    const batches=list(6,h=>wires.filter(u=>ix.includes(u.action.digit)&&
      (s.parts[u.from].pulses+BigInt(h+1+u.phase))%BigInt(u.every)===0n))
    const memo=list(n+1,()=>new Uint16Array(6*4096))
    function block(k,p,v){
      const slot=4096*p+v
      if(memo[k][slot]) return memo[k][slot]-1
      let y=v
      if(k<=2){
        if(k===2) y=row(y)
        for(const {action} of batches[p]){
          const scale=16**ix.indexOf(action.digit),x=Math.floor(y/scale)&15
          y+=(change(action,x)-x)*scale
        }
      }else{
        const h=k%2?k-2:k-1,t=2*k-3-h
        y=block(t,(p+F[h])%6,block(h,p,v))
      }
      memo[k][slot]=1+y
      return y
    }
    function prefix(k,m,p,v){
      if(!m) return v
      if(m===F[k]) return block(k,p,v)
      const h=k%2?k-2:k-1,t=2*k-3-h
      if(m<=F[h]) return prefix(h,m,p,v)
      return prefix(t,m-F[h],(p+F[h])%6,block(h,p,v))
    }
    const full=[start]
    while(true){
      const j=full.length-1,next=block(n,(j*D)%6,full[j])
      if(next===start&&((j+1)*D)%6===0) break
      assert(full.length<6*4096)
      full.push(next)
    }
    return {ix,order:full.length,solve(t){
      const T=t+BigInt(shift),j=T/BigInt(B)
      const v=full[Number(j/BigInt(D)%BigInt(full.length))]
      let y=prefix(n,Number(j%BigInt(D)),Number((j-j%BigInt(D))%6n),v)
      if(T/BigInt(D)>j*BigInt(B)/BigInt(D)) y=row(y)
      return y
    }}
  })
  return {cycles:solvers.map(o=>o.order),payload(t){
    const x=[]
    for(const o of solvers){
      let y=o.solve(t)
      for(const j of o.ix){
        if(x[j]!==undefined) assert.equal(x[j],y&15)
        x[j]=y&15
        y>>=4
      }
    }
    return x
  }}
}

function calendar({spec:{nodes,wires},s,period}){
  const events=[]
  nodes.forEach(({rows},j)=>{
    let t=-s.parts[j].age,q=0,p=s.parts[j].pulses
    while((t+=rows[q].delay)<=Number(period)){
      if(!j) events.push({t,rank:-1,A:rows[q].matrix})
      if(rows[q].emit){
        p++
        wires.forEach((u,rank)=>{
          if(u.from===j&&(p+BigInt(u.phase))%BigInt(u.every)===0n) events.push({t,rank,a:u.action})
        })
      }
      q=rows[q].next
    }
    assert.equal(q,0)
    for(const u of wires) if(u.from===j) assert.equal((p-s.parts[j].pulses)%BigInt(u.every),0n)
  })
  events.sort((a,b)=>a.t-b.t||a.rank-b.rank)
  function run(x,end){
    x=x.slice()
    for(const {t,A,a} of events){
      if(t>end) break
      if(A) x=A.map(row=>{
        let v=row[x.length]
        for(let j=0;j<x.length;j++) v+=row[j]*x[j]
        return v&15
      })
      else x[a.digit]=change(a,x[a.digit])
    }
    return x
  }
  const full=[s.parts[0].x]
  while(true){
    const v=run(full.at(-1),Number(period))
    if(v.every((x,j)=>x===full[0][j])) break
    assert(full.length<256)
    full.push(v)
  }
  return {cycles:[full.length],payload:t=>run(full[Number(t/period%BigInt(full.length))],Number(t%period))}
}

function reference({spec:{nodes,wires},s},oracle,dt,w){
  let hit=null
  if(w){
    let f=-s.parts[w.node].age
    for(const row of nodes[w.node].rows){
      f+=row.delay
      if(row.emit){
        if(BigInt(f)<=dt){
          dt=BigInt(f)
          hit={...w,t:s.t+dt,lanes:[]}
        }
        break
      }
    }
  }
  const parts=nodes.map(({rows},j)=>{
    const b=s.parts[j],u=dt+BigInt(b.age),L=BigInt(sum(rows.map(row=>row.delay)))
    let rounds=b.rounds+u/L*BigInt(rows.length),pulses=b.pulses+u/L*BigInt(rows.filter(row=>row.emit).length)
    let age=Number(u%L),q=0
    while(age>=rows[q].delay){
      rounds++
      if(rows[q].emit) pulses++
      age-=rows[q++].delay
    }
    return {q,age,rounds,pulses,x:j?[]:oracle.payload(dt)}
  })
  const counts=wires.map(({from,every,phase},j)=>{
    const rank=p=>(p+BigInt(phase))/BigInt(every)
    return s.counts[j]+rank(parts[from].pulses)-rank(s.parts[from].pulses)
  })
  return {state:{...s,t:s.t+dt,parts,counts},hit}
}

function trial(family,i){
  const fib=family==="fib",g=design(family,i)
  const {s,spec,period}=g
  const input=digest([spec,s])
  const oracle=fib?fibonacci(g):calendar(g)
  const f=BigInt(g.f),d=BigInt(spec.nodes[0].rows[0].delay-s.parts[0].age)
  const seam=period*(2n**811n+1n)-BigInt(g.shift)
  const queries=[0n,1n,f-1n,f,f+1n,d-1n,d,d+1n,1000000000n,wide,deep,
    seam-1n,seam,seam+1n,(1n<<4096n)-1n-s.t].map(t=>[t])
  for(const [j,t] of [[1,f],[0,d]]) for(const v of [t-1n,t,deep]) queries.push([v,watch(j)])
  const expected=queries.map(q=>reference(g,oracle,...q))
  const p=compile(spec)
  let native=0,checked=0
  const routes={}
  function verify(answer,x,direct=false){
    assert.deepEqual(answer.state,x.state)
    assert.deepEqual(answer.hit,x.hit)
    if(direct){
      native++
      assert.equal(BigInt(answer.work.skipped),0n)
    }else{
      checked++
      const route=answer.work.route
      routes[route]=(routes[route]||0)+1
    }
  }
  for(const [j,q] of queries.entries()) if(q[0]<=1000000000n) verify(p.native(s,...q),expected[j],true)
  const reversed=structuredClone(spec)
  reversed.wires.splice(0,2,spec.wires[1],spec.wires[0])
  const rev=compile(reversed)
  const other=rev.native(s,f)
  const x=structuredClone(expected[3])
  const digit=g.id[0],delta=(other.state.parts[0].x[digit]-x.state.parts[0].x[digit])&15
  assert([2,14].includes(delta))
  x.state.parts[0].x[digit]=other.state.parts[0].x[digit]
  verify(other,x,true)
  let scaled=null
  if(fib){
    const h=design(family,i,true),ref=fibonacci(h)
    const time=h.period*23n+1234n
    scaled=reference(h,ref,time)
    verify(compile(h.spec).native(h.s,time),scaled,true)
  }
  const law=p.feedback(s)
  const cost=law.cost(),accepted=cost.accepted
  assert.equal(typeof accepted,"boolean")
  let local=null,reason=null
  if(accepted){
    const proof=structuredClone(law.proof())
    const runner=p.verifyFeedback(s,proof)
    assert(runner.matches(s))
    local=runner.info().local[0]
    for(const [j,q] of queries.entries()) verify(runner.advance(s,...q),expected[j])
    const session=p.session({uses:3,reuse:false})
    for(const j of [9,10,20]) verify(session.advance(s,...queries[j]),expected[j])
    const changed=structuredClone(s)
    changed.parts[1].pulses++
    assert(!runner.matches(changed))
    assert.throws(()=>rev.verifyFeedback(s,proof))
  }else{
    reason=law.info().reason||cost.reason
    assert(reason)
  }
  assert.equal(digest([spec,s]),input)
  return {family,i,input,answers:digest([queries,expected,x,scaled]),period,cycles:oracle.cycles,
    accepted,reason,local,reference:queries.length,native,checked,routes}
}

const rows=[]
for(const family of ["fib","sparse","dense"]){
  for(let i=0;i<8;i++){
    try{rows.push(trial(family,i))}
    catch(e){console.error({family,i});throw e}
  }
}
const totals=Object.fromEntries(["all","fib","sparse","dense"].map(f=>{
  const a=rows.filter(r=>f==="all"||r.family===f)
  const count=key=>sum(a.map(r=>Number(r[key])))
  return [f,{graphs:a.length,admitted:count("accepted"),refused:a.length-count("accepted"),
    reference:count("reference"),native:count("native"),checked:count("checked")}]
}))
console.log(json({KEY,totals,rows}))
