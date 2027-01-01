# Strata differential and boundary panel

After building the native module, run these from the Strata directory.

```sh
node tests/panel.js
node lab/draw.js development 256
```

Use the published seed in place of `development` to replay the frozen correctness draw. The [fixed panel](../tests/panel.js) and [generator](../lab/draw.js) each emit a single JSON line on success. A discrepancy aborts execution. The generator reports the seed, zero-based draw number and cohort on standard error for diagnosis.

## Generator

Each graph uses its own stream of SHA-256 bytes. The input to each block is the UTF-8 encoding of a compact JSON array containing the string `strata-1`, seed string, zero-based graph number and zero-based block number. Interpret successive groups of four bytes as unsigned little-endian words. To sample a range of size m, reject words from the last incomplete group of size m before taking the remainder. The generator uses its own stream for phases, topology, coefficients, event order, state, commands, node permutations, origin shifts and query deadlines. The 256 draws split evenly across eight cohorts. These are generated examples within a fixed family.

| Cohort | Primary challenge |
| --- | --- |
| mixed | Arbitrary directed edges, both kinds of nodes, random actions, terminals, self-links and feedback |
| residues | A divided wire with a divisor near a billion and exactly one selected delivery amid frequent smaller selectors |
| tied | Multiple lanes first reaching capacity or rejecting on the same tick as a packing change, with independently ordered writes |
| repeat | A short-period cycle containing service, delivery, shipment, selection and a machine reset |
| writes | Concurrent conflicting machine updates, competing control jumps, opposing packing commands and a cell reply |
| carries | Capacities near nibble boundaries, service and admission on several lanes, delivery feedback and changing gates |
| branches | Two branches of timed machines driving a common destination with divided writes and jumps, then a further receiver with two inputs |
| distant | Very long oscillators aligned for simultaneous service, raw arrivals and a machine pulse inside a short interval |

A graph starts at time less than one billion with explicitly chosen controller rows, ages, payloads, queue occupancies, switches, bus values and counter origins. Some cohorts restrict these choices to enforce a boundary. The horizon is 128 through 256 ticks inclusive. Each split is strictly inside its horizon. The signatures and wire actions include zero-width machines and machines with changing payloads.

## Translation proof

The generator makes a second representation of every graph. It permutes the node names, preserves wire order and rewrites endpoints and watches. It adds a positive offset T to absolute time. For every dock and lane of period d and phase h, it substitutes phase (h − T) mod d. Consequently t + h and t + T + (h − T mod d) have the same residue modulo d. Every due mark survives at exactly the translated tick.

For each machine it adds a separate offset P to both its round count and its pulse count. For each outgoing wire of divisor m and phase f, the new phase is (f − P) mod m. A delivery qualifies on exactly the same pulse because the new pulse total plus phase has the same residue modulo m. The common offset preserves the inequality between pulses and rounds. Other shifts add constants to idle, shipped and blocked totals, wire counts, calls and guest clocks. Each offset has a high bit at 65, 119, 257, 1,001 or 4,093, plus a low residue. All cells retain ample headroom through the draw.

Suppose the two states agree under this translation at the start of a tick. The control rows and ages agree, the queue tests involve the same numbers, and all due conditions agree by the residue calculation. Autonomous transitions therefore make the same decisions, produce the same marks and charge the same costs. Each wire then qualifies or stays silent together with its translated counterpart. In declaration order the same action changes the same coordinates. A gate change, direct delivery, digit edit or control jump after the tick also respects the translation. This proves the relation by induction. The observable hit time increases by T, the hit node follows the permutation and all tied lane indices remain in their local order.

## Comparisons and evidence

Frozen Mosaic direct execution establishes the result in the original coordinates. Translate that expected result and compare the complete endpoint and first observation against each of the following six executions in the new coordinates.

1. Frozen Mosaic direct execution in the translated graph.
2. Native event scheduling.
3. Native recurrence.
4. The compiled hierarchy, including its guarded fallback.
5. A reused adaptive session with expected use count five.
6. The default automatic selector.

The first comparison also checks the literal guest instruction sum against the change in clocks. The step ledger counts both literal runs for each query. Calls, guest clocks, wire counts, machine rounds and pulses, cell queues, gate states, bus, diagnostics and all remaining state fields enter the comparison. The generator checks that query inputs stay intact.

Every draw tests a whole interval, a watch, a prefix, its suffix and an edited continuation. A hit adds the search through the preceding tick and a final one-tick query which must recover the original observation exactly. A miss must give the same endpoint as the unwatched interval. The graph compiled for the original translated entry also receives the changed states, testing the guard or its fallback. The ledger counts accepted and declined initial hierarchy constructions separately. Native orbit jumps count queries where skipped ticks are positive. No elapsed-time threshold governs acceptance. Automatic route choices can vary between runs and are excluded from the digest.

The input digest concatenates compact JSON lines containing each original draw record, its translated graph and translated start. The observation digest uses lines containing graph number, query duration, translated watch and expected translated observation. BigInts become decimal strings ending in n. Matching digests identify the same inputs and expected observations. Direct execution shares frozen instruction semantics and validation with the system. The translation supplies an independent arithmetic check on clock and selector handling.

## Directed cases

### A dense one-billion-tick orbit

A one-row machine emits every tick and increments its payload digit. A one-lane cell with capacity one starts full, serves every tick and admits a raw arrival every tick. Every shipment increments the machine digit. One in three machine pulses attempts a further direct delivery, with phase two. The cell always starts and ends the autonomous portion full. It serves once, refills the single vacancy, and any subsequent external delivery increments the rejection count. No autonomous full edge or blocked mark occurs. The shipped watch and pulse watch both stop on the first tick. The full and blocked watches must traverse the entire interval.

After t ticks the machine digit increases by 2t modulo sixteen. The cell bus increases by 9t modulo sixteen, from service adding eight and the lane adding one. Shipment and pulse counts each increase by t. For initial pulse total u the extra delivery and rejection count is

$$
\left\lfloor\frac{u+t+2}{3}\right\rfloor-\left\lfloor\frac{u+2}{3}\right\rfloor.
$$

Each autonomous tick has the same queue and service decision, with bus-independent prices per the [Cadence cost proof](../../cadence/sdk/Coordination.md). One direct guest execution supplies the call and instruction cost for one tick. Multiplication by t gives a separate reference for total charges. The native orbit must use a positive skip at one billion ticks. The same formula checks resumption beyond the native duration ceiling and at a 4,001-bit duration, including a watch, ordinary selection and an adaptive session.

### Wide rejection counts

A second graph sends 4,096 deliveries into a full disabled lane at each tick. Packing is off, and raw arrivals are disabled. The scheduled blocked watch must remain silent throughout. The lane receives exactly 4,096 times the duration in extra rejections. Every wire fires once per tick. The bus increments by nine per tick so its final value is unchanged at one billion ticks. This exercises rejection counts above 32 bits, calendar recurrence and a fully occupied wire mask.

### Hidden state and boundaries

Repeated state tests include a late selected jump into a row with a seventeen-tick delay, different incoming pulse residues, several selectors on one source, a pending long machine timer, a long raw arrival clock and a changing payload whose other control fields stay fixed. Each construction is sensitive to omitting relevant coordinates from a recurrence test. Watch predecessors and edited resumptions check the resulting timing.

Further cases cover 16 through 512 nodes, a fully populated 4,096-wire delivery order in both directions, all sixteen lanes marked together, the upper time and counter boundaries, malformed inputs, post-refusal reuse, and both application models with intervening outages. The fixed panel checks accepted endpoints and explicit refusals. Its case count describes graph instances. Its checks count complete observation comparisons. Step totals include direct ticks used by the reference, excluding the analytically extended portions.
