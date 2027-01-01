# Steward SDK

[Proof and limits](Proof.md) · [Input format](../context/API.md) · [Weave API](../weave/API.md) · [Source](web/steward.js)

## Minimal example

Run with Node 24 in this directory. The program builder supplies a certified feedback loop. An edit to an unused RAM cell survives a distant query. A single return runs directly.

```js
const assert=require("node:assert/strict");
const {compile}=require("./web/steward.js");
const {program}=require("../weave/tests/span.js");
const {devices,wires,seed}=program(2);
const plan=compile(devices,wires);
const s=seed(1,0);
const n=10n**100n+29n;
const first=plan.measureBig([s],n);
const cell=plan.certificate([s]).passive.at(-1);
s.ram[cell]=13;
const second=plan.measureBig([s],n);
assert.equal(first.elapsed,second.elapsed);
assert.deepEqual(first.counts,second.counts);
assert.equal(second.states[0].ram[cell],13);
assert.equal(first.states[0].ram[cell],0);
const short=plan.measure(second.states,1);
console.log(first.work.admission,second.work.admission,second.work.built,short.work.mode);
```

Expect `admit resident 0 dense`. Run `make example` to check the example.

## Compile and call

Import `compile` and `Refusal` from [web/steward.js](web/steward.js). The call `compile(devices,wires,policy="auto",options={})` snapshots the existing [Hyper-ID4 device, predicate and wire descriptors](../context/API.md). Use fresh plans on descriptor edits. Steward handles one device with up to 512 self-wires. A state contains byte pc, packed 16-bit regs with R0 low, four flags with Z low followed by C, N and V, and ram, a sixteen-element array of nibbles. Pass a one-element array of states. Returned states can be edited freely.

| Policy | Behavior |
| --- | --- |
| auto | Choose direct execution or a certified graph. Delegate a structural refusal to the older Context automatic stack. |
| steward | Require graph evaluation, including for short targets. Throw Refusal on failed certification or a path construction limit. |
| compiled | Request a graph and permit Context fallback. |
| scalar | Execute the one-device direct loop. Keep requests within practical scalar bounds. |
| weave, confluence, dense, rank and earlier policies | Delegate through the [Weave entry point](../weave/web/weave.js). The inherited options and exceptions apply. |

Use run(states,t) for a nonnegative safe integer clock budget up to 2^48, measure(states,n) for at most 2^40 positive returns. The runBig and measureBig variants accept nonnegative BigInt targets. Forced scalar accepts BigInt within ordinary limits. A return reaches the entry PC modulo the program period after at least one tick. A public observation stops the request, with every same-tick delivery included. A scalar return request that fails to reach the entry within 256 ticks can report work.cuts equal to one. Treat that response as a prefix. A complete certified return is bounded by 256. Read work.mode and work.stewardRefusal on fallback. Parent routes have their own receipt schemas and supported horizons.

| Option | Default | Meaning |
| --- | --- | --- |
| roots | 8 | 1 through 64 retained starting states per bank |
| slots | 4096 | 1 through 8192 retained slots per bank, subject to the wire bound in the proof |
| uses | 0 | Safe integer number of planned calls including the first. Zero uses accumulated evidence. |
| project | true | Normalize proven passive RAM digits, then lift the result to the caller's state. |
| adaptive | true | Score admission and replacement, back off failed searches, and use terminal pre-event matches. False uses oldest eligible eviction and Weave's full interior search. This switch leaves scalar selection independent. |
| share | true | Permit different normalized starts to borrow sealed paths. False still allows reuse of the same start. |
| interior | true | Allow pre-event comparisons. False restricts matches to ordinary anchors. |

The configured root and slot limits apply to persisted histories. Construction may use one temporary route. If a candidate costs too much to retain, the request can still succeed. See [scratch and BigInt costs](Proof.md).

## Inspection

Read states, elapsed, ordered counts, public masks in hits and the work receipt. The elapsed and count fields use the numeric type of the target. Masks always use BigInt. Scalar steps plus folded clocks equal elapsed. The [Weave work fields](../weave/API.md) for rounds, partial, hops, shared, tail, built, restored, intervals, probes and reusedClocks have their usual meanings. Built counts work on temporary routes too. Searches counts interior comparisons. Lookups counts complete anchor tests. Retained gives occupied slots in the requested specialization. Evicted counts discarded previously resident paths in that bank during a graph call. Removal of a whole bank is separate.

The admission field records dense, admit, resident or bypass. Projected indicates that the engine normalized passive digits even when they already held zero. Search reports off, anchor or interior for the attempt. Selection explains direct and compiled decisions. A rent or amortized decision includes historical credit and predicted marginal and fixed costs in units of scalar ticks. The uses estimate and the price model affect route choice. The model is frozen for reproducibility.

Use certificate(states) or diagram(states) to inspect the proof and its passive list. Inspection can populate or replace a bank. The two banks use the full entry PC and upper registers, with insertion-order replacement. The plan's info() includes builds, reuses, requests, the latest selection, and live slots across banks. Its graph describes the last inspected or used graph specialization, ordered from least to most recently requested. Graph node IDs are bank-local. Frequency counts requests in the last four times roots graph calls, including rejected admissions. Scans, hits, disabled and bypassed count donor scans, successful scans, deferred searches and bypasses. After a bypass, id and join are null. A dense call leaves the graph unchanged. The join state is the canonical representative. Apply the original passive values before comparing it to a caller's concrete state.

The [price calibration](train/Protocol.md) can be repeated on another host with `make calibrate CPU=N`. New readings and generated prices go to the build directory. Frozen measurements continue to use the published table.
