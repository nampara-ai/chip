# Paired timing protocol

The target is the dense nonlinear chain at zero-based index 4 in [the original stress study](../../weighted/nonlinear/README.md). It was the sixth outstanding profile, with all fifteen gates emitting three continuation events per local cycle. All six programs are known development data. The blind study uses a separate driver. Freeze this protocol, [driver](race.js), Makefile, compiler, baseline, cases, oracle and original ledger before the formal collection. Preserve the resulting raw rows. Any revision requires disclosure and a new measurement.

## Workloads

On each of the six original boards, use separate fresh plans for each of these requests.

| Request | Methods |
| --- | --- |
| 65,536 completed returns | Dense Dispatch, Weighted, Cascade, arithmetic reference |
| 524,289 guest clocks | Dense Dispatch, Weighted, Cascade, arithmetic reference |
| 2^40 completed returns | Cascade and arithmetic reference |
| 2^48 guest clocks | Cascade and arithmetic reference |

Each plan receives five requests in order. First query the original state, then query the same state again. Change the logical high digit by XOR with 9, then independently change the logical low digit by XOR with 11. Finally use the original generator's forced full-depth input, for which the first traversal touches all sixteen digits. Each request starts from its own supplied input. Report repeated, high, low and full-depth timings separately. The high digit can remain untouched at short horizons.

The round interface is measure. Dense Dispatch has a clock interface, so supply its exact elapsed clock target from the independent schedule before timing. This gives Dispatch the cost inversion for free. Require a dense step per clock and zero folding. Weighted uses its forced policy, including its guard cache. Cascade uses its forced policy. All inputs must use the Cascade path. The arithmetic method uses the original handwritten formulas and privileged knowledge of stages, operation, operand, direction, masks, gates and physical digit order. Its construction time includes the original table and identity tests. Reuse its prepared tables for identical inputs. When the state changes, rebuild the original oracle inside that request's timer. This is a timing of the reference implementation and its checks. It provides an algorithm-specific comparison. The two far horizons have no extrapolated baseline time.

## Original stopping point

On index 4 replay the exact original ascending probe trajectory through 2^24 returns. Reuse the same plan across those ten requests. Run four successive pairs of Weighted and Cascade, alternating which goes first. Include all four pairs. Compare the Weighted work to the archived probes on every call, including the first 65,536-clock probe and the final direct round query. Record the final latency and total time from construction through all probes. Intermediate targets share the same initial state. This trajectory measures promotion and cumulative plan reuse. A separate arm measures fresh plans at each large horizon.

## Procedure

Use a single Linux logical CPU with OMP_NUM_THREADS=1. Keep each timing block together. One warmup block per case precedes eight measured blocks. For the four methods, use each rotation of positions 0, 1, 3, 2 twice, balanced for order and immediate neighbors. The two-method blocks alternate. Cycle the starting board and horizon order. Keep all rows. After the ascending trajectories, launch four separate Node processes for each far-horizon request on index 4. Each loads the code, prepares its inputs and independently times a single fresh Cascade plan and five calls. Record the parent process span around each child, including process launch, module loading, fixture generation, checking, serialization and exit. Distinguish this from the inside process measurements.

Use process.hrtime.bigint in nanoseconds. Record construction and every response boundary relative to the beginning of construction. The first result includes all lazy compilation. The cold metric adds construction and first response. Total includes every call. Module loading, fixture generation, external answer checking and serialization lie outside inner timings. No times are subtracted. No timing thresholds govern correctness. Report medians and relative median absolute deviations. Form ratios within the same trial, divide comparator time by Cascade time and take the median. Aggregate by a median of the six board medians, with the target board also reported individually. Preserve full per-case results.

Check the whole reply after each timed plan and verify that the supplied states are unchanged. Retain complete canonical replies once in the input ledger and a per-response digest in each timing row. Capture guest steps, folded work, compiled instructions, round and residual clocks, stage and table sizes, and cumulative cost probes where applicable. Replay every distinct case and method without timing to check the complete replies and work against the ledger. Reject deliberate row changes, including mislabeling a method, damaged timing order, missing rows, wrong digests, bad work and wrong selection. The checks support local reproducibility. They do not authenticate host timing against a malicious recorder.
