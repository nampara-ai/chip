# Native calendar

The entry point `require("./web/native.js").native(plan)` accepts a frozen [Mosaic plan](../../mosaic/README.md). Compile and run the following from the Strata directory after building the engine.

```js
const M=require("../mosaic/web/mosaic.js");
const {factory}=require("../mosaic/app/scenarios.js");
const {native}=require("./web/native.js");
const p=M.compile(factory().spec), calendar=native(p);
const a=calendar.advance(p.initial(),120n);
const failure=p.edit(a.state,2,{op:"pack",value:false});
const b=calendar.orbit(failure,2000n,{node:2,event:"blocked"});
console.log(b.hit,b.work);
```

The first rejection at the failed dispatch station is at absolute tick 172. The result includes the endpoint after processing every tied delivery. The two methods share the observation contract. `advance` processes every occupied calendar tick through the stop. `orbit` also tests exact dynamic recurrence within this query. Each invocation starts with the supplied state and a fresh search.

| Field | Meaning |
| --- | --- |
| state | Fresh complete Mosaic state, including absolute BigInt time and cumulative counts |
| hit | Earliest matching mark at a positive offset, including all matching lanes, or null |
| work.cuts | Physical calendar boundaries processed, counting a simultaneous batch once |
| work.checks | Number of comparisons to a recurrence checkpoint |
| work.lead | BigInt offset of the matched checkpoint from the input |
| work.period | BigInt duration of the witnessed return, including returns with no spare copies |
| work.skipped | BigInt duration of complete copies elided by a successful test |
| work.calls, work.clocks | BigInt logical Foundry routine and guest instruction increments, including elided copies |

Both lead and period are zero when no match was found. A positive period certifies a return from the supplied state at the specified lead. A watch may prevent reaching a checkpoint.

The native packet accepts 0 through 1,000,000,000 ticks. Absolute dates and sorter counters are nonnegative BigInts below two to the power 4,096. Wire and machine counters, calls and clocks use nonnegative BigInts. The engine handles at most five million physical calendar boundaries per invocation. Failure raises a range error without publishing a partial state. A larger planner can retry a refused interval by another exact route. Each native plan owns reusable scratch memory and executes synchronously.

## Binding

[JavaScript](../web/native.js) packs the graph once into host-order 32-bit integers. The [addon](../native/addon.cpp) requires the same source-byte prefix as the Cadence guest cost builder. The build uses [Cadence's generated table](../../cadence/web/library.js), established by measuring the legal rows of the embedded Foundry ROMs. Changes to those source files require regeneration. The graph contains explicit matrix entries, successors, delays, capacities and wire operations. Phase offsets enter each request through the first due times and initial selector residues.

For a clock of period p and phase h at absolute tick T, the first relative due time is p minus ((T modulo p) + h) modulo p, where the outer residue is taken before subtraction. It lies in 1 through p. For a machine of age a at row q, the corresponding offset is delay(q) minus a. For a wire with selector divisor d, the packet supplies (initial source pulses + phase) modulo d. After j further pulses, the wire fires exactly when its residue plus j is divisible by d. No absolute date, cumulative counter or payload coordinate is rounded to a floating point approximation. Only bounded values enter the packet.

Native reads and validates the data into its own memory. It returns count differences, leaves the original JS state intact and reconstructs age from the current row delay minus its remaining time. The wrapper adds the differences as BigInts and checks the final counter domains. All restricted diagnostic totals are monotone, so an out-of-range intermediate value would remain out of range at the stop.

## Calendar refinement

For each node store the earliest outgoing clock among its next autonomous transitions. Through sixteen nodes the engine scans these due times. Larger graphs use an indexed binary tree with a minimum at each internal node. Point updates recompute ancestors up to the first unchanged minimum. Descending at a minimum, preferring the left equal child, identifies the smallest due node index. Every updated autonomous deadline strictly exceeds the current tick. Repeating this procedure drains every simultaneous event.

Inductively, before the minimum due tick all earlier deliveries are included in state. Advancing through its preceding gap changes only machine ages and the elapsed time. No source marks or commands occur in the gap. On the minimum tick all due machines read their old payloads and produce synchronous affine outputs, and all due cells execute service followed by raw arrivals. Distinct nodes read only their own state. Record outgoing marks into a bitmap of wire IDs. Multiple matching lanes fire a given wire once. Capture the watch's tied lanes during this autonomous phase.

After all marks are fixed, visit selected bits by increasing wire ID and apply the selector condition. An earlier command in this batch cannot alter a source's pulse count. Ordered commands can write the same location or restart another timer. A restart sets the next transition to current tick plus the new row's delay and updates the calendar. A parcel delivery may increment blocked, with no additional autonomous mark. The batch leaves the same state and pending clocks as [literal execution](../../mosaic/web/literal.js). This restores the induction invariant. Watching stops after the complete batch. An unoccupied deadline finalizes ages without injecting a batch.

## Sorter accounting

Let d be the lane's capacity width in nibbles, R(q) its verified summary price at stock q, and

$$P(q)=\lfloor q/16\rfloor+\lfloor q/256\rfloor+\lfloor q/4096\rfloor.$$

A service pays for one signal, one dispatch per lane, all d summary calls per lane on pre-service stock, and the winning dispatch supplement if applicable. The first nonempty lane in cursor order wins when packing is active. A packing service with no eligible stock increments idle. A raw feed without service pays its own pre-summary. Every raw feed pays for a signal, admission, edge test and post-summary, including disabled and blocked feeds. A shipment and feed at the same lane and tick share one adjustment. Any lane with a shipment or raw feed pays d adjustment calls, at total cost

$$d\,\mathrm{adjust}+\mathrm{flux}\,(P(q_{before})-P(q_{after})).$$

For a one-unit increase, each crossed power-of-sixteen boundary adds one unit of carry. A one-unit decrease adds one borrow at each crossed boundary. For a simultaneous increment and decrement, all digits remain unchanged with zero outgoing flux. These give the displayed difference using the [row-wise Cadence identity](../../cadence/sdk/Coordination.md). The pre-service summary supplies admission's full flag. A successful shipment allows a coincident arrival, and a lane that was full at the start and refills on that tick has no rising edge. Raw clocks update the telemetry bus irrespective of gate state. Host deliveries affect the stock used for subsequent guest charges and add no guest instructions themselves.

## Return and extrapolation

The [kernel](../native/calendar.hpp) stores an initial checkpoint and replaces it after boundary numbers 1, 3, 7, 15 and so on, up to the search limit of 65,535 comparisons. A candidate return must match every node's next due offset. Machine rows, all payload coordinates and each outgoing pulse-selector residue must agree. For cells the test also requires matching dock and lane due offsets, queue stocks, enables, service cursor, packing and bus.

For multiple outgoing selectors the pulse difference must be divisible by each divisor, equivalently by their least common multiple. The implementation accumulates this least common multiple capped at 1,000,000,001. Any uncapped larger period and the cap both divide exactly one feasible pulse difference, namely zero. This preserves the test within the bounded native interval.

Equal signatures give the same sequence of future autonomous times relative to each checkpoint. They give the same marks, command order, updates and increments by calendar induction. The checkpoint interval of length L has therefore exhibited one full copy of a deterministic return. Every additional complete copy contributes the same vector of counter differences. If r ticks remain, take floor(r/L) copies, add that multiple of each observed difference, translate all due times by the elapsed copy duration and rebuild the minimum tree. The current query reached the comparison without a watch hit, which proves silence in every complete copy. The residual ticks run under the ordinary calendar. If the search limit expires, the event loop continues. Search failure gives no conclusion about possible later returns.

## Arithmetic bounds

A relative deadline or autonomous period is at most one billion. Even a next due time beyond the deadline fits signed 32-bit arithmetic, as does adding a selector residue to a pulse increment. Each row output sums at most sixteen products bounded by 225 and a bias bounded by 15. There is at most one shipment, one machine transition, one idle increment and one activation of each wire per tick at its respective site. These deltas and the product of a recurrence span with its copy count fit signed 32 bits. A lane can receive up to 4,096 host deliveries plus a raw arrival per tick. The blocked delta uses unsigned 64 bits.

Up to 512 cells each have at most sixteen lanes with at most four digits. The [guest bound](../../cadence/sdk/Coordination.md) gives at most 321 calls per cell and tick, each costing at most 256 guest clocks. Even at the full time and graph limits the clock increment is below two to the power 56. The 64-bit accumulators travel as pairs of signed nonnegative words using a low limb of 31 bits. Splitting occurs before conversion to JavaScript numbers. Remainder arithmetic for wide origins stays in BigInt until the residue fits.

## Reproduction

Use `make -f Native.mk engine-test` for the optimized addon and `make -f Native.mk engine-audit` for the stand-alone kernel under address and undefined-behavior sanitizers. The JS comparison suite needs the upstream Mosaic build. The sanitizer driver reads packet images and expected output words prepared by the release evaluator. It compares every returned word and checks invalid packets. The JS suite independently compares bounded endpoints to direct tick and guest interpretation. Its wide queries use analytical counts, direct boundary checks and split consistency. The sanitizer exercise covers the calendar and packet reader. The Node runtime and N-API glue run in the optimized test process.

The fixed cases include extreme counters, enabled and disabled traffic, same-tick fills, the maximum number of wires, capacity digit boundaries, maximum matrix dimensions, 512 cells with 16 lanes each, search exhaustion and retry after a resource refusal. The generated cases use the frozen Mosaic draw method with a development seed. They form a regression suite separate from held-out Strata evaluation.
