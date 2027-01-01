# Comparative timings

[The measurement program](../lab/race.js) and [Python audit](../lab/review.py) are frozen before the seed. Development uses a public development seed. The compiler developers know the generator families. Fresh instances appear after publication. Keep every graph, refusal, loss and valid sample. A semantic discrepancy stops execution and identifies the graph. Speed has no bearing on test status.

Use Linux, Node 24, a native build, the frozen Mosaic C++ controls and one available logical CPU. From the Lattice directory these commands write measurements to the build directory.

~~~sh
make native
export OMP_NUM_THREADS=1
seed="$(cat evidence/SEED)"
out=../../build/lattice
taskset -c 3 node lab/race.js run "$seed" >"$out/race.json"
node lab/race.js check "$seed" "$out/race.json"
python3 -B lab/review.py "$out/race.json"
~~~

Substitute an available CPU number. The measurement driver checks Linux affinity and the requested OpenMP setting. Run three times in sequential fresh processes on the same CPU and seed with no concurrent laboratory jobs. The first process supplies the primary ledger. Keep both repeated ledgers separately. Pass all three ledger paths to the Python audit together to enforce identical host descriptors, seeds and deterministic facts. Timing spread measures process variation on the same workload sample.

## Populations

The driver generates 46 networks of timed machines with pulse links and nibble payloads. The first 40 use the [Helix timing generators](../../helix/lab/race.js) with the new evaluation seed. Reset, increasing and repeated endpoints all start at reset with zero existing charges. An additional experiment changes both the deadline and the initial conditions.

| Group | Graphs | Fresh and warm endpoint | Increasing deadlines |
| --- | ---: | --- | --- |
| feedback | 16 | 934,465 to 1,000,000 ticks | 64, 256, 1,024, 4,096 and 65,536 to 67,583 ticks |
| ring | 8 | 131,072 to 135,167 ticks | 64, 256, 1,024, 4,096 and 32,768 to 33,791 ticks |
| deep | 8 | 50,000 plus 133 times group index | Omitted |
| short | 8 | 8 to 128 ticks | Omitted |
| phase | 6 | 262,144 to 327,679 ticks | Omitted |

* Feedback reproduces the [Strata paired generator](../../strata/lab/race.js) and both deadlines. Each active row takes a distinct duration from two to ten ticks and resets its peer. Both recovery rows take longer than either active duration. Payload widths, coefficients, division rates, phases and constant affine commands vary. The random words are the first eight hex characters of SHA-256 on the comma-separated seed, joint, graph index and draw index. The long endpoint is one million minus the first sixteen digest bits of the canonical C++ input for the increasing sequence's final deadline.
* Ring has three to six machines with three rows each. Every station sends a divided restart to its successor and a separate divided payload command to the station two places ahead. The ring couples the clocks and can send ordered simultaneous commands. Short uses the same topology family with unrestricted nibble XOR constants. Ring uses additions, assignments or affine XORs. For both groups take the high 32 digest bits of compact JSON arrays containing helix-ring, seed, group, graph index and draw index. Wire declarations are shuffled. Both random-word schemes reduce modulo each requested range and can have small modulo bias.
* Deep uses the frozen [chain generator](../../strata/lab/depth.js) with seed prefix helix/scale/ and indices zero through seven. Each of depths 4, 9, 17 and 33 occurs twice. All initial digits are zero. These cases stress admission and refusal costs on sparse directed acyclic networks.
* Phase uses four stations. The first starts active. A completion parks its station and restarts its successor. The four active delays sum to at most 36 ticks. Parked rows wait at least 100 ticks and restart before any can complete. Each ring thus has exactly four pulses per circulation. Every source also sends a nonlinear XOR to its successor on a divided clock. Even indices permute divisors 3, 5, 7, 11 and odd indices permute 7, 11, 13, 17. The two products are 1,155 and 17,017. They force at least 4,620 and 68,068 batches between joint repeats respectively. A repeat must restore the active station and all pulse residues. The second family therefore exceeds Helix's 32,768-batch allowance. Lattice can consider each destination's order separately. Widths are one or two digits, with randomized dense matrices, initial phases, active delays and masks. The draw key is the compact JSON array of relay, seed, graph index and draw index, processed as for ring.

## Measurements

| Block | Samples per method | Work inside clock |
| --- | ---: | --- |
| first | 3 | Construct a fresh plan, initialize and answer one query |
| warm | 7 | Answer the identical request on the same plan |
| series | 5 | Fresh construction, initialization and five requests in increasing order on pairs and rings |
| changed | 5 | Fresh construction and six varying requests on pairs, rings and phase |
| C++ kernels | 9 | Execute one reset-state endpoint after setup and copying the reset state |

Each method has one unrecorded warmup per block. Fresh means starting with a new plan in the running Node process. Warm methods retain their plan across warmup and all seven measurements. Setup triggered during a measured call counts. The starting block rotates by graph. The first method rotates by graph and round. The interval runs from process.hrtime.bigint before initialization or plan retrieval through construction of the full answer array. Program generation, preparation of changed snapshots, verification, hashing, clock and policy reporting all take place outside. The C++ controls run afterward in alternating order by graph, using their steady clocks. Host load, garbage collection, runtime optimization, measurement order and clock frequency can affect observations.

**Changing origins.** For request j from zero through five, u is the high 32 bits of SHA-256 of the compact JSON array containing lattice-change, seed, group, index and j. The duration is 65,536 + 6 × (u modulo 10,922) + j. The new absolute origin is 2¹²² + 6u + j. Pulse totals shift by multiples of the product of each source's outgoing divisors. Round totals, wire counts and existing charges vary. High digits change by multiples of four. The first station advances through a slower sequence of high digits than its peers. This construction preserves the low two bits and selector residues. The driver checks that all six payloads and deadlines are distinct. All methods get equal copies of the same six inputs, prepared before timing. A fixed law builds from the first changed snapshot.

**Automatic selection.** Frozen Helix and Lattice each receive the planned number of calls on series and changed blocks and use the public default elsewhere. Warm blocks add a fresh Lattice session with reuse disabled. This excludes last-endpoint reuse while leaving other adaptive choices available. Treat warm results as identical-query results. Series and changed sessions test other request patterns. The policy ledger includes all automatic routes and Lattice's per-sample deltas in requests, trials, declined, anchors, failures, buildNs, anchorNs and failedNs order. The final three durations contribute to the measured interval.

**Fixed methods.** Four use the Lattice frontend, including its setup costs. Native visits the occupied batches with skipping disabled. Orbit probes dynamic recurrence per query. Hierarchy calls the inherited Strata compiler. Feedback calls the Lattice compiler. A rejected law's runner uses its standard fallback. The priorFeedback method uses the original Helix compiler and its own feedback runner on the three groups with pulse controls. The results include any refusal costs.

On first and warm pairs two additional methods share the Lattice frontend. The cached method binds a [Strata return law](../../strata/web/return.js) to the original checkpoint from the orbit probe. The anchor method uses the tighter [Lattice return rule](../web/anchor.js). If discovery fails both explicit methods pay for it and invoke orbit again. The label cached as a timed method means a mathematical return law. The route cached inside an automatic session denotes reuse of a saved endpoint.

**Specialized controls.** Frozen Mosaic C++ [event](../../mosaic/lab/control.cpp) and [recurrence](../../mosaic/lab/orbit.cpp) kernels receive every feedback, ring and phase endpoint. They use their own memory layout and exclude JavaScript overhead and startup costs. Both compute the requested state afresh in each sample. The driver compares each returned machine coordinate and every per-wire count to the literal reference. The recurrence control reports skipped ticks.

## Scoring

Use each method's median integer nanoseconds within each graph and block. Divide the reference time by the candidate time, then compute the geometric mean of these ratios over the matching graphs. Ratios above one favor the candidate. Wins, ties, losses by graph index, minima and maxima accompany each score. Empty subsets produce no statistic. Several questions share the same samples.

The primary selector comparison is feedback.series.previous. The primary direct comparison is phase.changed.direct. Include phase.changed.joint on joint acceptances and every refusal. Report both warm.previous and warm.withoutCache for each group. For host comparisons include both host and hostWithoutCache. Interpret strong same-deadline speedups in light of the separate measurements with changed inputs, disabled endpoint reuse and paid construction.

| Metric suffix | Reference | Candidate |
| --- | --- | --- |
| previous | Helix automatic | Lattice automatic |
| withoutCache | Helix automatic | Lattice automatic with reuse false |
| reuse | Lattice automatic with reuse false | Lattice automatic |
| native | Native event execution | Lattice automatic |
| forced | Fastest of the four fixed Lattice strategies | Lattice automatic |
| best | Fastest eligible fixed method including extra return and prior feedback controls | Lattice automatic |
| bestPrior | Same fixed panel | Helix automatic |
| bestWithoutCache | Same fixed panel | Lattice automatic with reuse false |
| compile | Fastest of native, orbit and hierarchy | Lattice feedback with fallback |
| direct | Helix feedback with fallback | Lattice feedback with fallback |
| joint | Accepted Helix feedback | Accepted Lattice feedback on the same graphs |
| anchor | Tighter bounded return rule | Lattice automatic |
| host | Faster C++ control | Lattice automatic |
| hostWithoutCache | Faster C++ control | Lattice automatic with reuse false |

Fastest always means choosing a single method in hindsight for the entire block per graph, using observed medians. The specialized C++ kernels participate exclusively in the two host metrics. An ill-advised discovery attempt remains part of the measured interval. Comparisons concern complete answers on this sample and host. They give no universal rate of simulated clocks per physical second.

## Independent checks

The literal reference advances one tick at a time, using scalar matrix products on the old digits. It samples all emissions before applying commands in declaration order. It independently checks the count of each wire by subtracting its initial pulse quotient from its final quotient after phase adjustment. All JavaScript answers, including warmups, must agree on the complete state and null hit. Native executions must each report zero skipped ticks. Warm methods receive an additional request 37 ticks beyond their measured endpoint. Automatic plans also receive a low-digit edit at a changed horizon, the restored input at the predecessor tick and a return to the original request. All these extra queries run outside timing. Deep reset endpoints receive a second check from Strata's independent chain formula.

The JavaScript reader regenerates the workloads, checks all answers and replays the deterministic choices. Fresh blocks replay a warmup and one fresh sample. Each recorded fresh decision must equal the decision on replay. The reader repeats every warm invocation to test evolution of the selector state. It checks both the per-query routes and Lattice request, trial, decline, anchor and failure deltas. It checks sample shapes, elapsed time bounds for nested costs and all summary calculations. Thirty-seven corruptions test this reader, including a plausible alternative route, a false acceptance and reordered edited deadlines.

The Python reviewer reconstructs the feedback and phase declarations, deadlines and complete digest of each such program. In a pair, the first occupied tick equals the shorter active delay. The next occurs at the sum of the delays. This alternating pattern repeats because every completion resets the other station before recovery. Thus the occupied count is twice the quotient by the sum plus one if the remainder reaches the shorter delay. In a phase ring it is four times the quotient by the sum of delays plus the number of successive partial sums reached in the remainder. These calculations check the reported native counts. The reviewer also checks return-law arithmetic on pairs, regenerates edited durations for all three affected groups and checks that the large relay periods trigger the predicted Helix refusals. It recomputes the comparisons with sixty-digit decimal arithmetic and challenges the calculations with fifteen corruptions. The relative tolerance of six parts in ten billion applies to the ten-significant-digit score presentation. Integer state comparisons remain exact. Published hashes and validation protect consistency and reproducibility. Absolute timing accuracy still depends on the runtime, scheduler and hardware.
