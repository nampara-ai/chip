# Lattice results

Lattice compiled all 96 previously tested Helix networks including the mesh that exhausted the jump search. On the fresh correctness draw it accepted all 40 required networks and declined the eight deliberately oversized cases. The independent evaluator obtained 12 more acceptances. All observed states and hit records agreed. The clearest physical speed gain was on feedback with separate delivery phases.

## Release order

| Milestone | Evidence |
| --- | --- |
| Frozen parent | [Helix](https://github.com/nampara-ai/chip/commit/9a8ad7d21d050b4c1cc22096f2e0071423a5e470) |
| Compiler and experimental protocol | [Lattice freeze](https://github.com/nampara-ai/chip/commit/85165b98ffa16e3674ddfd75868d3f1734e11580), [manifest](FROZEN.sha256), [protocol](Protocol.md) |
| Primary draw after publication | [First seed](evidence/SEED), [first timings](https://github.com/nampara-ai/chip/commit/9205387978ec68a6452e43b49b4c9582dcdf9d90), [campaign](evidence/campaign.json) |
| New family designed after compiler freeze | [Registration](https://github.com/nampara-ai/chip/commit/57409f697f69e50eb4dc3e70d40fda4eadc87f73), [independent design](transfer/Protocol.md), [manifest](TRANSFER.sha256) |
| Second draw after registration | [Second seed](evidence/TRANSFER_SEED), [transfer ledger](evidence/transfer.json) |

The implementation tree at freeze was `0d529234b469d04701b0289a7766ad54662e5bea`. The developers knew the first generator families and development key. The second evaluator used public API and SDK material, designed a distinct family of reset networks and wrote a separate literal oracle. Both draws used sixteen fresh operating system random bytes. No compiler change followed the first draw.

## Three developments

**Independent clocks.** Only jumps can change which rows execute. The compiler finds control components using the jump links. If a source emits m pulses in one control period, an outgoing divisor d needs d/gcd(d,m) copies to recover its selector phase. Each receiver combines its own row schedule and incoming data schedules. It can index commands by pulse number, preserve the order of simultaneous writes and collapse intervening affine rows into matrix products. A stop partway through such a gap uses the product for that prefix. [Proof and algorithm](sdk/Clocks.md)

**Recursive nonlinear compilation.** A four-bit XOR by a constant becomes an affine update plus a four-entry correction table on the low two bits. The low two bits evolve affinely modulo four. The compiler recursively composes operations, propagates their corrections, and searches for the periods of the scalar observations driving each correction. A length w+1 observation window suffices by the matrix characteristic identity. The responses can be advanced separately and summed. Fully observable cases can use the older whole-state evaluator. [Proof and admission test](sdk/Split.md)

The same binary matrix K governs changes on every bit plane. If d is the first index where the ranks of Kᵈ and Kᵈ⁺¹ agree, each successive bit plane needs at most d additional laps to enter periodic behavior. Hence the payload transient is bounded by **4d ≤ 4w**, independent of the observed periods. Invertible K gives zero. The SDK constructs nonlinear examples attaining the bound. The explicit compiler emits 4d, and the native return constructor uses 4w after independently checking the endpoints. The elapsed start includes the clock prefix. Cumulative counters keep growing.

**Selection.** The policy prices phase alignment, expected reuse and residual execution after a return. It validates the payload before investing in a proposed return rule and can reuse an unwatched endpoint under a complete dynamic-state guard. Absolute dates and prior counter offsets may differ. It handles short native execution, recurrence, mathematical feedback and an inherited hierarchy. During development a sorter-cell compatibility test caught an attempt to read a nonexistent pulse count. Unit-divisor residues now bypass that read. [Policy, estimates and guards](sdk/Policy.md)

## Correctness evidence

| Panel | Outcome |
| --- | --- |
| [Known Helix draw](evidence/history.json) | 96/96 compiled, 8,320 comparisons, every original observation digest reproduced |
| [Earlier relay transfer](../helix/evidence/transfer.json) | Replayed all 48 with Lattice, entire ledger matched |
| [New challenge cases](evidence/campaign.json) | 40/40 required compiled, 8/8 budget controls refused as specified. 728 observations, 2,152 comparisons, 136 wide requests |
| [Independent reset transfer](evidence/transfer.json) | 12/12 compiled and reimported. 204 observations, 48 watch hits, 612 matching answers |
| [Fixed and mutation suites](evidence/sensitivity.json) | 7,451 receiver comparisons, 28,934 nonlinear endpoints, 1,045 policy comparisons, 22/22 deliberate faults caught |

The challenge panel deliberately targets Helix's known limits. Its [six groups](sdk/Campaign.md) include multiple source phases, wide nonlinear receivers, shared drivers, sparse interruptions and a delivery-count limit. Helix declined every attempted explicit law in this sample. The eight negative controls require more than 262,144 individual deliveries in one local period. Their bounded observations passed through fallback. There is no claim of wide coverage on those eight.

The rank tests include every three-by-three binary matrix, 31 sharp examples and a dense orbit of 131,070 low vectors. The nonlinear anchor tests exercise all 256 single-digit multiplier and XOR pairs on a fixed three-pulse cycle. The independent reset panel includes ordered competing jumps, repeated interventions by the conductor, a permanently silent machine and stops through the largest permitted absolute tick. Its reference uses literal simulation to discover per-receiver returns under forced synchronization. These are structured samples. The proofs assume the documented operations, exact arithmetic and observation boundaries. The compiler and importer share implementation code. End-to-end formal verification of the runtime remains open.

### Mesh 77 and nonlinear discovery work

Helix required 40,669 control batches for the full signature. The new search found a match in 15,264 batches. It stored 48,889 local operations and visited 248 low windows or states. The control lap lasted 6,119 ticks. Two destinations used 12,238 and 18,357 ticks. A [separate literal calculation](lab/history.js) found the per-machine returns at boundaries of the original 36,714-tick period. It verified full-state answers for the formerly unresolved 1,224-bit deadline as well as six neighboring stops around the control boundaries. This is a known regression case.

A [post-freeze diagnostic](review/windows.js) independently enumerated the complete low-vector periods for the split and shared-driver families. Modulo four the lap is affine, so evaluating zero and all unit vectors determines it exactly. The diagnostic checked periodic samples against direct row and wire execution. Each origin returned with no preperiod. Moving the lap boundary to another row preserves the eventual period because each sequence can be obtained by following the other forward by a fixed number of rows. The [full ledger](evidence/windows.json) records the observations.

| Family | Graphs | Joint low period | Total windows visited per graph |
| --- | ---: | ---: | ---: |
| Three separate groups | 8 | 118,110 | 346 |
| Shared driver | 7 | 55,118 | 330 |
| Shared driver | 1 | 55,118 | 299 |

The first eight used periods 30, 62 and 254. The arithmetic work per visited window differs from a whole-vector step. These counts measure discovery and exclude construction overhead.

## Physical measurements

The [timing design](sdk/Timing.md) covers 46 networks and 129 comparisons. Each process collected 6,132 raw samples. The [primary run](evidence/race.json), [second](evidence/repeat2.json) and [third](evidence/repeat3.json) used the same inputs on logical CPU 3 of an AMD EPYC 9V74 host, Linux 6.18.64, Node 24.24.0, GCC 14.2.0, one OpenMP thread. All three processes ran sequentially. Per-graph medians feed geometric means. Ratios divide the reference by the candidate. Values above one favor Lattice. Fresh work includes plan construction inside a running Node process.

| Automatic request | Helix µs | Lattice µs | Primary | Repeat 2 | Repeat 3 | Primary wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Pairs, five increasing deadlines | 213.18 | 197.80 | 1.078× | 1.247× | 1.124× | 10/16 |
| Rings, five increasing deadlines | 383.07 | 375.72 | 1.020× | 1.046× | 1.024× | 6/8 |
| Pairs, six changed requests | 553.31 | 380.64 | 1.454× | 1.313× | 1.369× | 11/16 |
| Rings, six changed requests | 2,675.87 | 1,954.45 | 1.369× | 1.471× | 1.547× | 4/8 |
| Separate phases, six changed requests | 4,325.80 | 1,014.46 | 4.264× | 5.210× | 4.245× | 6/6 |
| Separate phases, first | 1,798.59 | 769.65 | 2.337× | 1.955× | 1.962× | 6/6 |
| Pairs, first | 217.59 | 212.10 | 1.026× | 0.973× | 0.896× | 8/16 |
| Rings, first | 338.63 | 314.12 | 1.078× | 1.109× | 0.922× | 6/8 |
| Deep, first | 3,065.18 | 2,360.84 | 1.298× | 1.260× | 1.054× | 7/8 |
| Short, first | 142.19 | 124.88 | 1.139× | 1.145× | 1.323× | 7/8 |

The primary selector comparison was increasing pairs. The primary direct compiler comparison used the changed phase workloads. On the latter, forcing feedback including all construction and refusals gave 45,337.11 µs for Helix and 766.38 µs for Lattice, **59.16×**. Helix compiled three and declined three. On the three mutually accepted cases the advantage was **34.34×**. Repeats gave 58.08× and 57.75× overall, 28.51× and 29.64× on joint acceptance. The automatic comparisons above include the parent's ability to choose faster native alternatives. The six changed requests have distinct deadlines and payloads and the ledger contains no endpoint or prefix reuse for them.

### Identical warm requests

Primary ratios compare automatic Lattice with each reference. Disabled means endpoint and prefix reuse are off. Checked mathematical compilation remains available. The C++ reference is the faster median of the frozen event and recurrence kernels for each graph. Those controls execute each query afresh, excluding JavaScript overhead. Empty cells indicate groups outside that experiment.

| Group | Helix µs | Lattice µs | Disabled µs | vs Helix | Disabled vs Helix | vs C++ | Disabled vs C++ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Pairs | 32.31 | 14.06 | 37.07 | 2.30× | 0.87× | 1.70× | 0.65× |
| Rings | 82.81 | 20.74 | 102.79 | 3.99× | 0.81× | 3.44× | 0.69× |
| Separate phases | 1,681.26 | 87.17 | 85.64 | 19.29× | 19.63× | 18.27× | 18.59× |
| Deep | 145.27 | 141.85 | 155.49 | 1.02× | 0.93× | | |
| Short | 6.06 | 5.71 | 6.25 | 1.06× | 0.97× | | |

All 112 ordinary warm pair calls and 56 warm ring calls used saved endpoints. Both disabled comparisons lost to Helix on these groups. All 42 warm phase calls per mode used the feedback law, as did all 180 changed phase calls. With endpoint reuse disabled Lattice won all six phase graphs against both references in each run. The C++ advantage ratios ranged from 18.09× to 18.59×. This result applies to the sampled phase family and these implementations on this host.

Selection still leaves substantial work on the table. The fastest of four fixed strategies in hindsight took 92.5% of Lattice's elapsed time on increasing pairs. For changed pairs, rings and separate phases it took 71.3%, 37.2% and 75.5% respectively. Deep chains continue to favor the inherited hierarchy. The flat receiver approach admitted one of eight, with forced attempts and fallback averaging 120.76 ms on first use. All losses are retained.

## Reproduction

From the Lattice directory run

~~~sh
make parent
make -f Release.mk replay-all
~~~

The first command replays the frozen parent. The second checks hashes, reruns the fixed and blind comparisons, compares deterministic ledgers, verifies primary methods and scores, challenges the measurement checks with 37 JavaScript and 15 Python corruptions, and prints the [supplementary audit](review/report.py). The [evidence manifest](EVIDENCE.sha256) binds the release records and scripts. Run `make measure CPU=3` using an available logical CPU to obtain new physical measurements in the build directory. Timing variation carries no correctness threshold.
