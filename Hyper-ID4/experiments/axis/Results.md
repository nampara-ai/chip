# Axis results

Axis recovered 40 of 48 held-out graphs that exhausted Lattice. It found a reduced executable basis on 13 of those 40. Its largest measured benefit in the primary changing-input experiment came after construction. Paid compilation and automatic decisions have substantial headroom.

## Publication order

* [Lattice release](https://github.com/nampara-ai/chip/commit/847b039bd1095e9055dce369f2311b3bdf41f245)
* [Axis freeze](https://github.com/nampara-ai/chip/commit/8e95a7dba4b1dcd2e822e19376fb486516233130) with tree bb42adde2923e790109fc1fe94f83afdd02d58d4, [compiler manifest](FROZEN.sha256) and [protocol](Protocol.md)
* [Primary evidence](https://github.com/nampara-ai/chip/commit/34aaae7cb06361075c4a9a061f4119d246e20210), [first key](evidence/SEED), [correctness](evidence/campaign.json) and [first timings](evidence/race.json)
* [Exploratory deadline registration](https://github.com/nampara-ai/chip/commit/c2ccc22718a9f8dd827c7acdd8438cf6ce78a635), [design](review/Horizon.md)

The GitHub connector applied each change to the preceding repository tree. The local workspace used a verified subset containing the experiment sources and dependencies. The release checks compare Git blob identifiers and SHA-256 manifests. The compiler and primary instruments stayed fixed after the first registration. The primary generator families were known during implementation. The instances were drawn afterward.

## What the compiler learned

In a dense receiver the value of a digit can affect every physical register. The compiler follows a unit change as a vector, and finds all its possible linear images in each clock phase. A vector can reach the destination through several paths whose contributions cancel exactly modulo sixteen. A change can also reach a destination and leave the relevant nonlinear increment invariant. In each case the compiler can remove a dependency. The [proof](sdk/Coordinates.md) states the exact test and its limits.

The compiler then runs a recursively closed set of predecessors for each effect. The same driver can appear in several calculations. Signed coefficients count the shared contribution once. A second pass searches for smaller paired observation and reconstruction matrices. The compiler checks both directions against every row, preserves physical input ports, and advances any complementary affine state separately. Every prefix remains queryable.

| Fresh primary panel | Graphs | Admitted | Reduced to smaller machines |
| --- | ---: | ---: | ---: |
| Mixed dense coordinates | 8 | 8 | 6 |
| Ordered shared-port writes | 8 | 8 | 7 |
| Shared driver | 8 | 8 | 0 |
| Nonunit changes | 8 | 8 | 0 |
| Singular maps | 8 | 8 | 0 |
| Connected controls | 8 | 0 | 0 |

All 48 Lattice attempts exhausted the tape allowance. Axis handled the eight connected controls through bounded fallback. One twelve-digit receiver became six two-digit machines. Another became four three-digit machines. The thirteen reductions cover the subset where this implementation found a paired basis. Other successful graphs used overlapping or full-width calculations. No theorem requires this search to find every possible change of coordinates.

The [primary oracle](sdk/Campaign.md) compared 992 requests across 3,080 route executions, including 200 giant requests, 40 forced fallbacks and eight order reversals. It checked 440 overlaps between independent calculations. It enumerated 267 module instances with 169,320 members summed across instances and rejected 213 import mutations and 40 separate cardinality corruptions. All comparisons passed. The checks include changed high bits, arbitrary clock stops, watches, resumed execution, interventions and the final legal 4,096-bit absolute date.

## Ordered clocks and regression tests

On the [old data](evidence/legacy.json), all 48 explicit builds succeeded. The eight old refusals each have two periodic streams on one digit. The [ordered calendar](sdk/Calendar.md) represented a total of 3,207,808 ordered deliveries across eight periods using 146 stored block samples plus function tables, phase arithmetic and prefix products. Those counts describe different units. An independent full-period merge agreed for all 384 large queries across the 16 possible digits. The twelve earlier transfer graphs gave the same 612 comparisons and answer digests as Lattice.

The small calendar test exercises 2,166 configurations, 120,730 endpoints and 5,010 coincident writes. It caught a missing initial run in development. The modular checks include 65,536 membership tests, 356,960 congruence decisions, 768 action checks, all 4,096 directed loop-free graphs on four vertices, and 96 phase schedules. The fixed projected calendar test came from a review finding that the early reduced solver bypassed ordered compression. The review also prompted validation of the public guard predicate on malformed states. Both changes preceded the freeze.

The selection tests compared 1,320 state and event results, including 576 period bounds and 102 cases where the lower bound prevented a futile return search. The isolated negative tests detected [ten solver faults](evidence/faults.json), [nine interpreter faults and five policy faults](evidence/sensitivity.json). The JavaScript reviewer rejected 19 altered ledgers and the Python reviewer rejected 14 mutations on each of three processes. This establishes sensitivity to those faults. Consistent fabricated measurements remain outside what a replay checker can detect.

## Primary measurements

The [protocol](sdk/Timing.md) used one pinned logical CPU 3 on an Intel Xeon Platinum 8573C with Linux 6.18.64, Node 24.24.0, GCC 14.2 and OMP_NUM_THREADS=1. Each process recorded 1,984 samples across 16 programs. The two [additional](evidence/repeat2.json) [processes](evidence/repeat3.json) used the same programs. Each cell is the geometric mean of paired per-program median time ratios. Values above one favor Axis. The first process supplies the primary score.

| Reference time divided by Axis time | First | Second | Third |
| --- | ---: | ---: | ---: |
| **Lattice automatic / Axis automatic, changed** | **0.999×** | 1.086× | 1.195× |
| **Lattice explicit / Axis explicit, hidden changed** | **0.847×** | 1.034× | 1.032× |
| Lattice explicit / Axis explicit, hidden steady | 6.491× | 6.614× | 8.144× |
| Lattice explicit / Axis explicit, linked changed | 0.565× | 0.759× | 0.648× |
| Native / Axis automatic, changed | 1.348× | 1.565× | 1.570× |
| Fastest fixed method per graph / Axis automatic, changed | 0.775× | 0.895× | 0.990× |
| Lattice automatic / Axis automatic, first | 0.936× | 1.104× | 1.024× |
| Lattice automatic / Axis automatic, increasing | 1.052× | 1.055× | 1.180× |
| Lattice automatic / Axis automatic, warm repeated endpoint | 5.060× | 5.394× | 5.275× |
| Same warm comparison with endpoint reuse disabled | 1.056× | 0.944× | 0.832× |

The first changed-input selector comparison split eight wins and eight losses. The four hidden programs all passed the Axis explicit guard-compatible steady test, and all four corresponding Lattice explicit builds refused and delegated. The same applies to the linked controls on both compilers. Thus the direct comparisons include each runner's fallback path. On the eight-request hidden histories, setup and guard changes cost Axis 8.837 ms versus 7.485 ms for Lattice. On steady hidden queries from different states the corresponding values were 80.66 and 523.54 microseconds. Native no-skip steady execution took 386.96 microseconds. These absolute figures are geometric means of per-graph medians.

Automatic mode chose native execution on all 96 primary hidden changed calls. Over all 16 changed graphs there were 192 native, 84 recurrence and 108 feedback calls for Axis. The warm repeated-endpoint speedup includes 80 cache hits out of 80 calls. Every changed and steady history prohibits cached endpoints and suffix shortcuts. Linked cases quantify the real cost of unsuccessful discovery. Timing variation, four graphs per family and correlations within a family limit extrapolation.

## When does building the law pay?

The [follow-up](review/Horizon.md) compares the four known hidden graphs on six guard-compatible starts. It increases each deadline by a factor of 1, 4, 16 or 64. It pays for each fresh plan, turns off endpoint reuse and checks every full answer against native execution. The first [follow-up run](evidence/horizon.json) overlapped another developer's validation process. The [isolated repeat](evidence/isolated.json) ran after that process finished. The [independent summary](review/horizon.py) confirms identical program hashes, answer hashes and route choices across the two runs. The overlap affects the exploratory study. The three registered primary timing processes ran before this development test.

Geometric means of median elapsed milliseconds per six-request session in the isolated process follow.

| Scale | Native | Lattice auto | Axis auto | Axis explicit | First Axis feedback call | Auto speed ratio | Original overlapping ratio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 4.242 | 4.899 | 4.407 | 5.962 | None | 1.11× | 1.17× |
| 4 | 16.357 | 17.371 | 16.047 | 5.729 | None | 1.08× | 1.07× |
| 16 | 59.702 | 61.247 | 14.863 | 4.034 | Second | 4.12× | 3.83× |
| 64 | 236.415 | 237.701 | 6.258 | 3.068 | First | 37.98× | 45.41× |

Both ratio columns divide Lattice automatic by Axis automatic. Axis chose the same first feedback position on all four programs at each scale. At scale four the explicit path already won by 2.85× against native in isolation. The selector deferred all six builds. At scale sixteen it spent one request sampling native work. At scale sixty-four it built immediately. The shortest duration at that scale was 2,129,536 ticks and the longest was 3,889,408. Direct native divided by explicit Axis was 77.05× in isolation and 67.22× during overlap. These speed ratios describe observation latency for these workloads, including build cost. The paid study uses guard-preserving origins, distinct deadlines and four deliberately selected graphs. It cannot establish general throughput or an exact crossover threshold.

The next policy experiment should price an isolated port using the number of delivered effects and projected matrix width. The current model charges for dense physical widths before discovering the smaller basis. The results motivate budgeting a cheap coordinate probe separately and passing its measured ranks to the price calculation.

## Transfer to a moving port

The [transfer design](transfer/Protocol.md) was written after the engine freeze using public documentation and the black-box API. It was [registered](https://github.com/nampara-ai/chip/commit/ea981fdb1035aa0f070262e21b1c8a574b3bb89c) before the [second key](evidence/TRANSFER_SEED). The [full ledger](evidence/transfer.json) records 24 graphs and zero failures.

Five separate controllers target a single physical digit on the receiver. At the five row phases that digit carries five different logical registers. The private coordinates rotate and mix. Six graphs use independently evolving registers. Six use a nonlinear driver whose effects reach four followers. The independent evaluator computes a finite transformation for each register or driver-follower pair and checks every copy of the driver. The program presented to Axis contains neither the logical frames nor these tables.

Axis admitted all twelve, discovered five stages on each, and correctly returned the common timing periods ranging from 286,494,552 to 8,035,757,225 ticks. On each paired control, lengthening a single external row by one tick causes its deliveries to circulate through all five phases. Axis declined all twelve with tape exhaustion and matched the bounded reference. The oracle compared 192 bounded requests through three routes and 180 distant requests through two, giving 936 successful comparisons. The distant checks sampled the predecessor, exact tick and successor of each selected event. They checked the explicit and imported laws. Automatic dispatch was scored on bounded transfer requests.

The strongest generalization here is that the compiler recovered separation from the timing of access to a shared physical location. A static partition of the destination addresses would have just one port. The new proof depends on the alignment of those incoming events and the intervening matrix products. A one-tick change to a source can change which relationships hold. The connected and mistimed controls remain open opportunities for future work. Refusal establishes the current method's resource boundary. It supplies no impossibility result for those graphs.

## Reproduction

Run from Hyper-ID4/experiments/axis on Linux with Node 24, Python 3, make, g++ and gcc.

~~~sh
make parent
make -f Release.mk replay-all
make measure CPU=3
make -f Release.mk horizon CPU=3
~~~

The first command replays Lattice. The second verifies the [release ledger](EVIDENCE.sha256) and frozen ancestry, rebuilds native code, runs fixed and mutation tests, regenerates the inherited, primary and transfer evidence, and validates the original timing records and both exploratory runs. The last two produce new timing data in the build directory. Substitute an available CPU number. Timings are never compared for byte equality. The declared observations and deterministic results are.
