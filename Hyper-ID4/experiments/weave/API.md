# Weave SDK

[Overview](README.md) · [Exactness proof](Proof.md) · [Pulse Scope](app/Weave.html) · [Parent SDK](../confluence/API.md)

## Use the first common return

Run the example under Node 24 from this directory. The [program generator](tests/span.js) supplies a six-stage board with three low counter digits. A bit in the edited start shifts out four low overflows later. Its earlier delivery remains in the returned counts.

```js
const {compile}=require("./web/weave.js");
const {program}=require("./tests/span.js");
const {devices,wires,seed}=program(3);
const p=compile(devices,wires,"weave",{roots:8,slots:64});
const first=[seed(0,0)],edited=[seed(1,0)];
const n=10n**60n;
const a=p.measureBig(first,n);
const b=p.measureBig(edited,n);
const link=p.info().join;
console.log(link.kind,link.source.rounds,b.work.hops);
const assert=require("node:assert/strict");
assert.deepEqual(a.states,b.states);
assert.deepEqual(b.counts,a.counts.map((x,i)=>x-link.donor.counts[i]+link.source.counts[i]));
const c=p.runBig(edited,link.source.clocks);
assert.deepEqual(c.states,[link.state]);
console.log(c.work.shared,p.run(first,30).work.restored);
```

Expect `interior 16384n 1` and `false true`. At the exact matching deadline the edited input can still use its own private prefix. The later evaluation of the first input reports a restoration. Run `make example` for a reproducible check.

## Board and requests

Import `compile` and `Refusal` from [web/weave.js](web/weave.js). Use `compile(devices,wires,policy="auto",options={})`. Compilation snapshots the [device descriptors, watch definitions and wires](../context/API.md). Create a new plan for each change of ROM, predicates or wiring. A forced Weave plan takes one device and up to 512 self-directed wires. Supply its state as a one-element array. The PC is a byte, regs packs four nibbles with R0 low, flags packs Z, C, N and V from low to high, and ram is an ordinary array of sixteen nibbles. Each call starts fresh counters at the specified state. Responses and inspection data are safe to edit.

| Policy | Behavior |
| --- | --- |
| weave | Require Weave. A failed proof or exhausted graph throws Refusal. |
| compiled | Attempt Weave and delegate to the Context automatic stack if it refuses. |
| auto | The inherited predictor may choose dense execution for short ordinary calls. A proven single-vector program may use the direct rank method. Wide calls bypass price prediction. |
| confluence, quotient, context, rank, dense, feedback | Use the corresponding older implementation and its option contract. |

| Option | Default | Accepted range and effect |
| --- | ---: | --- |
| roots | 8 | 1 to 64 independent starting inputs per bank, including those with links |
| slots | 4096 | 1 to 8192 per bank, one per root plus one per extension |
| share | true | Boolean. False retains independent starts and disables cross-root sharing. |
| interior | true | Boolean. False limits discovery to exact stored anchors. |
| uses | 0 | Predicted number of ordinary calls, a nonnegative safe integer. Zero means unknown. |

Options apply when constructing a plan. Inspect the actual route in work.mode. A fallback can have a different result schema or also refuse the supplied horizon. For Confluence and other forced parent policies use their own exported error classes.

| Method | Argument |
| --- | --- |
| run(states,t) | Safe integer clock target through 2^48 |
| measure(states,n) | Safe integer target through 2^40 complete positive returns |
| runBig(states,t) | Nonnegative BigInt clock target |
| measureBig(states,n) | Nonnegative BigInt return target |

The lower bound on ordinary targets is zero. A positive return reaches the certified entry residue again after at least one instruction. The result gives states, elapsed, ordered counts, BigInt hit masks in hits and work. Publication includes all deliveries at the stopping clock, including a hit exactly on the requested deadline. The caller may edit the returned state and begin a new request. A changed entry PC or upper register can require a new specialization. A different cut may fail structural certification. The interactive demo places host input at complete returns.

## Read a query receipt

For Weave the fields elapsed, each count, work.rounds, work.partial, work.steps, work.folded, work.skips and work.reusedClocks use the target's numeric type. Lookups, sizes and extension counts use Number. Steps counts scalar ticks. Folded counts summarized ticks. They add up to elapsed.

| Field in work | Meaning |
| --- | --- |
| joined | This query established a link, possibly by extending beyond the deadline. |
| interior | The current root's link came from pre-event search. This includes an immediate match at zero source returns. |
| shared | The endpoint used a link. A query at the exact meeting point stays local. |
| restored | A previously served starting state was used again after a different Weave start. |
| depth, hops | Available link depth and links traversed for this request. A short query can stop partway down a chain. |
| reusedClocks | Actual guest clocks after the first crossed link, counted once across the entire chain. This includes any final scalar remainder. |
| built, intervals | New private extensions on this request and current private extension count. |
| evicted, retained | Roots evicted during this request from its active bank, and occupied slots in that bank. |
| searches, probes, comparisons | Interior equality comparisons, final stream clock inversion comparisons and local index search comparisons respectively. |
| skips | Complete laps after the effective cycle origin. |
| tail | Null when open, otherwise cycle, independent or public. Links inherit the donor's terminal type. |

## Inspection and lifetimes

`p.certificate(states)` and `p.diagram(states)` expose the [structural proof and stage actions](../quotient/API.md). Inspecting a proof can warm or replace a bank. `p.info()` reports the last inspected specialization and its selected root. An unused specialization may have no graph yet. Root identifiers are local to one bank lifetime. The graph array is ordered from least recently requested to most recent. Each entry gives id, parent (the donor id or null), depth, pins (direct dependents), slots and tail. The join, when present, includes donor id, kind, common state, and the source and donor prefix vectors in BigInt clocks, rounds and counts. The cycle gives the effective start in rounds, its clock coordinate, and lap lengths in rounds and clocks. Shorter fundamental periods may exist.

The two specialization banks use the full starting PC and upper three registers as keys, with insertion-order replacement. Live counts occupied slots across both. Within a bank the oldest eligible unpinned root is evicted as needed. A linked path may donate retained private points and complete spans. A current open path cannot donate. Unsealed routes can discover new matches at their current frontier as they extend. A stored path can answer earlier deadlines.

Each private route can extend up to 4,096 times with at most 1,048,576 extension-wire pairs. The effective per-bank capacity also limits slot-wire pairs to 2,097,152. Even the initial state needs a slot. The parent bounds of 4,096 proof rows, 4,096 decisions, 524,288 row-wire pairs and 256 clocks per return remain. The [proof](Proof.md) distinguishes retained graph limits from process memory. The [benchmark](bench/README.md) includes measured heap and timing costs.
