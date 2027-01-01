# Follow-up on repeated multi-cell clocks

The first published trial exposed a loss on the historical four-cell trillion-tick panel. Its Cadence control states repeated across boundaries separated by two joint pulse periods. Collecting individual checkpoints took 52 calls to the native kernel. This follow-up was designed with that result in hand. Treat every historical panel as a development control. The primary compiler, original ledgers and original decision rule remain frozen.

## Endpoint alignment

Use `require("./aligned/factory.js").create(spec)` from the Cadence directory for this optional evaluator. Inputs and outputs follow the public Cadence API. The extra diagnostic `work.alignedCellTicks` counts cell ticks reconstructed by this outer rule, also included in `repeatedCellTicks`.

For the entire system compute P, the least common multiple of every service and raw feed period, including closed gates. Let d be the shortest service period and B the smaller of 128d and $2^{36}$. If $P>B$, use the original scheduler. Otherwise take the largest L of the form

$$L=P\operatorname{lcm}(1,2,\ldots,r)\le B.$$

This bounded search terminates since the multiplier is at least r. The 128-period budget lets both probes together fit within three quarters of the original 512-period threshold for recurrence scanning. These constants govern work. The actual proof of repetition comes from checking the state. A control orbit of j joint periods, with $j\le r$, repeats after L once it has entered the orbit, because j divides the multiplier. Larger orbits may also qualify.

For $T>512d$ execute the prefix $A=L+(T\bmod L)$ and one more probe of length L. Both advances use the frozen public engine and the same watch. A hit in either part ends the query. At the second boundary the remaining duration $T-A-L$ is a nonnegative multiple of L. This places the irregular remainder at the start of the computation.

Every raw phase matches across the two boundaries, and the switches have stayed fixed. Require componentwise equality of all queues and cursors. On equality, determinism gives the same dispatch, admission, edge, pulse and guest cost sequence for every additional L. The proof uses the checked independence of dispatch costs from cursor values except through selection, and the constant telemetry price. No watch fired in the checked copy. The four-bit bus uses the observed modular increment. Each long counter and each logical work total gains the exact difference times the number of further copies. The final control state and switch values are already present. The query ends there. This argument works for every initial absolute clock and includes coincident raw pulses.

On inequality continue from the checked second boundary for the remaining duration. Sum work and preserve the first published event. Physical work sums over executed parts, and logical work includes repeated copies. The combined block guard and counter range remain in force. A failed probe can add cost or exhaust a work budget. The method requires a common short calendar across cells, so the base evaluator remains available independently.

## Follow-up trial

Publish the evaluator, this protocol and both drivers before choosing another independent 128-bit seed. Use `node aligned/check.js SEED 256`. This compares the new evaluator against Cadence on directed boundary cases and 256 fresh multi-cell configurations, including literal comparisons on a subset, gates, counter overflows, ties, cursor mismatches and split queries. Record all failures. A wrong result requires another freeze and draw.

For timing, pin a single CPU and set OMP_NUM_THREADS to one. Run `node aligned/race.js SEED`. Store all 29 rows. Five historical controls use the original configurations, edits and horizons. Twenty-four fresh systems draw two to five cells with a shared clock unit from 3 to 97, service multipliers 1 to 3 and lane multipliers drawn from 1, 2, 3, 4, 5, 6, 10 and 12. Each cell has two to six lanes and positive capacity through 18, independently phased. Every second system draws initial queues. Every third closes one gate per cell. Absolute time starts above the safe integer range. Durations range from one hundred million to ten trillion ticks plus a small offset. Inputs derive from SHA-256 of JSON tuples with domain joint, seed, system index and draw number, reduced modulo each range.

Compare Chronicle, original Cadence and aligned Cadence, in that column order. Check all returned states and hits against frozen Foundry and all Cadence logical costs. Use six warm-up triples and eighteen measured triples per system with all six orders equally represented. Retain the original first trial separately because its warm-up, order, inputs and estimator differ. Report both geometric means of within-system median paired ratios across all 24 fresh systems, wins, ranges and actual aligned admissions. No wins threshold gates correctness. The historical comparison is descriptive. Rebuild references and check stored timings by passing the ledger path as a second argument after the seed.
