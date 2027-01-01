# Coupled graph differential checks

Run `node lab/draw.js SEED 256` from Mosaic after the native builds. Freeze the source before selecting a fresh seed. Use a separate development seed to explore failures. A mismatch aborts the campaign and reports the seed, graph index and cohort. The [driver](../lab/draw.js) also exports `draw(seed,index)` to regenerate a single input. The full receipt is deterministic and excludes elapsed host time.

## Input population

Each graph consumes a private stream of little-endian unsigned 16-bit words from SHA-256 of the JSON array containing the string `mosaic-graph-1`, seed string, zero-based graph index and zero-based block index. For a range of size m, reject words in the incomplete final group of size m before modular reduction. Draws choose periods, phases, capacities, affine transition coefficients, gate and payload actions, delivery divisors, clocks, stock and initial counters. The generator permutes physical node indices and rewrites wire endpoints accordingly. Initial absolute time has a high bit at position 54 through 323. The horizon ranges from 51 to 140 ticks and each split is strictly interior.

Graph indices cycle through eight cohorts. At 256 draws each contributes 32 graphs.

| Cohort | Structure and checks |
| --- | --- |
| mixed | Random mixed node list, arbitrary directed endpoints including self-loops, sampled commands and events. |
| return | A machine delivers a parcel every tick. Shipments reset its control row. Check positive traffic in both directions. Two other nodes carry gate and payload actions. |
| ties | Several unit-capacity lanes pulse on the first tick, concurrently with machine actions. Require a tied first hit and one delivery on the watching event's wire. |
| translation | Additions commute with translating machine rows and each other. Require a deferred link, a delivery every tick on that link, zero local cuts and one ordered cut per tick for unobserved queries. |
| writes | Concurrent constant assignment and nonzero addition to one digit, plus XOR and a pair of opposing packing writes. Check that the first two links retain wire order. |
| selectors | Several phase-filtered pulse streams, row resets, payload updates and a machine watch. |
| ring | Two through four cells send parcels around a ring, pause on blocks and receive releases from a machine. |
| sparse | Several slow lanes, cross-connected machine payload updates and a downstream cell with an independently controlled gate. |

## Acceptance and accounting

Compile each graph in local, ordered and eager modes. The latter two use base cell pricing. Local mode uses automatic pricing every third draw and proof pricing on the others. The short automatic requests stay below the timing-based selector threshold. Run four literal reference queries per graph, consisting of the whole interval, its watched form, the prefix through the split and the watched suffix after an edit at that split. The edit is applied separately by an explicit reference transformation. Input snapshots and watches must stay unchanged.

Each query compares all three scheduled modes to literal tick execution for the complete state and first hit. This includes application time, all node fields, wire counts, cumulative routine calls and guest clocks. The literal instruction count must equal the change in guest clocks. The references share validation and guest definitions. Literal execution steps each machine one tick and invokes Foundry's direct guest path for each cell, then delivers in wire order.

Check that the unedited local suffix composes with the prefix to produce the whole result. For every observed hit advance to the preceding tick with the same watch, require silence and execute one further tick. Compare state and publication to the original literal hit.

The folded delivery count must equal the summed literal count increments on certified deferred wires. Ordered and eager modes must report zero folded deliveries and equal cut counts. The ordered mode should cut once per tick carrying deliveries, with one possible additional cut for a watch. Local cuts cannot exceed ordered cuts. Summed node spans are checked in ascending order from local to ordered to eager.

The ledger totals scheduled work for the four primary queries, including invalidations, positive local proof prefixes, cut counts and node spans. It reports the additional comparison counts separately. Its SHA-256 input is one JSON line per graph descriptor and per literal result in traversal order, encoding each BigInt as a decimal string followed by n. Graph descriptors include index, specification, initial state, duration, split, watch and edit. Result rows contain duration, watch, reference state and hit. Matching hashes identify this exact input and observation stream. The counts describe coverage within the stated generator.
