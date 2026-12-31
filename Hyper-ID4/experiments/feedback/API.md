# Feedback SDK

[Engine](web/feedback.js) · [Digital contract and proof](Proof.md) · [Device and wire schema](../dispatch/Portable.md) · [Earlier wide methods](../cascade/API.md)

## Ten-byte example

Use Node 24 in this directory. Two RAM digits live in one group. The first digit advances by R1. A zero result lets the second digit advance by R2 and write its new value into both cells. The return ladder then restores the entry PC.

```js
const {compile}=require("./web/feedback.js");
const d=[{rom:[0xb0,0x11,0xc0,0xd2,0xfc,0xb1,0x12,0xc1,0xc0,0xfb],publish:0n,watches:[]}];
const s=[{pc:0,regs:0x210,flags:0,ram:Array(16).fill(0)}];
const p=compile(d,[]);
const r=p.runBig(s,10n**100n+3n);
console.log(p.certificate(s).method,p.orbit(s).ramPeriod,r.work.partial,r.states[0].pc);
```

Expected output is `groups 72n 3n 3`. This period belongs to this example and its parameters. The equivalent browser entry point is `Feedback.compile`. Load Dispatch, Projection, Weighted costs, Weighted, Cascade and Feedback as classic scripts in that order. The [bundler](app/build.js) provides an example.

## Construction

Use `compile(devices, wires, policy, options)`. The default policy is `auto`. Explicit `feedback` uses the same eligibility rules. Other policies go to Cascade and its earlier engines. Use stable records and ordinary dense arrays. Device ROMs contain one to 256 instruction bytes, with zero padding. Watch bits, trigger masks and publication masks are BigInts. Inputs are snapshotted at compilation. Rebuild on a ROM, watch or wiring change.

Supply states as an array. The accelerated methods take one device with at most 512 wires. Each state contains pc (byte), regs (R0 through R3 packed from the least significant nibble), flags (zero, carry, sign, overflow from bit zero) and ram (sixteen integer digits in physical address order). R0, flags and RAM may change between requests. Two cached proof contexts cover entry PC and R1 through R3, including declined configurations. A third distinct context replaces the oldest. Ordinary fallback retains the parent engine's own resource limits. Input states remain caller-owned.

At first use, Feedback asks Cascade whether its existing proof covers the program. If so the query goes through that path. Otherwise the new compiler tries synchronized handoffs for chains longer than three stages. It can then build joint groups of one to three RAM digits when required. The latter caps the total number of row-by-wire entries at 1,048,576. Parameters must be restored on every accepted cut. The whole round must fit a conservative 256-clock bound. The selection is structural. It has no timing predictor for these new methods.

## Interface

| Call | Meaning |
| --- | --- |
| `run(states,t)` | Up to 2⁴⁸ shared clocks on a single device. A public event may stop earlier. |
| `measure(states,n)` | Up to 2⁴⁰ completed first returns, through any earlier public stop. |
| `runBig(states,t)` | A nonnegative BigInt clock deadline on a certified path. |
| `measureBig(states,n)` | A nonnegative BigInt round target on a certified path. |
| `certificate(states)` | Detached copy of the table proof, including the chosen method. |
| `bounds(states)` | Rate, scale, lower and upper deviations, first public round and structural details. |
| `orbit(states)` | Steady RAM and full periods, PC factor, earliest full prefix, clock costs and counts. A reachable publication yields its round and method. |
| `info()` | Last proof context, builds, reuses, bank count and possible refusal. |

Unsupported ordinary calls delegate to the frozen engine and may take time proportional to the budget. Check eligibility first for long workloads. Wide calls and proof operations require a certificate. Catch `Feedback.Refusal` for failed proofs. Invalid inputs can throw TypeError or RangeError. Multi-device calls retain the older restrictions.

## Replies

Every response gives states, hits, elapsed, counts and work. Hits are the per-device public bitmasks and counts are ordered by original wire index. Test hits even at an exact deadline. A posting instruction executes and commits all simultaneous transfers before stopping. Resume by passing the returned states back with a fresh budget. A new entry PC triggers a new specialization. Private transfers are counted throughout. The unit of a round is the first positive return to the starting byte-image residue, with the full PC preserved.

For wide queries elapsed, counts and budget-sized work fields use BigInt. The smaller state fields remain Numbers. Convert BigInts to strings before JSON serialization. Work mode `feedback` identifies the new path. Other modes retain the earlier schemas. A declined ordinary query carries `work.feedbackRefusal`. An eligible earlier Cascade query preserves the original work report.

| New work field | Meaning |
| --- | --- |
| method | `groups` or `renewal` |
| stages, rows | Logical groups or stages and local input rows in the accepted table. Construction may also try other decompositions. |
| rounds, partial | Complete returns and clocks already spent inside the current unfinished round. |
| folded, steps | Clocks covered by summaries and actual guest instructions executed on the scalar tail. They sum to elapsed. Partial may include summarized instructions. |
| probes, bracket | Group cost evaluations inside inversion and initial interval width. Direct round calls bypass inversion. |
| inspected, skips | Renewal visits to summary nodes and whole cycle copies removed before the final descent. This method uses zero cost probes and has no bracket field. |

The rates and orbit calculations describe guest clocks. The work counters exclude host setup, memory traffic, integer bit cost and reference validation. No work counter measures native processor frequency.

## Proof data

The new certificate reports entry, phase mask, invariant register bits, conservative min and max costs, total row count and stages. Each stage gives a PC, an ordered digits array and rows. For groups, pack each digit in listed order, starting in the least significant nibble. Each row's next field uses the same order. For renewal the one-digit index selects a row starting from its synchronized handoff. Its out vector includes all known ancestor values and the local result, with −1 for unrelated RAM. The first stage has no ancestors.

Fields reg, flags and keep encode the final R0 and the flag patch. Apply the mask as (incoming AND keep) OR flags. More identifies the successor path. Exit and delta identify PC and displacement. Cost is local instruction length, counts covers every firing wire, hit records the presence of a public observation. These are hypothetical complete traces. The engine descends to the stopping clock on actual public queries.

In bounds, rate divided by degree gives the mean guest clocks per return. Low and high bound degree × elapsed minus rate × completed returns at complete boundaries along the hypothetical uninterrupted trajectory. Width is the ceiling of their difference divided by rate. Groups return conservative extrema and per-group periods and transients. Renewal computes exact extrema, the zero-based surviving cycle owner, the head totals and counts of reachable distinct nodes and child references. A head can end inside a round. Orbit prefix and period refer to full architectural return-boundary states.
