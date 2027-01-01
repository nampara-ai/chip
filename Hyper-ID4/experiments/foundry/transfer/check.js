"use strict"
const assert = require("node:assert/strict")
const {createHash} = require("node:crypto")
const F = require("../web/foundry.js")
const Dispatch = require("../../dispatch/web/compiler.js")

function sampler(seed) {
  let serial = 0, bytes = Buffer.alloc(0)
  function pick(n) {
    while (true) {
      if (!bytes.length) bytes = createHash("sha256").update(JSON.stringify([seed,serial++])).digest()
      const b = bytes[0]
      bytes = bytes.subarray(1)
      if (b < 256 - 256 % n) return b % n
    }
  }
  function shuffle(a) {
    return Array.from({length:a.length}, () => a.splice(pick(a.length),1)[0])
  }
  return {pick,shuffle}
}

const indices = n => Array.from({length:n}, (_,i) => i)
const op = sign => sign > 0 ? 0x11 : 0x21
const extra = t => t === 1 ? 0x60 : 0x70
const apply = (t,x) => (t === 1 ? 15-x : t === 2 ? 2*x : x) & 15
const carries = (q,s) => Number((q&15)+(s&15) >= 16)
const word = (ram,m) => ram[m.lo] + 16*ram[m.hi]
const weight = x => x.toString(2).replaceAll("0","").length
const cost = (q,s) => 240-carries(q,s)-16*weight((q+s)&255)

function generate(random) {
  const {pick,shuffle} = random
  const [lo,hi,...payload] = shuffle(indices(16))
  const stride = 2*pick(128)+1
  const pc = pick(256), regs = pick(256)*256+pick(256)
  const guard = {pc,regs,flags:3}
  const ram = indices(16).map(() => pick(16))
  const sign = () => 2*pick(2)-1
  const t = () => 1+pick(2)
  const order = shuffle([0,0,0,0,1,1,1,1])
  const pos = [0,4]
  const gates = order.map(bank => ({
    bit:pos[bank]++,
    ops:indices(3).map(i => {
      const [x,y] = shuffle(payload.slice())
      return {x,y,sign:sign(),t:i === 2 ? t() : 0}
    })
  }))
  const tweaks = shuffle([t(),t(),0,0,0,0,0])
  const pairs = tweaks.map((t,i) => ({x:payload[2*i],y:payload[2*i+1],a:sign(),b:sign(),t}))
  const top = stride >> 4
  const bytes = [
    0x90+(stride&15),0xa4,0xb0+lo,0x11,0xc0+lo,0xa8,
    0x90+((top+1)&15),0xe2,0x90+top,0xa4,0xb0+hi,0x11,0xc0+hi,0xac
  ]
  for (const g of gates) {
    bytes.push(g.bit < 4 ? 0x88 : 0x8c,0xe7)
    for (const o of g.ops) {
      bytes.push(0xb0+o.x)
      if (o.t) bytes.push(extra(o.t))
      bytes.push(0xa4,0xb0+o.y,op(o.sign),0xc0+o.y)
      if (!o.t) bytes.push(0xf2,0xf7)
    }
  }
  for (const p of pairs) {
    bytes.push(0xb0+p.x,0xa4,0xb0+p.y,op(p.a),0xc0+p.y)
    if (p.t) bytes.push(extra(p.t))
    bytes.push(p.b > 0 ? 0x14 : 0x24,0xa1,0xc0+p.x)
  }
  bytes.push(0x20,0x90+(regs>>12),0xac,0x90+((regs>>8)&15),0xa8,0x90+((regs>>4)&15),0xa4,0x90+(regs&15))
  assert.equal(bytes.length,256)
  const rom = indices(256).map(i => bytes[(i-pc)&255])
  return {lo,hi,payload,stride,guard,ram,gates,pairs,rom}
}

function advance(m,ram) {
  const v = (word(ram,m)+m.stride)&255
  ram[m.lo] = v&15
  ram[m.hi] = v>>4
  for (const g of m.gates) {
    if ((v>>g.bit)&1) continue
    for (const o of g.ops) ram[o.y] = (ram[o.y]+o.sign*apply(o.t,ram[o.x]))&15
  }
  for (const p of m.pairs) {
    ram[p.y] = (ram[p.y]+p.a*ram[p.x])&15
    ram[p.x] = (ram[p.x]+p.b*apply(p.t,ram[p.y]))&15
  }
}

function state(m,q,ram) {
  const r = ram.slice()
  r[m.lo] = q&15
  r[m.hi] = q>>4
  return [{...m.guard,ram:r}]
}

const phases = indices(256)
const column = indices(15)
const sorted = a => a.slice().sort((x,y) => x-y)
const rowIndex = (m,q) => m.lo < m.hi ? q : ((q&15)<<4)+(q>>4)
const image = (m,q,n) => {
  const keys = sorted(m.payload)
  const columns = column.map(j => {
    const ram = state(m,q,Array(16).fill(0))[0].ram
    if (j < 14) ram[keys[j]] = 1
    for (let k = 0; k < n; k++) advance(m,ram)
    return ram
  })
  return keys.map(i => columns.map((r,j) => (r[i]-(j < 14 ? columns[14][i] : 0))&15))
}

function many(m,n) {
  const q = word(m.ram,m)
  let square = image(m,q,256)
  square.push(column.map(i => Number(i===14)))
  const keys = sorted(m.payload)
  let v = keys.map(i => m.ram[i]).concat(1)
  const dot = (row,get) => row.reduce((acc,x,i) => acc+x*get(i),0)&15
  for (let k = n; k; k >>= 1n) {
    if (k&1n) v = square.map(row => dot(row,i => v[i]))
    square = square.map(row => column.map(j => dot(row,i => square[i][j])))
  }
  const result = state(m,q,m.ram)
  keys.forEach((addr,i) => result[0].ram[addr]=v[i])
  return result
}

function watch(m,random,atReturn) {
  const rounds = 128+random.pick(128), gate = random.pick(8)
  const initial = word(m.ram,m)
  const q = (initial+rounds*m.stride)&255, v = (q+m.stride)&255
  const start = indices(rounds).reduce((t,i) => t+cost((initial+i*m.stride)&255,m.stride),0)
  const bit = i => (v>>m.gates[i].bit)&1
  const offset = atReturn ? cost(q,m.stride) :
    14-carries(q,m.stride)+indices(gate).reduce((t,i) => t+(bit(i)?4:20),0)+(bit(gate)?3:7)
  const pc = [255,(m.guard.pc+(atReturn?0:14+22*gate+(bit(gate)?15:7)))&255]
  const ram = [[m.lo,15,v&15],[m.hi,15,v>>4]]
  const op = [255,m.rom[(pc[1]-(atReturn||!bit(gate)?1:7))&255]]
  const board = {rom:m.rom,watches:[{pc,ram},{pc},{pc,ram,op}],publish:5n}
  return {board,q,rounds,offset,tick:start+offset}
}

function dense(board,stats) {
  const d = Dispatch.compile([board],[],"dense")
  return (input,budget) => {
    const ref = d.run(input,budget)
    assert.equal(ref.work.mode,"dense")
    assert.equal(ref.work.steps,ref.elapsed)
    stats.denseClocks += ref.elapsed
    return ref
  }
}

function compare(result,states,elapsed,mask,rounds,partial,stats) {
  assert.equal(result.work.mode,"native-law")
  assert.equal(result.work.steps+result.work.folded,elapsed)
  assert.equal(result.work.rounds,rounds)
  assert.equal(result.work.partial,partial)
  assert.equal(result.elapsed,elapsed)
  assert.equal(result.status,mask ? "published" : "deadline")
  assert.deepEqual(result.states,states)
  assert.deepEqual(result.hits,[mask])
  assert.deepEqual(result.counts,[])
  stats.nativeQueries++
}

function checkRows(m,random,silent,observed,event,stats) {
  const first = dense({rom:m.rom,watches:[{pc:[255,m.guard.pc]}],publish:1n},stats)
  const law = silent.certificate(), pub = observed.certificate()
  for (const l of [law,pub]) {
    assert.deepEqual(l.guard,m.guard)
    assert.deepEqual(l.controls,sorted([m.lo,m.hi]))
    assert.equal(l.rows.length,256)
  }
  const times = law.rows.map(r => r.cost)
  assert.equal(Math.min(...times),112)
  assert.equal(Math.max(...times),239)
  assert.equal(new Set(law.rows.map(r => r.next)).size,256)
  for (const q of phases) {
    const at = rowIndex(m,q)
    const amount = cost(q,m.stride)
    const input = state(m,q,indices(16).map(() => random.pick(16)))
    const output = structuredClone(input)
    advance(m,output[0].ram)
    const matrix = image(m,q,1)
    const expected = {next:rowIndex(m,(q+m.stride)&255),cost:amount,read:65535,write:65535,
      first:0,mask:"0",matrix}
    assert.deepEqual(law.rows[at],expected)
    if (q === event.q) Object.assign(expected,{first:event.offset,mask:"5"})
    assert.deepEqual(pub.rows[at],expected)
    const ref = first(input,256)
    assert.equal(ref.elapsed,amount)
    assert.deepEqual(ref.hits,[1n])
    assert.deepEqual(ref.states,output)
    const res = silent.measure(input,1)
    compare(res,output,amount,0n,1,0,stats)
    assert.equal(res.work.period,256)
    assert.equal(res.work.lap,256*176-16*(m.stride&15))
    assert.equal(res.work.lead,0)
    stats.phases++
  }
}

function checkLong(m,random,board,silent,start,stats) {
  const lap = 256*176-16*(m.stride&15)
  const run = dense(board,stats)
  const q = word(m.ram,m)
  const tail = 1+random.pick(255)
  const extra = indices(tail).reduce((t,i) => t+cost((q+i*m.stride)&255,m.stride),0)
  const residual = 1+random.pick(cost((q+tail*m.stride)&255,m.stride)-1)
  const ticks = 3*lap+extra+residual
  const ref = run(start,ticks)
  const medium = silent.run(start,ticks)
  compare(medium,ref.states,ref.elapsed,0n,3*256+tail,residual,stats)
  assert.equal(medium.work.steps,residual)
  let laps = 1n
  for (let i = 0; i < 24; i++) laps = 256n*laps+BigInt(random.pick(256))
  const expected = many(m,laps)
  for (let j = 0; j < tail; j++) advance(m,expected[0].ram)
  const rounds = 256n*laps+BigInt(tail), time = BigInt(lap)*laps+BigInt(extra)
  const result = silent.measureBig(start,rounds)
  compare(result,expected,time,0n,rounds,0n,stats)
  assert.equal(result.work.steps,0n)
  const changed = structuredClone(start)
  changed[0].ram[m.payload[0]] ^= 1
  const second = silent.measureBig(changed,rounds)
  const copy = {...m,ram:changed[0].ram}
  const altered = many(copy,laps)
  for (let j = 0; j < tail; j++) advance(copy,altered[0].ram)
  compare(second,altered,time,0n,rounds,0n,stats)
  assert.notDeepEqual(second.states,result.states)
  stats.carried++
  const end = run(expected,residual)
  const big = silent.runBig(start,time+BigInt(residual))
  compare(big,end.states,time+BigInt(residual),0n,rounds,BigInt(residual),stats)
  assert.equal(big.work.steps,BigInt(residual))
  stats.longCases++
}

function checkWatch(m,event,observed,start,atReturn,stats) {
  const {rounds,offset,tick,board} = event
  const run = dense(board,stats)
  for (const change of [-1,0,1]) {
    const ref = run(start,tick+change)
    const mask = change < 0 ? 0n : 5n
    const complete = change >= 0 && atReturn
    const partial = complete ? 0 : offset+Math.min(0,change)
    assert.equal(ref.elapsed,Math.min(tick,tick+change))
    assert.deepEqual(ref.hits,[mask])
    compare(observed.run(start,tick+change),ref.states,ref.elapsed,mask,rounds+Number(complete),partial,stats)
    if (!change) {
      compare(observed.measureBig(start,BigInt(rounds+1)),ref.states,BigInt(tick),mask,
        BigInt(rounds+Number(complete)),BigInt(partial),stats)
    }
  }
  if (atReturn) stats.returnHits++
  else stats.interiorHits++
}

function checkRefusal(m,start,stats) {
  const rom = m.rom.slice(), x = m.payload[0]
  rom[(m.guard.pc+14)&255] = 0xb0+x
  rom[(m.guard.pc+15)&255] = 0xd7
  const first = dense({rom,watches:[{pc:[255,m.guard.pc]}],publish:1n},stats)
  const base = state(m,(-m.stride)&255,m.ram)
  base[0].ram[x] = 0
  function timing(input) {
    const res = first(input,256)
    assert.deepEqual(res.hits,[1n])
    return res.elapsed
  }
  const t = timing(base)
  for (const addr of [m.lo,m.hi,x]) {
    const other = structuredClone(base)
    other[0].ram[addr] ^= 1
    assert.notEqual(timing(other),t)
    stats.witnesses++
  }
  const mutant = {rom,watches:[],publish:0n}
  assert.equal(F.discover([mutant],[],start),null)
  const fallback = F.infer([mutant],[],start).run(start,2049)
  const ref = dense(mutant,stats)(start,2049)
  assert.notEqual(fallback.work.mode,"native-law")
  assert.equal(fallback.elapsed,ref.elapsed)
  assert.equal(fallback.status,"deadline")
  for (const key of ["hits","counts","states"]) assert.deepEqual(fallback[key],ref[key])
  stats.refusals++
}

function campaign(seed) {
  const random = sampler(seed)
  const stats = {seed,draws:0,phases:0,nativeQueries:0,denseClocks:0,longCases:0,carried:0,
    interiorHits:0,returnHits:0,witnesses:0,refusals:0}
  const fingerprints = new Set()
  for (const i of indices(64)) {
    const m = generate(random)
    fingerprints.add(m.rom.join(","))
    const start = [{...m.guard,ram:m.ram.slice()}]
    const atReturn = i%2 === 0
    const event = watch(m,random,atReturn)
    const board = {rom:m.rom,watches:[],publish:0n}
    const initial = structuredClone({start,board,event})
    const silent = F.infer([board],[],start)
    const observed = F.infer([event.board],[],start)
    checkRows(m,random,silent,observed,event,stats)
    checkLong(m,random,board,silent,start,stats)
    checkWatch(m,event,observed,start,atReturn,stats)
    checkRefusal(m,start,stats)
    assert.deepEqual({start,board,event},initial)
    stats.draws++
  }
  assert.equal(fingerprints.size,64)
  return stats
}

assert.equal(process.argv.length,3)
assert.ok(process.argv[2].length)
console.log(JSON.stringify(campaign(process.argv[2])))
