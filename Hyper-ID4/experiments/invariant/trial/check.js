"use strict"
const assert = require("node:assert/strict")
const {createHash} = require("node:crypto")
const {compile} = require("../batch/compose.js")
const key = process.argv[2]
assert(process.argv.length === 3 && /^[0-9a-fA-F]{32}$/.test(key), "expected one 32-hex key")
const hash = () => createHash("sha256")
const digest = (h,x) => h.update(JSON.stringify(x,(_,v)=>typeof v==="bigint" ? v+"n" : v)+"\n")
const copy = structuredClone
const names = ["inverse","overwrite","residual","barrier"]
const indices = n => Array.from({length:n},(_,i)=>i)
function generate(i) {
  let j = 0
  const draw = n => hash().update(key.toLowerCase()+"/"+i+"/"+j++).digest().readUInt32BE(0)%n
  const pick = a => a[draw(a.length)]
  const nib = () => draw(16)
  const odd = () => 2*draw(8)+1
  const lap = 5+draw(5), family = i%4, sync = i%8<4
  const nodes = [], parts = []
  for (let k=0;k<3;k++) {
    const size = 2+draw(3), q = draw(size), width = k===2 ? 2 : 0
    const rows = indices(size).map(r=>({
      next:(r+1)%size,delay:1,emit:r===q || draw(3)===0,
      matrix:width ? [[odd(),0,nib()],[odd(),family===1 || family===2 ? 0 : odd(),nib()]] : []
    }))
    const duration = lap*(1+draw(2))
    for(let m=size;m<duration;m++) pick(rows).delay++
    nodes.push({kind:"machine",width,rows})
    const pulses = (1n<<BigInt(70+draw(80)))+BigInt(draw(10000))
    parts.push({q,age:sync ? rows[q].delay-1 : draw(rows[q].delay),
      x:indices(width).map(nib),rounds:pulses+BigInt(draw(10000)),pulses})
  }
  const select = (from,force=false) => {
    const every = 2+draw(5)
    const phase = force ? Number((BigInt(every)-(parts[from].pulses+1n)%BigInt(every))%BigInt(every)) : draw(every)
    return {from,every,phase}
  }
  const word = () => indices(2+draw(5)).map(()=>[pick(["add","xor"]),1+draw(15)])
  function inverse() {
    const a = [["xor",1+draw(7)],...word()]
    return [...a,["add",8],...a.reverse().map(([op,v])=>[op,op==="add"?16-v:v]),["add",nib()]]
  }
  function residual() {
    for (;;) {
      const a = word()
      const f = x => a.reduce((y,[op,v])=>op==="add" ? (y+v)&15 : y^v,x)
      const z = f(0)
      if(indices(16).some(x=>f(x)!==((x+z)&15)) && indices(16).some(x=>f(x)!==(x^z))) return a
    }
  }
  const run = (digit,selector,a) => a.map(([op,value])=>({
    ...selector,to:2,event:"pulse",action:{op,digit,value}
  }))
  const a = select(0,true), b = {...a,phase:(a.phase+1)%a.every}
  const x = [...run(0,a,inverse()),...run(0,b,inverse()),...run(0,select(2),inverse())]
  const middle = family===1 ? [...word(),["set",nib()],...word()] : family===2 ? residual() : inverse()
  const c = select(1,true)
  const y = run(1,c,middle)
  if(family===3) {
    const fence = i%3===0 ? {...c,from:2} : {...c,phase:(c.phase+1)%c.every}
    y.push(...run(1,fence,residual()),...run(1,c,inverse()))
  }
  const wires = [x.shift(),y.shift()]
  while(x.length+y.length) wires.push((draw(x.length+y.length)<x.length ? x : y).shift())
  const start = {t:(1n<<162n)+BigInt(draw(10000)),parts,counts:wires.map(()=>BigInt(draw(10000))),
    calls:BigInt(draw(1000)),clocks:BigInt(draw(1000))}
  const watch = {node:draw(3),event:"pulse"}
  const until = nodes[watch.node].rows[parts[watch.node].q].delay-parts[watch.node].age
  const period = BigInt(lap*120)
  const queries = [[0n],[BigInt(until-1),watch],[BigInt(until),watch],[period+BigInt(draw(71))],
    [10n**18n],[(1n<<3072n)+BigInt(draw(100000))],[(1n<<3072n),watch]]
  return {spec:{nodes,wires},start,period,queries}
}

function oracle({spec:{nodes,wires},start,period,queries}) {
  const gates = wires.map(w=>[BigInt(w.every),BigInt(w.phase)])
  function tick(s) {
    s.t++
    const pulses = s.parts.map((p,k)=>{
      const row = nodes[k].rows[p.q]
      if(++p.age < row.delay) return false
      p.age = 0
      p.q = row.next
      p.rounds++
      p.x = row.matrix.map(([a,b,c])=>(a*p.x[0]+b*p.x[1]+c)&15)
      if(row.emit) p.pulses++
      return row.emit
    })
    for(let i=0;i<wires.length;i++) {
      const {from,to,action:{op,digit,value}} = wires[i]
      if(!pulses[from] || (s.parts[from].pulses+gates[i][1])%gates[i][0]) continue
      const x = s.parts[to].x
      x[digit] = op==="add" ? (x[digit]+value)&15 : op==="xor" ? x[digit]^value : value
      s.counts[i]++
    }
    return pulses
  }
  const orbit = [], seen = new Map(), current = copy(start)
  const index = () => current.parts[2].x.join(",")
  while(!seen.has(index())) {
    seen.set(index(),orbit.length)
    orbit.push(copy(current))
    for(let r=0;r<Number(period);r++) tick(current)
  }
  const lead = seen.get(index()), cycle = orbit.length-lead
  const base = orbit[lead]
  return queries.map(([dt,watch])=>{
    let state = copy(start), hit = null
    if(!watch && dt>=period) {
      const steps = dt/period
      dt %= period
      if(steps<BigInt(orbit.length)) state = copy(orbit[Number(steps)])
      else {
        const n = steps-BigInt(lead), times = n/BigInt(cycle)
        state = copy(orbit[lead+Number(n%BigInt(cycle))])
        state.t += times*(current.t-base.t)
        state.counts = state.counts.map((v,i)=>v+times*(current.counts[i]-base.counts[i]))
        state.parts.forEach((p,k)=>{
          for(const field of ["rounds","pulses"]) p[field] += times*(current.parts[k][field]-base.parts[k][field])
        })
      }
    }
    while(dt-->0n) {
      const fired = tick(state)
      if(watch && fired[watch.node]) {
        hit = {...watch,t:state.t,lanes:[]}
        break
      }
    }
    return {state,hit}
  })
}

const declarations = hash(), answers = hash()
const summary = {key:key.toLowerCase(),cases:48,accepted:0,refused:0,byFamily:{},refusals:[],
  native:0,automatic:0,feedback:0,verified:0,tamper:0}
function reject(check,claim,change) {
  const bad = copy(claim)
  change(bad)
  assert.throws(()=>check(bad))
  summary.tamper++
}
function test(i) {
  const data = generate(i), {spec,start,queries} = data
  const expected = oracle(data)
  digest(declarations,data)
  digest(answers,expected)
  const family = names[i%4], bucket = summary.byFamily[family] ??= {accepted:0,refused:0}
  const p = compile(copy(spec))
  const cert = copy(p.certificate())
  assert.equal(p.verify(cert),true)
  assert.deepEqual(cert.program,spec)
  const flip = claim => { claim.groups[0].table[i%16] ^= 1 }
  const edit = program => { program.wires[0].action.value ^= 1 }
  reject(x=>p.verify(x),cert,flip)
  reject(x=>p.verify(x),cert,c=>edit(c.reduced))
  reject(x=>p.verify(x),cert,c=>c.groups[0].ids.pop())
  function compare(route,run,j) {
    const [dt,watch] = queries[j]
    const {state,hit,work} = run(copy(start),dt,copy(watch))
    assert.deepEqual({state,hit},expected[j])
    if(route==="feedback" || route==="verified") assert.equal(work.route,"feedback")
    summary[route]++
  }
  for(let j=0;j<4;j++) {
    compare("native",p.native.bind(p),j)
    compare("automatic",p.advance.bind(p),j)
  }
  const law = p.feedback(copy(start)), cost = law.cost()
  if(!cost.accepted) {
    summary.refused++
    bucket.refused++
    summary.refusals.push([i,cost.reason])
    return
  }
  summary.accepted++
  bucket.accepted++
  const claim = copy(law.proof())
  const check = evidence=>p.verifyFeedback(copy(start),evidence)
  const verified = check(claim)
  reject(check,claim,c=>flip(c.relation))
  reject(check,claim,c=>edit(c.inner.program))
  for(const j of queries.keys()) {
    if(j>=4) compare("automatic",p.advance.bind(p),j)
    compare("feedback",law.advance.bind(law),j)
    compare("verified",verified.advance.bind(verified),j)
  }
}
for(let i=0;i<summary.cases;i++) {
  try { test(i) }
  catch(error) { console.error("case",i,names[i%4]); throw error }
}
console.log(JSON.stringify({...summary,declarations:declarations.digest("hex"),answers:answers.digest("hex")}))
