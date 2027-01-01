# Helix results and replay

Helix compiled all 24 previously declined feedback origins from Strata's transfer test. It compiled 95 of 96 new networks and every one of 48 independently designed relay networks. The remaining network exhausted a declared search budget. All requested comparisons passed, including the bounded queries on that network. The main speed gains were on feedback requests. Fresh deep chains regressed in two timing runs out of three.

## What the compiler established

* [Transient bound](sdk/Anchor.md). An affine lap on w four-bit digits reaches its stable image within 4w laps. Each strict shrink at least halves the image. A shift with a single doubling attains that bound. The compiler checks the control prefix B and period P, then tries the earlier of the native checkpoint and B + 4wP using the widest independent block. It rechecks the full dynamic return by ordinary native execution and preserves the additive counters. The guarantee is on residual work.
* [Feedback](sdk/Feedback.md). Timers, jumps and pulse residues determine a repeatable ordered schedule even when payloads keep changing. For an entire lap F made of supported operations, changing a payload x by 4z changes its result by 4Dz modulo 16 for a fixed matrix D. This includes every constant XOR. The low two bits evolve independently. Once they return, the upper two bits follow an affine map on that class. If the low orbit has prefix a and period p, a + 2wp laps suffice for that block to reach a periodic trajectory. Each machine can use its own period. Simultaneous emissions, restarts, watch stops, partial laps and counter translations are included in the observation contract.
* [Selection](sdk/Policy.md). The planner validates machine declarations up front, defers optional Strata work, estimates residual batches at the requested deadline, reuses guarded laws and remembers declines at each budget. Graph structure, workload size, measured work and anticipated reuse guide prices. No benchmark identities or answer tables enter the engine. The selection thresholds are heuristics. Every path retains its own correctness checks.

On the known Strata outlier, the original full-state checkpoint was tick 245,751. The executable bound produced 861. Strata's earlier offline derivation gave 846 with a different control checkpoint. Even at 861 the long request still left 6,545 batches. The session chose native recurrence once and the feedback law on the next two calls. [All 16 known pairs](evidence/prior.json) are development controls.

## Freeze and evaluation

The [parent](https://github.com/nampara-ai/chip/commit/f3bf18c1838701325de85dbfd42815ffe2d65e3c) remains intact. The [Helix freeze](https://github.com/nampara-ai/chip/commit/478c2d7354226bd1ff1143a76e8bbae24293b0f9) published the implementation, checkers, experiments and [protocol](Protocol.md) before the [first draw](evidence/SEED). Its tree is `71eb5ee1958778356d803b5ebcaeb70734e4dc54`. The developers knew these generator families. The [primary results](https://github.com/nampara-ai/chip/commit/fe2ce952a2be1c4c03d45b6980c65a6e0920827b) and both repeats preceded the [independent protocol freeze](https://github.com/nampara-ai/chip/commit/cc9f756ca02b41f231a4ff92b982786d9fc57195). A separate evaluator designed the [relay family](transfer/Protocol.md) from public guides after the compiler freeze. Its [second draw](evidence/TRANSFER_SEED) followed publication and verification of the relay checker.

| Panel | Observed result |
| --- | --- |
| [Known feedback](evidence/legacy.json) | 12 networks × reset and edited origins. All 24 compiled, 1,092 original comparisons and 48 additional checks at durations of at least 2²⁵⁰ |
| [Fresh campaign](evidence/campaign.json) | 64/64 required and 31/32 exploratory graphs compiled, including 47 nonlinear cases. 1,488 queries, 8,307 comparisons, 112 wide endpoints |
| [Independent relays](evidence/transfer.json) | 48/48 compiled and reimported. 7 to 28 machines and 31 to 148 links. 768 observations, 2,304 matching answers, 5,392 checks |
| [Fixed checks and mutations](evidence/sensitivity.json) | 8,300 anchor checks, 4,096 finite orbits, 24,576 endpoint checks, 1,024 lap laws, 16/16 seeded faults caught |

The [primary reference](sdk/Campaign.md) checks full states, ordered deliveries, counters, watches and resumption. It cross-checked 56 projected trajectories against 2.8 million literal ticks. The relay reference calculates cohort appointments and enumerates paired digit trajectories, separately checking short intervals tick by tick. It covers competing jumps and waits scaled by a million with durations through 4,096 bits. Its coupled payload pairs are a structured family. Neither panel is a probability sample of all programs.

One phase mutation escaped its assigned test during development. An even divisor and all eight initial phases closed the hole before freezing. [The audit](sdk/Sensitivity.md) records the miss, the revised tests, 14 assertion failures and two runtime consistency failures. The timing reviewers challenge 28 JavaScript mutations, ten Python mutations and six changes to the varying-deadline records. A successful check establishes agreement on its tested domain. The mathematical arguments assume the documented machine semantics. The implementation has no end-to-end machine-checked proof.

## Elapsed time

One pinned logical CPU numbered 3 on an AMD EPYC 9V74 host, Linux 6.18.64, Node 24.24.0, GCC 14.2.0, one OpenMP thread. Three sequential fresh processes measured the same 40 networks. Each recorded 3,872 samples. The [first](evidence/race.json), [second](evidence/repeat2.json) and [third](evidence/repeat3.json) ledgers retain all samples and losing graphs. The unit of comparison is a graph. Each time is the geometric mean of its per-graph medians in microseconds. Ratios divide Strata time by Helix time. Values above one favor Helix.

| Automatic request | Strata µs | Helix µs | Primary | Repeat 2 | Repeat 3 | Primary wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Pairs, five increasing deadlines | 605.39 | 227.54 | 2.661× | 2.462× | 2.460× | 15/16 |
| Pairs, first long endpoint | 467.18 | 186.03 | 2.511× | 2.402× | 2.469× | 16/16 |
| Pairs, warm | 48.69 | 35.85 | 1.358× | 1.428× | 1.460× | 11/16 |
| Rings, five increasing deadlines | 982.32 | 288.66 | 3.403× | 2.897× | 2.929× | 8/8 |
| Rings, first long endpoint | 644.08 | 209.56 | 3.074× | 2.997× | 2.921× | 8/8 |
| Rings, warm | 56.68 | 45.54 | 1.245× | 1.379× | 1.185× | 4/8 |
| Deep chains, first | 2,593.23 | 3,134.59 | 0.827× | 1.094× | 0.809× | 3/8 |
| Deep chains, warm | 138.58 | 144.65 | 0.958× | 0.978× | 1.102× | 3/8 |
| Short, first | 507.36 | 127.22 | 3.988× | 3.985× | 3.099× | 8/8 |
| Short, warm | 4.31 | 4.32 | 0.998× | 0.997× | 1.010× | 5/8 |

[Timing rules and denominators](sdk/Timing.md) specify rotating order, warmups, fresh construction, method controls and the 54 comparisons. Fresh samples include plan creation in an existing process. Warm automatic plans can still learn. These are application query costs on one shared host.

**Attribution.** Both automatic methods used native recurrence on every first long pair and ring request. The five-deadline sessions used native execution and recurrence exclusively. Helix defers unused setup and changes dispatch between these methods. The numbers measure those combined changes. On warm pairs Helix used 63 bounded returns, 42 feedback laws and seven recurrence queries. Forced feedback beat the fastest of native, recurrence and hierarchy by 1.15× on warm pairs and 1.17× on warm rings. It lost every fresh comparison in both groups. The inherited hierarchy accepted all eight deep chains. The flat feedback builder accepted one, and its fresh route including failed attempts averaged 112,249 microseconds.

**Transient experiment.** The same frontend supported both return methods on all 16 pairs. The bound moved 14 checkpoints earlier and reduced replay work on ten. Summed residual batches fell from 17,796 to 8,724, a 51.0% reduction. Warm time went from 33.34 to 27.57 microseconds, a 1.21× gain with nine wins. Repeats gave 1.24× and 1.19×. Fresh time went from 245.58 to 318.89 microseconds, about 30% longer. Both repeats also lost on first use.

**Remaining selection cost.** The best fixed method per graph chosen in hindsight from the four preregistered routes took 84.2% of Helix automatic time on increasing pairs and 88.7% on warm pairs. Including the two return strategies lowered the latter to 65.9%. The faster of the two specialized C++ kernels took 83.1% of warm automatic time on pairs and 60.2% on rings. These controls exclude JavaScript integration. Host variability changed the direction of the pair comparison in one repeat.

**Changing deadlines.** A [separate panel](evidence/sequence.json) used twelve new instances of the earlier nonlinear family. Seven sessions per method per graph included construction and eight varying requests with altered origins and high digits. All twelve compiled. Helix used feedback for all 672 measured automatic answers. Strata took 9,188.57 microseconds per session and Helix took 5,321.86, a 1.73× improvement with eleven wins. Forced feedback took 5,185.81 and forced recurrence took 4,966.22. Automatic selection still cost 7.2% over recurrence here.

## The remaining mesh

Mesh 77 hit the 32,768-batch limit. All 65 bounded comparisons passed. Its wide endpoint remains unclaimed. [Post-freeze analysis](review/Phases.md) predicts a full control return at batch 40,669. Two payload links introduce factors of two and three at different receivers. The longest individual schedule would close by batch 25,426. A literal scan verified the first return and two consecutive local operation lists for each of 201 receivers across all 32 meshes. The frozen score still includes the refusal. Admitting a graph requires checking the other resource budgets too.

## Reproduction

From this directory on Linux with GNU Make, GCC, Python 3 and Node 24 run

~~~sh
make parent
make -f Release.mk replay-all
~~~

The first command exercises frozen Strata. The second checks [implementation](FROZEN.sha256), [transfer](TRANSFER.sha256) and [evidence](EVIDENCE.sha256) manifests, rebuilds native dependencies, reruns the deterministic suites and both draws, validates the measurement records and prints the [independent calculations](review/report.py). Use `make measure CPU=3` with an available CPU number for new physical timings under the build directory. Times vary. State comparisons are exact.
