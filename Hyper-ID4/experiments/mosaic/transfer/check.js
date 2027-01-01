'use strict'

const assert = require('node:assert/strict')
const {createHash} = require('node:crypto')
const M = require('../web/mosaic.js')

const args = process.argv.slice(2)
if (args[0] === '--seed') args.shift()
if (args.length !== 1 || !args[0]) throw new Error('Usage: node transfer/check.js --seed WORD')
const seed = args[0]
const graphs = createHash('sha256')
const results = createHash('sha256')
const totals = {graphs:0, stations:0, wires:0, direct:0, optimized:0, products:0, hits:0, misses:0, branches:0, edits:0, histories:0, longRuns:0}
const encode = x => JSON.stringify(x, (_, n) => typeof n === 'bigint' ? n.toString() + 'n' : n)
const record = x => results.update(encode(x) + '\n')
const pulse = node => ({node, event:'pulse'})
const jump = value => ({op:'goto', value})
const write = (op, digit, value) => ({op, digit, value})
const list = (n, fn) => Array.from({length:n}, (_, i) => fn(i))

function draw(index) {
  let block = Buffer.alloc(0)
  let nonce = 0
  function random(n) {
    for (;;) {
      if (!block.length) block = createHash('sha256').update(encode([seed,index,nonce++])).digest()
      const byte = block[0]
      block = block.subarray(1)
      if (byte < 256 - 256 % n) return byte % n
    }
  }
  function shuffle(items) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = random(i + 1)
      const tmp = items[i]
      items[i] = items[j]
      items[j] = tmp
    }
    return items
  }
  const size = 3 + random(4)
  const divisor = 2 + random(3)
  const ids = shuffle(list(size + 1, i => i))
  const dock = ids.pop()
  const nodes = Array(size + 1)
  const wires = []
  const addWire = (from, to, action, every = 1, phase = 0) =>
    wires.push({from, to, event:'pulse', every, phase, action})
  const row = (delay, next, emit, inc = 0) => ({
    delay, next, emit, matrix:[
      [random(16),random(16),0,random(16)],
      [random(16),random(16),0,random(16)],
      [0,0,1,inc]
    ]
  })
  const fee = 1 + random(15)
  nodes[dock] = {kind:'machine',width:3,rows:[row(1,0,true,fee)]}
  let lap = 0n
  const offsets = []
  ids.forEach((id, i) => {
    const a = 1 + random(4)
    const b = 1 + random(5)
    nodes[id] = {kind:'machine',width:3,rows:[row(1,0,false),row(a,2,false),row(b,0,true)]}
    lap += BigInt(a + b)
    offsets.push(lap)
    addWire(id, ids[(i + 1) % size], jump(1))
    addWire(id, dock, write('set',0,random(16)))
    addWire(id, dock, write('add',2,1 + random(15)), divisor, random(divisor))
    addWire(dock, id, write('add',random(2),1 + random(15)), divisor, random(divisor))
  })
  addWire(dock, dock, write('add',0,1 + random(15)))
  shuffle(wires)
  const edge = random(size)
  const fork = offsets[edge] + lap * BigInt(1 + random(3))
  const span = lap * 3n + BigInt(random(8))
  const graph = {nodes,wires}
  return {graph,ids,dock,divisor,fee,lap,offsets,edge,fork,span}
}

function command(part, action) {
  if (action.op === 'goto') {
    part.q = action.value
    part.age = 0
  } else {
    const j = action.digit
    part.x[j] = action.op === 'set' ? action.value : (part.x[j] + action.value) % 16
  }
}

function amended(s, node, action) {
  const copy = structuredClone(s)
  command(copy.parts[node], action)
  return copy
}

function literal(g, s, dt, watch) {
  const state = structuredClone(s)
  const {nodes, wires} = g.graph
  const end = state.t + dt
  while (state.t < end) {
    state.t++
    const marks = new Set()
    for (const [i,p] of state.parts.entries()) {
      const row = nodes[i].rows[p.q]
      if (++p.age < row.delay) continue
      p.age = 0
      p.q = row.next
      p.rounds++
      const input = p.x.concat(1)
      p.x = row.matrix.map(coeff => coeff.reduce((sum,c,j) => sum + c * input[j],0) % 16)
      if (row.emit) {
        p.pulses++
        marks.add(i)
      }
    }
    for (const [i,w] of wires.entries()) {
      if (!marks.has(w.from)) continue
      const ordinal = state.parts[w.from].pulses
      if ((ordinal + BigInt(w.phase)) % BigInt(w.every)) continue
      state.counts[i]++
      command(state.parts[w.to], w.action)
    }
    assert.equal(g.ids.filter(i => state.parts[i].q !== 0).length, 1)
    if (watch && marks.has(watch.node)) return {state,hit:{...watch,t:state.t,lanes:[]}}
  }
  return {state,hit:null}
}

function audit(g, state, regular) {
  const {t,parts,counts} = state
  const {ids,dock,lap,offsets,fee,graph} = g
  assert.equal(parts[dock].pulses,t)
  assert.equal(parts[dock].rounds,t)
  assert.equal(ids.filter(i => parts[i].q !== 0).length,1)
  if (regular) {
    for (const [j,id] of ids.entries()) {
      assert.equal(parts[id].pulses,t / lap + BigInt(t % lap >= offsets[j]))
    }
  }
  let balance = BigInt(fee) * t
  for (const [j,w] of graph.wires.entries()) {
    const due = (parts[w.from].pulses + BigInt(w.phase)) / BigInt(w.every)
    assert.equal(counts[j],due)
    if (w.to === dock && w.action.digit === 2) balance += due * BigInt(w.action.value)
  }
  assert.equal(parts[dock].x[2],Number(balance % 16n))
}

function test(g) {
  const {ids,graph,dock,edge,offsets,fork,lap,divisor,span} = g
  const p = M.compile(graph)
  const history = p.history()
  function edit(h,s,t,node,action) {
    assert.equal(s.t,t)
    const expected = amended(s,node,action)
    const actual = p.edit(s,node,action)
    assert.deepEqual(actual,expected)
    h.edit(t,node,action)
    totals.edits++
    return expected
  }
  const reset = {
    t:0n, calls:0n, clocks:0n,
    counts:graph.wires.map(() => 0n),
    parts:graph.nodes.map(() => ({q:0,age:0,x:[0,0,0],rounds:0n,pulses:0n}))
  }
  assert.deepEqual(p.initial(),reset)
  const start = edit(history,reset,0n,ids[0],jump(1))
  const product = p.product(start,{attempts:256})
  function compare(s,dt,watch,regular = true) {
    const expected = literal(g,s,dt,watch)
    const before = structuredClone(s)
    for (const [key,run] of [
      ['direct',() => p.direct(s,dt,watch)],
      ['optimized',() => p.advance(s,dt,watch)],
      ['products',() => product.advance(s,dt,watch)]
    ]) {
      const {state,hit} = run()
      assert.deepEqual({state,hit},expected)
      assert.deepEqual(s,before)
      totals[key]++
    }
    if (watch) totals[expected.hit ? 'hits' : 'misses']++
    audit(g,expected.state,regular)
    record(expected)
    return expected
  }
  function snapshot(h,t,expected) {
    assert.deepEqual(h.at(t),expected)
    for (const i of [dock,ids[edge]]) assert.deepEqual(h.local(i,t),expected.parts[i])
    totals.histories++
  }
  function observe(h,a,b,watch,expected) {
    const {state,hit} = h.observe(a,b,watch)
    assert.deepEqual({state,hit},expected)
    totals.histories++
  }
  const watch = pulse(ids[edge])
  compare(start,offsets[edge] - 1n,watch)
  compare(start,offsets[edge],watch)
  const pre = compare(start,fork - 1n).state
  const tied = compare(pre,span,watch)
  assert.equal(tied.hit.t,fork)
  history.checkpoint(fork - 1n)
  const root = edit(history,tied.state,fork,dock,write('add',0,1))
  snapshot(history,fork,root)
  observe(history,pre.t,fork,watch,tied)
  const next = ids[(edge + 1) % ids.length]
  const branch = history.fork(fork)
  totals.branches++
  const fast = edit(branch,root,fork,next,jump(2))
  const changed = edit(branch,fast,fork,dock,write('add',1,7))
  const a = compare(root,span,pulse(next))
  const b = compare(changed,span,pulse(next),false)
  assert.equal(a.hit.t - b.hit.t,BigInt(graph.nodes[next].rows[1].delay))
  observe(history,fork,fork + span,pulse(next),a)
  observe(branch,fork,fork + span,pulse(next),b)
  observe(branch,pre.t,fork,pulse(next),{state:changed,hit:null})
  const base = compare(root,span).state
  const altered = compare(changed,span,undefined,false).state
  snapshot(branch,fork + span,altered)
  snapshot(history,fork + span,base)
  snapshot(history,fork,root)
  const cut = lap * BigInt(divisor) * ((1n << 192n) + 17n)
  const prefix = product.advance(start,cut).state
  audit(g,prefix,true)
  const tail = compare(prefix,span).state
  const whole = product.advance(start,cut + span)
  assert.equal(whole.hit,null)
  assert.deepEqual(whole.state,tail)
  totals.products += 2
  totals.longRuns++
  totals.graphs++
  totals.stations += ids.length
  totals.wires += graph.wires.length
}

for (let i = 0; i < 48; i++) {
  const g = draw(i)
  graphs.update(encode(g) + '\n')
  try {
    test(g)
  } catch (error) {
    console.error(encode({seed,index:i,draw:g}))
    throw error
  }
}
console.log(encode({seed,...totals,graphSHA256:graphs.digest('hex'),resultSHA256:results.digest('hex')}))
