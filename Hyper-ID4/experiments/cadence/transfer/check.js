"use strict"

const assert = require("node:assert/strict")
const {createHash} = require("node:crypto")
const Foundry = require("../../foundry/web/factory.js")
const Cadence = require("../web/cadence.js")

const seed = process.argv[2]
assert(seed && process.argv.length === 3, "usage: node transfer/check.js SEED")
const receipt = createHash("sha256")
const encode = x => JSON.stringify(x, (_, v) => typeof v === "bigint" ? v + "n" : v)
const record = x => receipt.update(encode(x) + "\n")
let count = 0, calls = 0n, clocks = 0n, edits = 0, draws = 0
const hits = {full:0, shipped:0, blocked:0, miss:0}
const draw = n => createHash("sha256").update(encode([seed, draws++])).digest().readUInt32LE() % n
const pick = xs => xs[draw(xs.length)]
const range = n => Array.from({length:n}, (_, i) => i)
const ordered = xs => [...xs].sort((a,b) => a-b)
const capacities = [1,2,15,16,17,255,256,257,4095,4096,4097,65535]
const observable = x => ({state:x.state, hit:x.hit})
const cost = x => ({calls:x.work.calls, clocks:x.work.clocks})
const total = 32

function scenario(index) {
  const period = 29 + draw(30)
  const lead = 12 + draw(period - 12)
  const origin = (1n << BigInt([54,97,513,4080][index % 4])) + BigInt(draw(1000000000))
  const bell = origin + BigInt(lead)
  const due = (p,t=bell) => ({period:p, phase:Number((BigInt(p)-t%BigInt(p))%BigInt(p))})
  const slots = range(index % 8 === 0 ? 16 : 6 + draw(5))
  const bag = [...slots]
  const pull = () => bag.splice(draw(bag.length),1)[0]
  const [replace, first, second, jam, closed] = range(5).map(pull)
  const lanes = slots.map(() => ({...due(2+draw(11),bell+BigInt(draw(9))), capacity:65535}))
  const edge = [16,256,4096][index % 3]
  lanes[replace] = {...due(period), capacity:edge}
  for (const lane of [first, second, jam, closed]) {
    lanes[lane] = {...due(period + 1 + draw(19)), capacity:pick(capacities)}
  }
  const gate = {...due(period), lanes}
  const pulse = 2 + draw(6)
  const feeder = {...due(pulse), lanes:range(2+draw(3)).map(() => ({
    ...due(pick([1,pulse,pulse*2,pulse+1])), capacity:pick(capacities)
  }))}
  const slow = {...due(1000000000), lanes:range(1+draw(4)).map(() => ({
    ...due(1000000000-draw(50)), capacity:pick(capacities)
  }))}
  const spec = draw(2) ? [feeder,slow] : [slow,feeder]
  const cell = index % 3
  spec.splice(cell,0,gate)
  const ref = Foundry.create(structuredClone(spec))
  const test = Cadence.create(structuredClone(spec))
  const start = structuredClone(ref.initial())
  assert.deepStrictEqual(test.initial(),start)
  start.t = origin
  for (const [i,c] of start.cells.entries()) {
    c.bus = draw(16)
    c.idle = origin / 8n
    c.turn = draw(c.q.length)
    for (const [j,lane] of spec[i].lanes.entries()) {
      c.shipped[j] = origin / 16n + BigInt(draw(13))
      c.blocked[j] = origin / 32n + BigInt(draw(37))
      c.q[j] = i === cell ? pick([14,254,4094]) : pick([0,lane.capacity,lane.capacity-1])
    }
  }
  const dock = start.cells[cell]
  dock.turn = replace
  for (const j of [replace,jam]) dock.q[j] = lanes[j].capacity
  for (const j of [first,second,closed]) dock.q[j] = lanes[j].capacity-1
  record([spec,start])
  function edit(s,enabled,lane) {
    const change = lane === undefined ? {cell,enabled} : {cell,enabled,lane}
    const before = structuredClone(s)
    const expected = ref.edit(structuredClone(s),change)
    const got = test.edit(s,change)
    assert.deepStrictEqual(s,before,"edit changed input")
    assert.deepStrictEqual(got,expected)
    edits++
    record([change,expected])
    return got
  }
  function run(label,s,dt,event,at,which,config=spec,oracle=ref,compiler=test) {
    const watch = event ? {cell,event} : undefined
    const delta = BigInt(dt)
    const before = structuredClone(s)
    try {
      const truth = oracle.direct(structuredClone(s),delta,watch)
      const scalar = oracle.scalar(structuredClone(s),delta,watch)
      assert.deepStrictEqual(observable(truth),observable(scalar))
      assert.equal(BigInt(truth.work.steps),truth.work.clocks)
      const got = compiler.advance(s,delta,watch)
      assert.deepStrictEqual(s,before,"advance changed input")
      assert.deepStrictEqual(observable(got),observable(truth))
      assert.deepStrictEqual(cost(got),cost(truth))
      assert.equal(got.state.t,at ?? s.t+delta)
      if (which) {
        assert.deepStrictEqual(got.hit,{t:at,cell,event,lanes:ordered(which)})
      } else {
        assert.equal(got.hit,null)
      }
      hits[got.hit?.event ?? "miss"]++
      calls += got.work.calls
      clocks += got.work.clocks
      count++
      record([label,delta,watch,observable(got),cost(got)])
      return got
    } catch (error) {
      console.error(encode({label,delta,watch,before,config}))
      throw error
    }
  }
  const armed = edit(start,false,closed)
  run("zero",armed,0,"full")
  const prior = run("before",armed,lead-1,"blocked").state
  const full = run("arrival",armed,lead+period,"full",bell,[first,second])
  const jammed = run("overflow",armed,lead,"blocked",bell,[jam])
  const sent = run("departure",armed,lead+1,"shipped",bell,[replace])
  for (const other of [jammed,sent]) {
    assert.deepStrictEqual(other.state,full.state)
    assert.deepStrictEqual(cost(other),cost(full))
  }
  const opened = edit(prior,true,closed)
  run("reopen",opened,period,"full",bell,[first,second,closed])
  const paused = edit(opened,false)
  const stopped = run("pause",paused,period,"blocked",bell,[jam,replace])
  const wait = run("wait",stopped.state,period-1,"shipped")
  const resume = edit(edit(wait.state,false,replace),true)
  const release = run("restart",resume,period+1,"shipped",bell+BigInt(period),[replace])
  assert.equal(release.state.cells[cell].q[replace],edge-1)
  const restored = edit(release.state,true,replace)
  const span = period*5+draw(period)
  const cut = 1+draw(span-1)
  const all = run("uninterrupted",restored,span)
  const a = run("head",restored,cut)
  const b = run("tail",a.state,span-cut)
  assert.deepStrictEqual(all.state,b.state)
  assert.equal(all.work.calls,a.work.calls+b.work.calls)
  assert.equal(all.work.clocks,a.work.clocks+b.work.clocks)
  const offset = origin - origin % 1000000000n
  const shifted = structuredClone(spec)
  for (const station of shifted) {
    for (const clock of [station,...station.lanes]) {
      clock.phase = Number((BigInt(clock.phase)+offset)%BigInt(clock.period))
    }
  }
  const local = structuredClone(armed)
  local.t -= offset
  record([shifted,local])
  const replay = run("local clock",local,lead+period,"full",bell-offset,[first,second],
    shifted,Foundry.create(structuredClone(shifted)),Cadence.create(structuredClone(shifted)))
  assert.deepStrictEqual(replay.state.cells,full.state.cells)
  assert.deepStrictEqual(cost(replay),cost(full))
}

for (const i of range(total)) {
  try {
    scenario(i)
  } catch (error) {
    console.error(encode({seed,scenario:i}))
    throw error
  }
}
console.log(encode({seed,configurations:total,shifted:total,queries:count,edits,hits,calls,clocks,sha256:receipt.digest("hex")}))
