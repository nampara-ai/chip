# Concord results

[SDK](README.md) · [Mathematics](sdk/Signal.md) · [Protocol](Protocol.md) · [Race](review/Timing.md) · [Latency](review/Prices.md) · [Activity](review/Activity.md) · [Independent trial](transfer/Protocol.md)

Concord recovered **23 of the 24 historical losses to Phase** in the registered first process. Both repeats recovered all 24. On a fresh draw from the same families it won 47 of 48 paid comparisons at a geometric mean speedup of **4.32×**. All 106 fresh full-state queries at **one quintillion ticks** matched their reference answers. Median time from a fresh declaration to the first result was **19.52 ms**, including compilation and selection. The maximum was **100.74 ms**.

These measurements concern closed Mosaic machine networks. The contract specifies an entering state, virtual tick budget and optional first-pulse watch. The compiler can derive the exact state through the complete final batch. External observations require their own queries. The timings measure latency on one host. Instruction throughput on a physical chip and arbitrary application performance remain open questions.

## Scheduling

The [first freeze](https://github.com/nampara-ai/chip/commit/a8b21f3c419a823ca20aec7d487d974c056402d4) binds the parent manifests, compiler, SDK, generators, measurement and review rules. GitHub readback matched all 30 files before the OS supplied the fresh seed. [Raw scheduling records](https://github.com/nampara-ai/chip/commit/d6f1299cb3555cbb07209dbd238b35a07fc5b60b) preserve three historical and three fresh processes. Each paid sample covers one plan and four queries. The ratio uses paired six-round medians, then a geometric mean across histories. Historical and fresh panels use related histories. Each process ran on logical CPU 3 of a shared Xeon Platinum 8573C host with Node 24.24.0 and one OpenMP thread.

| Process | Original losses recovered | Invariant still lost, Concord won | Fresh wins vs Phase | Fresh Phase / Concord | Fresh Invariant / Concord | Fresh native / Concord |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 23/24 | 15/16 | 47/48 | 4.323× | 3.475× | 10.430× |
| 2 | 24/24 | 15/15 | 47/48 | 4.495× | 3.294× | 10.888× |
| 3 | 24/24 | 19/19 | 48/48 | 5.074× | 3.539× | 11.868× |

Eight of the original losses went away for Invariant itself in process one. The contemporary comparison therefore carries particular weight. Historical ID 26, a changed hidden-coordinate history, cost 974.336 µs for Concord and 957.093 µs for Phase by the registered medians. The other historical loss across all shared processes was ID 48 in the third process, on the complementary panel. Fresh losses were IDs 6 and 5 on the same pair graph in different processes. Each fresh process won every retained shared comparison against Phase. The separate memory family recorded 12/12 paid wins on both draws in all three processes.

[Paired](sdk/Paired.md) compiles the short control recurrence separately from the private payload schedules. [Kernel](sdk/Kernel.md) finds one- or two-dimensional coordinates and solves each block on its own clock. [Forget](sdk/Forget.md) discards a proven irrelevant prefix for suitable row matrices. The [per-family report](review/Timing.md) includes every reversal, method and route.

## How much work did these histories contain?

Across three processes, all 318 fresh-plan answers at one quintillion ticks finished within 101 milliseconds. The [raw measurements](https://github.com/nampara-ai/chip/commit/2ff9c1fae9e4dfa43a609d45d72c9cfbaf707936) and [summary](review/Prices.md) cover setup, seven automatic deadlines per program and one bounded direct call. The primary process median on retained requests at one quintillion plus one was 3.82 ms. At $2^{3072}+331$ the median was 6.22 ms. Every result was checked, including ages, counters, payloads and hits. These are three passes over the same 106 systems.

The [post-measurement activity audit](review/Activity.md) independently recomputed control paths and selector counts and executed the last tick natively from the reference predecessor on all 106 graphs. At least 24,982,300,789 logical row completions and 4,240,354,659 wire deliveries occurred per graph. For all 36 Signal and eight long-order graphs the joint controller, age and selector vector cannot repeat before the deadline, even after excluding the monotonically increasing totals. The remaining 62 graphs have shorter joint clock periods. Logical event counts include simultaneous events and writes that may leave a value unchanged.

At 200003 ticks the retained automatic path won 64/106 against the direct event scheduler in the first process. All 18 observers and 24 of 36 Signal graphs lost. The automatic call was first and the explicit native call can include lazy setup. Short-deadline selection remains an important weakness. The short native comparison places no measured bound on native performance at a quintillion ticks.

## Exact cancellation

[Signal](sdk/Signal.md) computes the actual increment of each ordered packet on all sixteen inputs. It closes the necessary observations under the row matrices, derives a dependency graph and weights overlapping groups so that every original increment appears exactly once. The autonomous evolution must have total weight one as well. A concrete fixed test has four leaves that share one cause. Their sum requires subtracting three copies of that cause's isolated run. The reconstructed answer matches the independent concrete-pair reference even at a 4089-bit deadline.

Concord also composes ordered operations in tables indexed by an observation and a clock phase. Euclidean division compresses a long merge of two event streams, including the order of coincident operations. The number of relevant incoming observations, selector phases and schedule structure control the cost. Full state recovery also needs the affine transport of all remaining digits.

| New panel | Invariant admitted | Batch admitted | Concord admitted | Verified Concord answers | Native comparisons |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Signal](evidence/signal.json) | 24/36 | 24/36 | 36/36 | 684 | 390 |
| [Grid](evidence/grid.json) | 0/24 | 0/24 | 24/24 | 528 | 304 |

Admission here means an explicit feedback law. The panels used the same fresh key as the 106-program timing study. Signal's [reference](sdk/SignalTests.md) uses the generator's private blocks and full payload impulse sums. Grid's [reference](sdk/GridTests.md) works on complete local states with ordered runs. All 24 order-reversal controls changed the expected digit. Native checks include 12 and 24 scaled systems respectively. Earlier Batch panels reproduced the exact saved summaries for both 24-graph draws and the 48-graph interleaving trial.

The implementation reconstructs proof descriptions using the same compiler. The mathematical argument and external references supply separate checks. All [15 seeded faults](evidence/faults.json) failed via assertions, including lost cancellation, wrong phase and tie order, premature forgetting, a corrupted matrix exponent and stale selector state. Development exposed missing watch-boundary coverage and an unnecessary factor in a proposed faulty exponent. The frozen tests include the exact watched tick and a required period factor. Controls before and after corruption matched. JavaScript and Python reviewed the race data. Corruption tests can detect inconsistent records. A coordinated forgery of durations and corresponding statistics is outside their scope.

## Independent trial and second freeze

An independent author used the public specification to design [a new trial](transfer/Protocol.md) after the Concord freeze. The [registration](https://github.com/nampara-ai/chip/commit/60eef8e69bd5bd7fbe1476a7b8597fa439398aca) preceded the key. The [original published record](https://github.com/nampara-ai/chip/commit/c584832fc4af79ddbdf1d38d9f3891aecc651402) contains **16 admissions and eight refusals**. Six of eight Fibonacci-ratio networks, seven of eight sparse systems and three of eight dense systems passed. Two reached the space limit and six reached the work limit. The reference evaluated all 504 requests. Every admitted program matched the independent comparisons. Each program also received bounded native checks. The reference reconstructs complete overlapping triples on Fibonacci clocks and uses literal chronological events through a proven recurrence for the multirow clocks.

### What cancelled

The [Lift extension](lift/README.md) proves a uniform cancellation for any lap formed from affine rows, additions, XORs and assignments. Compute the binary matrix M that transports the first differing bit of two payloads. If its powers first stabilize into a repeating sequence after a steps with period r, every four-bit payload has entered a cycle after at most 4a laps, and its period divides 16r. The proof adds two successive differences. After alignment they have the same low bit, so adding them cancels that bit. Four such levels suffice. This permits a bounded number of actual lap evaluations with exact endpoint counters.

All sixteen original sparse and dense systems had binary index zero and order one. Thus at most fifteen whole laps plus the prefix and remainder suffice for any deadline. A separate example attains both the transient and period bounds with index one and order three. The second solver infers a different affine transport for each selector phase and uses a shared tree of ordered products for random access. On the most expensive Fibonacci clock cases, a three-digit observation that could require 512 keys fits in 64. Three independent eight-way choices give 512 combinations. Three four-way choices give 64. The compiler derives the residual periods by exhaustive digit arithmetic.

Lift answered all 24 [original trial programs](evidence/repair.json) after the repair. We knew those cases during development. The [second freeze](https://github.com/nampara-ai/chip/commit/884fb6a2f7902a67883d8c0e29de321b011e4311) bound the extension, tests, matching rules and measurement protocol before a fresh OS key. [Ten additional mutation controls](evidence/lift-faults.json) each provoked an assertion. The digit fitter checked 2304 ordered pairs of primitives and 491520 congruent input pairs.

### Fresh parameter draw for Lift

The explicit [timing study](lift/Timing.md) includes plan creation, feedback discovery and the first complete state at one quintillion ticks. It uses three fresh-process passes over the same new 24 graphs. Medians are in milliseconds. The retained queries use the same entry. The deep query spans $2^{2579}+10^{18}+37$ ticks.

| Process | Paid median | Maximum | Retained +1 | Retained deep | At least one second |
| --- | ---: | ---: | ---: | ---: | ---: |
| [1](evidence/trial1.json) | 21.316 | 174.919 | 1.176 | 2.681 | 0 |
| [2](evidence/trial2.json) | 23.477 | 229.812 | 1.398 | 3.094 | 0 |
| [3](evidence/trial3.json) | 17.632 | 133.824 | 1.015 | 1.685 | 0 |

All eight Fibonacci cases used phase-dependent tables. Those builds were expensive, with a first-process paid median of 98.31 ms. The sixteen multirow cases used the binary matrix bound. Sparse and dense paid medians were 14.28 and 9.09 ms. At this size host variation and runtime warmup matter. The program order was fixed.

The [fresh original](evidence/unextended.json) again admitted 16/24. [Lift](evidence/extended.json) admitted 24/24 with matching declarations and reference digests. All 504 explicit comparisons and 72 automatic requests matched, including activity on either side of period boundaries and at the largest allowed absolute tick. The reviewers checked 344 direct native comparisons, 13 timing-driver answer mutations and 23 ledger mutations per file. [Raw timing and transfer evidence](https://github.com/nampara-ai/chip/commit/cdad23cead2b86d1ca83d2af9db93101e5e372be) also covers fresh [Signal](evidence/unseen-signal.json) and [Grid](evidence/unseen-grid.json) draws. Lift accepted all 60. Those drivers retain the candidate label Concord when the [adapter](lift/panels.sh) substitutes Lift. These are new parameters from known families. Neither implementation reads a family label or an expected answer.

The two timing studies have different entry points. The Phase comparison and 106-program results belong to frozen Concord. Lift is an optional extension for the additional 24-program explicit build and query study. Compare coverage using identical inputs. The speed figures describe each registered panel independently.

## A new family after the Lift freeze

A second independent trial author designed [24 additional networks](outside/Protocol.md) from the public contract after Lift froze. The [trial registration](https://github.com/nampara-ai/chip/commit/c4ba259a42fe30a0cdd586608c05e139c2380296) preceded a fourth random key. These graphs use competing simultaneous jumps, a return jump to restart one of the clocks, simultaneous assignment and XOR, nonlinear input and digit faults. Receiver widths ranged from six to sixteen digits. The binary indices were positive, with values reaching twelve. Orders included 3, 7, 15, 31 and 63.

All [24/24 programs](evidence/outside.json) used the finite method. The independent literal interpreter checked **1296/1296** results, including 648 changed-input requests and 288 observed hits. It stepped every tick up to a repeated full control, selector and payload snapshot at a sampling boundary, accounted for repeated changes in cumulative counts and executed the remaining prefix. All 24 order controls were sensitive. The checker rejected 24 altered claims and 48 invalid requests.

The [supplementary period check](review/Bounds.md) verified 48 independent recurrences against the theorem. Every measured lead fell within the predicted bound. Every measured period divided the corresponding predicted return interval. A one-bit starting edit changed the measured lead or period on five programs. This comparison uses the complete payload on both inputs and checks the relationship between two independent calculations.

## Reproduce and interpret

Use Linux with Node 24, Python 3, GNU Make, a C++17 compiler and the tools described in the [SDK](README.md). From the repository root run

~~~sh
cd Hyper-ID4/experiments/concord
make -f Release.mk -j4 replay-all
~~~

This builds the worker, checks all manifests, regenerates the fixed and independently drawn trials, verifies the recorded timing ledgers, compares the deterministic outputs byte for byte and regenerates the four reports. Run `make parent` separately for the full frozen Invariant and Batch replay. Timing review reconstructs expected results and independently recalculates scores. Wall time varies from run to run. The original timed commands refuse to overwrite saved samples.

The generalization is conditional on a proved clock schedule, limited observations or a tractable binary derivative. Some programs can exceed the work, memory, clock, alignment or observation limits. The bounds prove statements about the mathematical model. The implementation is tested with independent executable references, mutation controls and replay. A machine-checked formal verification of the complete runtime remains open. The next practical targets are reducing the price of phase table construction and improving short-duration selection on observers and nonlinear networks.
