# Development controls

[Return to Steward](../README.md) · [Recorded post-freeze results](../lab/results.json)

Run `make check` here. Each script reconstructs a deterministic result and compares it with its retained JSON. The [parent regression suite](../../weave/Makefile) remains separate.

## Decisions

[decisions.js](decisions.js) exercises a two-slot limit, pressure on a repeatedly used pair, aging, donor release, equal starts under sixteen changes of a passive digit, a deepening chain and tied prefixes at a terminal public stop. A request whose existing path grows beyond the bank limit must lose one retained entry, report the eviction and leave the bank empty. This test caught an earlier receipt error in which the reported count preceded cleanup. Another sequence forced us to reconsider a two-capacity sliding history. A third distinct request necessarily ages one of two twice-used entries below two observations. The four-capacity window retains both during that decision.

The arithmetic checks reconstruct the ninth-request crossover on a fixed calibration example and verify equality under different announced reuse. Forcing full interior matching on the sixteen-stage construction finds the first common return at 2^54 with 57 state comparisons, preserving the [earlier analytic witness](../../weave/tests/README.md).

[controls.js](controls.js) changes twelve individual source operations in memory, with an equivalent rewrite as a positive control. The changes target projection and lifting, donor release on bypass and eviction, accounting, aging, replacement, deferral, linked clock and count translation and terminal search. The test compares complete outcomes and graph receipts. A first draft failed to notice removal of one decrement on retained-leaf eviction. A three-input sequence now requires the surviving donor's incoming count to drop back to zero.

## Scalar and graph checks

[stress.js](stress.js) generates 384 instruction streams with randomized masked observations, all four payload sources and ordered simultaneous deliveries. It checks 3,456 clock queries and 384 return requests against dense execution, including 281 bounded cuts. Another 768 previously defined programs supply 25,344 graph queries. Each is checked against a separate scalar history. The tests vary graph limits, adaptive controls, passive labels, entry flags, full and partial stops and large integer targets. They exercised 106 multi-link answers, 4,971 evictions and 8,591 bypasses. Additional opcode checks are in the [C suite](../native/README.md).

## Continuous inputs

[inputs.js](inputs.js) feeds the [Pulse Scope model](../../weave/app/model.js) schedule to Steward, verifies every step by executing the corresponding number of individual clocks, then compares every receipt from a second empty plan. The 8,192 input trace covers 4,583,815 clocks and 95,919 pulses with 5,020 direct and 3,172 graph calls. Both routes are required. The existing offline browser demonstration still runs frozen Weave.
