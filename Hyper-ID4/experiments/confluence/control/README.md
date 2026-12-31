# Confluence directed controls

Run `make check` here with Node 24. The [driver](check.js) repeats the [directed cases](directed.js) on the production compiler and on an equivalent in-memory source edit. It then applies targeted faults individually and compares the resulting [record](results.json) byte for byte. The controls use constructed programs and one prior training input. They are separate from fresh ROM sampling.

## Convergent prefixes

The [fixture interpreter](fixture.js) implements the two-stage test circuit directly, using its instruction positions, register arithmetic, clocked deliveries and flag rules. It captures every individual tick until publication or repetition of a full 92-bit state on return. It packs all fields into one BigInt for cycle detection. For distant targets it repeats a complete lap and looks up the residual tick or return in that table. This gives 39 orbit constructions over 6,810 individual scalar ticks, including repeated setups. Their 2,848 checked replies include tied deliveries and windows around distant lap boundaries.

One pair starts with low digits fourteen and zero. The low stage adds five on every round. On carry the high stage increments and sends its new value back to the low digit. A third wire fires when the low residue at the high store is odd. This wire contributes to the receipt even though its payload is zero.

| Prefix to the shared state | Clocks | Rounds | Ordered wire counts |
| --- | ---: | ---: | --- |
| Donor | 10 | 1 | 1, 1, 1 |
| Recipient | 25 | 4 | 4, 1, 0 |

The two offsets in clocks and rounds differ. One count increases and another decreases across the two prefixes. The verifier checks the exact common state, every offset, and responses on both sides of the join. The recipient can discover the join during a one-clock query. The receipt distinguishes link creation from use of the linked suffix. Disabling sharing costs sixteen extra interaction extensions for this recipient.

The phase-changing version advances PC by sixteen on the high path. Its public variants stop at a store or exactly at a return with bits 62 and 63 asserted together. A wire triggered by those two bits must fire exactly once. Other cases start directly at an interior donor point, enter an independent infinite tail, preserve carry or overflow indefinitely, or reach identical RAM with different R0 values for one round. The tests also exercise interrupted construction, mutable result copies, eviction, donor pinning, specialization changes, index exhaustion and continued short-query service after refusal.

## Every architectural bit

A 32-byte page repeated eight times leaves enough leading space for each one-bit change to the starting PC to preserve eligibility. The driver changes each of eight PC bits, sixteen register bits, four flags and 64 RAM bits individually. For each pair it compares fourteen complete replies against the earlier dense interpreter. The expected link is derived by comparing concrete scalar states at each 32-clock return, subject to the specialization key. Ten pairs admit a link. The other 82 stay separate. These checks contribute 1,288 replies.

A second board uses a four-byte page and constant registers, flags and RAM. Its full PC advances by four at each interaction. The expected PC on tick t is t modulo 256. This adds 257 replies and exposes false cycles when any PC bit from two through seven is ignored.

The combined 4,393 replies include 1,579 shared suffix uses, 23 new links and 106 restorations. The 12 direct checks around index exhaustion, additional policy probes and mutant trials sit outside those totals.

## Fault witnesses

For each of 92 in-memory variants, the driver clears one input bit inside the actual state signature. The tests record 78 wrong processor states. The two lowest PC bits and R1 through R3 also participate in the specialization key. Their fourteen mask variants fail the cross-specialization restoration receipt on the exercised traces. Three separate edits break donor pinning, least-recently-used replacement and the requirement for a closed donor. Each must produce its own specific policy failure. A thrown exception, compilation failure or missed fault fails the driver.

The clean control and an equivalent substitution of addition for bitwise OR on disjoint signature fields must yield identical records. Mutation coverage applies to these specific edits. Timing and broad ROM coverage have separate protocols.
