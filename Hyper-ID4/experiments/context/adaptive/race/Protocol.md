# Second selector study

Freeze the candidate, old engine, [first generator](../../bench/traces.js), first timing ledger, [collection and scoring](trial.js), [replay](Makefile) and this protocol before drawing. The previous study informed the candidate. This follow-up uses new programs from the same six families. The target population is the declared workload mixture. The development control uses one all-zero seed and synthetic timestamps. The candidate uses the original training data. Production receives the same program, wires, expected use count, input states and budgets for all methods.

## Primary endpoint

For each of 72 held-out short traces, take the median complete plan time over eight measured blocks per method. Divide the sum of those medians for candidate automatic selection by the corresponding sum for frozen Context automatic selection. A smaller ratio favors the candidate, with parity at one. Count every fallback, early stop, selector decision, compilation and final instruction. Use equal weight per trace in each sum. Costlier traces therefore contribute more to the ratio. Retain all results. Timing has no pass threshold.

## Sample

Verify both freezes. Draw three independent 256-bit operating-system seeds in a single batch, record one per line in SEEDS and retain failures. Call the original generator on each. Take the 24 held-out short cases in each panel, excluding its long cases. Keep the four fixed short controls from the first draw, separate from the primary statistic. Check the new 72 ROM images for uniqueness and disjointness from the 26 previous timing images. Reuse the [first protocol](../../bench/Protocol.md) for instruction semantics, stimulus families, deadline ranges, edits, arithmetic reference for rank and chain, and dense Dispatch reference for every short answer.

Each draw has four widths per family and one each of tiny, medium, reuse and mixed traces per family. Four methods share the same inputs. Candidate uses [the new engine](../engine.js) in auto mode. Original auto, forced dense and forced compiled all use [frozen Context](../../web/context.js). Each method begins each block with a fresh plan. The held-out portion comprises 324 distinct requests per method. Each trace reuses its plan across its requests.

## Collection

Pin Node to one allowed logical CPU with OMP_NUM_THREADS=1 and use a separate timing window. Run `taskset -c 3 node trial.js measure SEEDS >ledger.json` with a suitable CPU. Pool all 76 traces before shuffling each block. Retain one warmup block and exclude it from summaries. Use the first study's four-method order design with seeded offsets for each trace. Each method occupies each position twice in the eight measured blocks. The new recorder adapts [the first harness](../../bench/race.js) and imports the generator unchanged.

Record monotonic nanosecond offsets from immediately before plan creation, after creation, and after each reply. Include the entire plan path through the last reply. Module loading, input generation and response validation are outside the timing window. The Node runtime is warm. All timings describe exact query latency on one host. Shared process state, garbage collection, host scheduling and runtime compilation may shift timings.

Require matching PC, registers, flags, RAM, hits, counts and elapsed clocks for every query. Reconcile nonnegative work with the observed time in guest clocks and require consistent method, route and decision. Record a shared plan digest over all checked work except the older Weighted layer's host timing diagnostics. Require deterministic evidence across all blocks and a separate untimed replay. Check ordered row coverage, seed and stimulus regeneration, timing monotonicity, digests, policy validity, and injected errors. Include a deliberately changed work digest with repaired row and ledger hashes. The semantic replay must reject that mutation. Local checks provide no external attestation of the wall clock.

## Secondary summaries

Report the primary ratio by draw and by family. For each trace also divide the original automatic time by candidate time within each block, then take the median of those eight ratios. Count paired medians above one as candidate wins. Retain the spread and extremes. Score both selectors against the faster static choice between dense and compiled as in the first protocol. Count each wholly dense or attempted-compile trace as aligned or missed, with ties going to compiled. Record mixed traces separately. Delegation counts as attempted compilation.

Compare subsets with identical decision sequences and with changed decisions. These are descriptive splits based on realized routes. Group by hint and trace shape, keeping the known controls separate. Different samples or strata can favor different methods. This design measures the complete candidate. Isolating the individual model changes would require additional controls. Verify with `make check` and collect further samples under the build directory with `make race CPU=3`.
