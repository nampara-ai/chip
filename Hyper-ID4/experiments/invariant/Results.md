# Invariant and Batch results

[SDK](README.md) · [Receiver proof](sdk/Observer.md) · [Ordered floor sums](sdk/Floors.md) · [Clocks](sdk/Trajectory.md) · [Selection](sdk/Policy.md) · [Batch](batch/README.md) · [Detailed timings](review/Timing.md) · [Batch timings](review/Batch.md)

Invariant answered the full state at **one quintillion ticks** on all 46 fresh programs in the registered speed panel. The first process took a median **18.55 ms** including compilation and a maximum **92.66 ms**. The most expensive first answer across the three processes was **103.16 ms**. The program, initial state and mathematical observation contract determine what each answer means. This measures time to one requested endpoint on structured Mosaic networks. A workload requiring a trillion individual observations would incur the cost of providing those observations.

## Activity through the endpoint

A [post-study check](review/Activity.md) regenerated the first full answers and independently counted guest row completions and wire deliveries. The 18 Observer networks completed 705171056709708636 to 1085019326166554410 rows each. The 20 Trajectory networks completed at least 1819155844155844157 rows each across several machines. Even the slowest-clock group had at least 43847913711 completed rows and 4284770373 deliveries per program. These are logical event counts. Several rows can complete at one tick.

In the eight long-order cases, each single-row source issues one delivery every fixed number of ticks. Any return of the receiver clock and all four labeled delivery phases must be divisible by all five periods. The smallest least common multiple across those cases exceeded $4.17\times 10^{39}$ ticks. A query at $10^{18}$ ticks therefore precedes even the first such full return. Short local recurrences and algebraic aggregation remain possible. The counts and this bound leave open the period of a smaller observable such as one output digit.

## Timings

The three processes used the same inputs on one pinned logical CPU of an Intel Xeon Platinum 8573C, Node 24.24.0, Linux, OMP_NUM_THREADS=1. The [protocol](Protocol.md) fixes time boundaries, denominators and order. The protocol allows variation in host load. These repetitions show run variation on this host. They provide no population confidence interval. Every first answer used a fresh plan and session, with code and runtime warming across graphs. No timed first answer reused a prior endpoint.

| Panel and quantity | First | Repeat 2 | Repeat 3 |
| --- | ---: | ---: | ---: |
| 46 fresh, median first query in ms | 18.55 | 18.29 | 16.09 |
| 46 fresh, worst first query in ms | 92.66 | 90.22 | 103.16 |
| Retained, median at 10²⁴ + 91 in ms | 1.14 | 1.33 | 1.74 |
| Retained, median at 2³⁰⁷² + 331 in ms | 2.97 | 2.31 | 2.48 |
| 24 fresh Batch cases, median first query in ms | 61.42 | 63.65 | 71.72 |
| 24 fresh Batch cases, worst first query in ms | 236.79 | 206.72 | 145.57 |

All first queries in this table use exactly 10¹⁸ relative ticks. The 24 Batch cases use a second compiler, generator and key. They include the front end, checking the rewrite, any second compilation and the actual default automatic request. There were zero one-second misses in both panels. The much larger deadlines in the table used an already established Invariant session. Integer size and program structure still matter.

For the separate 200003-tick diagnostic on the 46 fresh programs, the primary process recorded medians of 15.925 ms for direct native event scheduling with zero skipped ticks and 0.602 ms for the retained automatic session. The geometric mean paired advantage was 9.143× with eight losses. The automatic call went first on each graph. Compilation is excluded on both sides. There is no measured native comparison at one quintillion ticks.

### Automatic scheduling

| Reference time divided by Invariant time | First | Repeat 2 | Repeat 3 |
| --- | ---: | ---: | ---: |
| Phase, 48 paid histories | 1.088 | 1.092 | 1.193 |
| Residue, 48 paid histories | 1.981 | 1.839 | 1.968 |
| Native, 48 paid histories | 3.890 | 3.453 | 3.857 |
| Phase, 60 paid histories including memory | 1.090 | 1.105 | 1.188 |
| Phase, retained shared panel | 1.991 | 1.708 | 2.111 |

Each paid history includes a fresh plan and four requests with changing deadlines. The [study](sdk/Selection.md) uses medians of six samples followed by geometric means of paired ratios. Invariant won 24, 23 and 26 of the 48 comparisons against Phase. The first process won all 12 linked histories, using sparse delivery there and averaging 3.656× Phase. The other three shared family ratios were 0.672 for pair, 0.832 for hidden and 0.685 for singular. All three stayed below one in both repeats. Pair used the inherited orbit and feedback routes. The broad cost of extra planning and the timing variation both need attention. A useful next experiment would price the one-row specialization, trajectory planning and direct sparse execution separately on identical prefixes.

## Coverage

The [first freeze](https://github.com/nampara-ai/chip/commit/6a579fe05af3a404220eb26f65efce150adeb09e) includes the new math, SDK, generators and scoring rules. The [raw timing files](https://github.com/nampara-ai/chip/commit/b9642a90fe96f98322f48fbd5e46baafb0c24f7f) preserve all six processes.

* [Observers](evidence/observers.json) earned 18/18, 270 original comparisons and 36 restart comparisons. Ninety original queries used large horizons. The independent reference retains the generating coordinates. Frozen Residue refused all 18. The new method finds a projector from the actual rows, transports every discrepancy through the remaining rows and checks exactly which discrepancies vanish. Each admitted receiver has a proven bound on how many final laps suffice to restore the complete payload.
* [Independent clocks](evidence/clocks.json) earned 20/20, including 680 bounded, 40 long and 80 giant answers. The references also checked 40 starting lifts. All 60 unsupported controls and 40 altered claims were rejected. Each small payload block gets its own clock alignment. The critical cost is the largest required local schedule and state space along with the sum of work across all blocks.
* [Long orders](evidence/long.json) earned 8/8 and 88 exact answers including 40 large ones, with 48 native confirmations and eight rescaled checks. Receiver orders were 84, 140, 132 and 180. These exceed the short-order search limit. The implementation recursively sums matrix-weighted deliveries. The independent oracle uses permutation histograms. Frozen Residue refused all eight.
* [Historical transfer](evidence/historical.json) rose from [12/18](../residue/evidence/transfer.json) to 18/18 with the same original inputs and expectations. All six prior persistent failures passed. The new total includes 216 law comparisons, 108 at large deadlines and 126 bounded native checks. Those six failures informed development.
* Legacy campaigns retained 40 admissions on 48 Spectrum cases, 12/12 mixed, 12/12 moving, 18/18 earlier transfer, 29/32 Memory and 12/12 Tail. The [dense panel](evidence/dense.json) checks 156 two-bit observations, with partial payload scope.

## What escaped the first freeze

An independent author used the public specifications and black-box development calls to construct [new moving coordinates](transfer/Protocol.md) after the compiler freeze. The [registration](https://github.com/nampara-ai/chip/commit/3e2d448bc69048f89409090c25fab86278a68c4c) preceded a second key. The original [score](evidence/transfer.json) is **16/24**. The compiler delivered 96/144 answers, including 32/48 distant answers. The eight remaining graphs each received a tape-limit refusal. Every accepted comparison agreed. There were 96 native checks covering all graphs.

The difficult stratum sends a sequence of simultaneous writes to one digit. Individually the XOR actions affect the persistent observation nonlinearly. Their combined function with the intervening operation has a simple exact form. The [Batch extension](batch/README.md) evaluates ordered groups with identical selectors on every four-bit input. It preserves every counter and checks that no conflicting action is crossed. Among all 110592 ordered triples of primitive commands and operands, 91264 reduce to a primitive and 19328 have no such representation. The [fixed tests](evidence/batch.json) checked both classes.

The original [refusals were published](https://github.com/nampara-ai/chip/commit/f9e93b73a274366f6cffc2e0d0fc788ecd6f3b24) before the [extension freeze](https://github.com/nampara-ai/chip/commit/03d564117275b9f15b58b0d66735f0631fc6762b). The [repair replay](evidence/retest.json) scored 24/24. A third key gave [16/24 for Invariant](evidence/newBase.json) and [24/24 for Batch](evidence/newBatch.json), with matching inputs and reference digests. The extension answered all 144 queries including 48 unwatched distant deadlines on each draw. These are known-family measurements.

A second independent author designed a [four-family trial](trial/Protocol.md) from public contracts. The [registration](https://github.com/nampara-ai/chip/commit/a4082ef640854673a63283b69a3efb64cab6db08) preceded the fourth key. All [48 cases](evidence/trial.json) passed, twelve each for inverse sequences, overwrites, residual actions and intervening selectors. Automatic execution, explicit feedback and reconstructed feedback each matched 336 answers, including 10¹⁸ and 3073-bit deadlines. There were 192 native checks and 240 rejected mutations. The reference detects exact repetition of two digits at common schedule boundaries. These small joint schedules also admit other strategies. This panel tests correctness of the front end under new combinations.

## Confidence and replay

These are constructive mathematical proofs under the stated machine model and engineering tests of the implementation. The imported receiver and trajectory certificates use shared reconstruction code. Batch adds a separate interpreter for validating the replacement. The references compute expected results by other algorithms. The [arithmetic tests](evidence/algebra.json) include every 2×2 matrix modulo sixteen, 603456 scalar cases, 37850 weighted cases and powers with 8193-bit exponents. The [fault exercise](evidence/faults.json) required assertion failures for 15 independent compiler changes and clean controls before and after. A development check caught the JavaScript signed-zero representation of a successor and SET value. The new full-state routes normalize those fields and the fixed tests cover the regression.

Publication uses a verified local subset containing the experiments, dependencies and checks, with GitHub trees applied to the full parent. Each freeze was checked against remote blob identifiers before drawing its OS-random key. All four keys are preserved. No key was replaced. The hardware and timing data come from the same host. Ledger checks detect inconsistent edits. They cannot authenticate a maliciously manufactured set of internally consistent measurements.

An initial parallel replay started report generation before its output directory existed. The release target now declares that dependency.

From this directory run `make -f Release.mk replay-all` with Linux, Node 24, Python 3, Make and a C++17 compiler. The target checks manifests, builds the native worker, recomputes 23 deterministic ledgers, verifies nine timing records and regenerates both timing reports and the activity diagnostic. Run `make parent` for the original Residue and Phase replay. Keep new measurements in a separate checkout. The saved records are the published observations.
