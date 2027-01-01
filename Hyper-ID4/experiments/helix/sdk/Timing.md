# Comparative timings

[The measurement program](../lab/race.js) and [Python audit](../lab/review.py) are frozen before the seed. Development uses a public development seed. The compiler developers know the generator families. Fresh instances appear after publication. Keep every graph, refusal, loss and valid sample. A semantic discrepancy stops execution and identifies the graph. Speed has no bearing on test status.

Use Linux, Node 24, a native build, the frozen Mosaic C++ controls and one available logical CPU. From the Helix directory these commands write measurements to the build directory.

~~~sh
make native
export OMP_NUM_THREADS=1
seed="$(cat evidence/SEED)"
out=../../build/helix
taskset -c 3 node lab/race.js run "$seed" >"$out/race.json"
node lab/race.js check "$seed" "$out/race.json"
python3 -B lab/review.py "$out/race.json"
~~~

Substitute an available CPU number. The measurement driver checks Linux affinity and the requested OpenMP setting. Run three times in sequential fresh processes on the same CPU and seed with no concurrent laboratory jobs. The first process supplies the primary ledger. Keep both repeated ledgers separately. Pass all three ledger paths to the Python audit together to enforce identical host descriptors, seeds and deterministic facts. Timing spread measures process variation on the same workload sample.

## Populations

The driver generates forty networks of timed machines with pulse links and nibble payloads. They carry zero sorter charges. Every query uses the same reset state within its graph. The five-request sequence runs from reset to each target. A warm query repeats the same deadline. The warm method subsequently receives a different deadline for an untimed correctness check.

| Group | Graphs | Fresh and warm endpoint | Increasing deadlines |
| --- | ---: | --- | --- |
| feedback | 16 | 934,465 to 1,000,000 ticks | 64, 256, 1,024, 4,096 and 65,536 to 67,583 ticks |
| ring | 8 | 131,072 to 135,167 ticks | 64, 256, 1,024, 4,096 and 32,768 to 33,791 ticks |
| deep | 8 | 50,000 plus 133 times group index | Omitted |
| short | 8 | 8 to 128 ticks | Omitted |

* Feedback reproduces the [Strata paired generator](../../strata/lab/race.js) and both deadlines. Each active row takes a distinct duration from two to ten ticks and resets its peer. Both recovery rows take longer than either active duration. Payload widths, coefficients, division rates, phases and constant affine commands vary. The random words are the first eight hex characters of SHA-256 on the comma-separated seed, joint, graph index and draw index. The long endpoint is one million minus the first sixteen digest bits of the canonical C++ input for the increasing sequence's final deadline.
* Ring has three to six machines with three rows each. Every station sends a divided restart to its successor and a separate divided payload command to the station two places ahead. The ring couples the clocks and can send ordered simultaneous commands. Short uses the same topology family with unrestricted nibble XOR constants. Ring uses additions, assignments or affine XORs. For both groups take the high 32 digest bits of compact JSON arrays containing helix-ring, seed, group, graph index and draw index. Wire declarations are shuffled. Both random-word schemes reduce modulo each requested range and can have small modulo bias.
* Deep uses the frozen [chain generator](../../strata/lab/depth.js) with seed prefix helix/scale/ and indices zero through seven. Each of depths 4, 9, 17 and 33 occurs twice. All initial digits are zero. These cases stress admission and refusal costs on sparse directed acyclic networks.

## Measurements

| Block | Samples per JavaScript method | Timed work |
| --- | ---: | --- |
| series | 5 | Compile, reset, create a session if automatic and answer all five increasing requests |
| first | 3 | Compile, reset, establish a selected law if applicable and return one answer |
| warm | 7 | Return one answer on an already constructed program |
| C++ controls | 9 | Event or recurrence kernel execution after setup and copying the reset state |

Every method gets one unrecorded warmup per block. Separate methods and blocks receive independent plans. A fresh sample constructs another plan inside its timed interval. A warm method retains its one plan through warmup and all measurements. Lazy construction that occurs during a measured request contributes to its elapsed time. Fresh refers to the plan within a running process. It excludes starting Node and loading modules. Every method uses the same outer answer array and Node process.hrtime.bigint clock. State checking, route inspection, auditing and hashing run after the timer stops. Block order rotates with graph index. Within each round the starting method rotates by graph index plus round, including warmup. The C++ controls run in child processes after the JavaScript blocks, swapping event and recurrence order on alternate graphs. Their steady clocks exclude process startup. Runtime optimization, host load, clock frequency, garbage collection and these fixed ordering choices can affect measurements.

**Automatic methods.** Strata uses the original frozen compiler and selector. Helix uses the new compiler and selector. Both receive five anticipated uses on an increasing sequence and the public default elsewhere. A session can adapt on warm repetitions. Each recorded selection appears in policy. The Helix work array holds sample deltas for requests, feedback trials, declined trials, anchors, failures, buildNs, anchorNs and failedNs, in that order. These describe the Helix selector's own counters. Time inside delegated paths is included in overall latency. Nested timing fields are components of that latency.

**Fixed methods.** Native executes the occupied event calendar with recurrence skipping disabled. Orbit searches for full dynamic recurrence on each query. Hierarchy attempts the Strata hierarchy. Feedback attempts Helix feedback compilation. These four use the Helix frontend including all construction and validation performed within the measured scope. A rejected compiler still answers through its ordinary fallback. The ledger distinguishes acceptance and refusal reasons. Each fixed strategy services the entire sequence. The retrospective reference chooses one fixed strategy per graph from the measured medians.

**Anchor comparison.** On paired first and warm endpoints the driver adds two methods with the same Helix frontend. Cached explicitly performs the original Strata native return search, then calls the [frozen return constructor](../../strata/web/return.js) with that checkpoint. Anchor searches, proves the transient bound and verifies its own reduced origin. Both query the resulting law. A first sample charges the complete search, construction and subsequent answer, including when the native search already passed the requested time. A warm sample pays the query after all such setup. If discovery refuses, both benchmarks answer by invoking ordinary orbit again. This charges the unsuccessful discovery on the fresh comparison. The report distinguishes the full population and graphs where both laws were established. The production selector can use different discovery and reuse policies.

**Specialized controls.** Both frozen C++ [event](../../mosaic/lab/control.cpp) and [recurrence](../../mosaic/lab/orbit.cpp) executables run on every paired and ring long endpoint. These kernels have their own data layout, stopping and recurrence budgets, and no JavaScript boundary. The recurrence implementation accepts at most eight nodes. The host comparison uses the faster median separately for each graph. The driver compares every machine coordinate and per-wire count against the independent reference.

## Scoring and acceptance

Raw elapsed samples are positive integer nanoseconds. The reference median divided by the candidate median gives the per-graph ratio. Each aggregate gives the geometric mean of these ratios, minimum, maximum, win and tie counts, and every losing graph index. A ratio above one favors the candidate. An empty conditional subset yields no aggregate. Comparisons reuse samples.

The primary selector comparison is feedback.series.previous. The two main diagnostics are feedback.warm.forced and ring.warm.compile. Report both feedback.first.anchor and feedback.warm.anchor to separate initial and repeated costs. Interpret all cohorts with their own acceptance rates and observed losses.

| Metric suffix | Reference | Candidate |
| --- | --- | --- |
| previous | Frozen Strata automatic | Helix automatic |
| forced | Fastest of native, orbit, hierarchy and feedback | Helix automatic |
| native | Native | Helix automatic |
| compile | Fastest of native, orbit and hierarchy | Feedback including its fallback |
| compiled | Same three routes on feedback acceptances | Accepted feedback |
| all | Four forced routes plus cached and anchor, fastest per graph | Helix automatic |
| anchor | Original cached law | New anchor |
| accepted | Original cached law on joint successes | New anchor on joint successes |
| host | Fastest eligible C++ control | Helix automatic |

The independent JavaScript reference literally advances every machine at every tick, updates payloads from their old digits, samples pulse marks and applies commands in declaration order. It checks wire counts using source pulse quotients. Every timed and warmup answer must match the exact state and null hit. The driver checks input preservation and graph digests, verifies deep endpoints with the separate arithmetic chain oracle, and checks all warm methods at the endpoint plus 37 ticks. Replay regenerates all graphs, checks all methods including their warmups and compares deterministic facts to the published data. It verifies sample and policy shapes, route labels, physical work limits and scores. Twenty-eight deliberate ledger changes test these checks.

The Python reviewer independently reconstructs each feedback pair and both deadlines. Each pair's first occupied tick is the earlier active completion. The other station then completes at the sum of both active durations. Thereafter the two delays alternate, since every completion restarts the peer before recovery. For residual t, the exact occupied count is twice the integer quotient by the sum plus one if the remainder reaches the smaller delay. The reviewer uses this to check native, control and both cached residual counts. It also verifies the block-width bound, group sizes, choices and timing dimensions, then recomputes all aggregates with sixty-digit decimal arithmetic. Ten additional perturbations exercise this reviewer, including false original inputs, calendar boundaries, sample values, route accounting and summary scores. The relative tolerance of six parts in ten billion accommodates rounding to ten significant digits in JavaScript. Exact state checks have zero tolerance. The release manifest protects the stored bytes. These checks establish reproducibility of calculations and observations within the tested scope. Timing integrity still depends on the measurement host and runtime.
