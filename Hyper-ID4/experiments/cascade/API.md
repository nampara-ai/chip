# Cascade SDK

[Engine](web/cascade.js) · [Descriptor format](../dispatch/Portable.md) · [Mathematical contract](Proof.md) · [Native API](native/README.md) · [Offline viewer](app/Cascade.html)

## First program

Use Node 24 in this directory. In browsers, load Dispatch, Projection, Weighted prices, Weighted and Cascade in that order as classic scripts. The compiler uses standard integer Number values for the ordinary interface and BigInt for exact large requests.

```js
const {compile}=require("./web/cascade.js");
const devices=[{rom:[0xb0,0x11,0xc0,0xfd],watches:[],publish:0n}];
const states=[{pc:0,regs:16,flags:0,ram:Array(16).fill(0)}];
const p=compile(devices,[]);
const a=p.measure(states,16);
const b=p.runBig(states,10n**100n+3n);
const cycle=p.orbit(states);
console.log(a.elapsed,b.states[0].pc,b.states[0].ram[0],cycle.period);
```

Expected output is 64, 3, 1 and 16n. The ROM loads RAM zero, adds R1, stores the new digit and returns. The wide query stops just after a store. The PC identifies the next instruction.

## Compile and reuse

Use compile(devices, wires, policy, options). The default policy auto and the explicit cascade policy both attempt certification and use frozen Weighted on refusal for ordinary requests. The current release makes an eligibility decision at first use. It has no learned latency selector for this new path. Other policy names pass the normalized descriptors through to the [earlier API](../weighted/API.md). The additional Cascade methods apply to the auto and cascade entry points.

Use ordered arrays and stable data records. Compilation snapshots fields by their architectural names, including non-enumerable or inherited values. The validation and execution engines share the snapshot. Rebuild after editing a ROM, watch or wire. Set publication and trigger masks with BigInt. Each state has integer pc, packed regs with R0 least significant, flags in Z C N V bit order and sixteen integer RAM nibbles. Calls do not mutate the input. Supply a previous return's states to resume. Every call has a new budget and wire counters.

Specialization is lazy. A plan retains four entry-PC and upper-register configurations, including refusals. Changing R1, R2, R3 or PC can trigger another proof. The tables accept arbitrary RAM values and incoming R0 and flags by construction. The cache stores the local functional graphs and at most sixteen seed summaries per stage. It reconstructs answers from the supplied input on each invocation.

## Queries

| Call | Input and result |
| --- | --- |
| run(states, clocks) | Exact deadline through 2^48 shared clocks within the single-device domain. Stop earlier at the first public observation. |
| measure(states, rounds) | Cost and state of up to 2^40 first returns. Include the instruction of any earlier public hit. |
| runBig(states, clocks) | Nonnegative BigInt clock target. The certified path uses arbitrary-precision integer arithmetic. |
| measureBig(states, rounds) | Nonnegative BigInt completed-return target, subject to public stop. |
| certificate(states) | Copy of the inferred chain plus entry PC, upper registers, phase mask and minimum and maximum return costs. |
| bounds(states) | Integer scale degree, scaled rate, low and high residual bounds, bracket width bound, firstPublicRound, and local tail, period, event and clock summaries. |
| orbit(states) | Quiet eventual RAM period, PC factor, full period, earliest prefix, charges and per-wire event totals for a full period. If publication is reachable, report just firstPublicRound. |
| info() | Recent refusal reason, attempted builds, cache reuses and resident banks, stage count and path length extrema when available. |

Wide queries and proof operations require eligibility. They throw Cascade.Refusal on unsupported descriptors or entry states. Malformed input can separately raise TypeError or RangeError. The ordinary fallback inherits the earlier device-count-dependent bound and 256-clock cut behavior. A long fallback may be expensive. Use certificate before a long request when runtime predictability matters.

A response contains states, elapsed, hits, counts and work. In wide mode elapsed and counts are BigInts. State fields remain ordinary small integers and public masks remain BigInts. Serialize them explicitly for JSON. The last shared clock includes post-instruction observations and simultaneous deliveries in initial wire order within each mode. Inspect hits even when elapsed equals the requested budget.

### Work accounting

On a certified query, work.mode is cascade and work.stages gives the discovered width. There are sixteen proof rows per stage. work.probes counts cumulative-cost evaluations during inversion. work.bracket is the integer difference between upper and lower candidates after publication clipping. A clock search has bracket + 1 candidates. A direct round request bypasses inversion.

work.rounds counts completed returns. work.partial counts instructions consumed in the currently unfinished traversal. work.steps counts actual instruction steps taken in the suffix, including a public hit at a return boundary where partial is zero. work.folded counts clocks accounted for analytically. The sum of steps and folded equals elapsed. The legacy compiled field is zero. None of these represent host instructions or time spent preparing tables. In wide mode rounds, partial, steps, folded, compiled and bracket are BigInts. Probes, stages and rows are ordinary integers.

### Certificate rows

Each stage has an absolute reference PC, its RAM digit and a row for every input digit. The row gives next, more, cost, reg, flags, keep, counts, hit, delta and exit. Reg is the output R0, and final flags equal the incoming flags AND keep, then OR flags. More indicates continuation into the successor. Delta is the full PC displacement modulo 256. Exit gives the end PC in the reference placement. Hit records the presence of publication during hypothetical uninterrupted execution. Never commit an entire row containing a public stop. The engine locates the earliest such round and replays only the required instructions.

## Eligibility and limitations

The fast path supports one device, at most 512 wires, and a chain of distinct RAM owners with one continuation destination per stage. It accepts sequences of operations, conditional paths, multiple writes, no store, non-bijective transforms, variable lengths, local simultaneous deliveries and count-only signals. Entry discovery follows a restricted deterministic prefix to its first RAM load. Every accepted stage returns its parameter registers to their entry values. The proof disallows control and events dependent on unknown scratch values. A different digit load begins the next stage. All continuing cases must agree on its PC residue. A return must take at most 256 clocks under a conservative structural bound. Cross-stage state writes, some otherwise safe branch shapes and general feedback graphs can fail discovery. The caller can inspect info().reason after an ordinary request.

The [C17 engine](native/cascade.h) has a smaller, separately verified domain and fixed size limits. It uses binary lifting and a scalar tail. Its native queries and the portable deadline bound have different algorithms and timing scopes.
