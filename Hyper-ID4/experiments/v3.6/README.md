# Hyper-ID4 v3.6 · Weighted exact evaluation

[Protocol](Protocol.md) · [Evidence](Evidence.md) · [Reproduce](REPLAY.md) · [Programmer guide](../../sdk/Exact.md) · [Primary timings](results/timing.txt) · [Repeat](results/confirm/timing.txt) · [Blind results](BlindReview.md)

**All 13 proposed targets returned independently verified states with analytical credit.** The three open clock problems took the ordinary path. In the first blind set, the frozen compiler covered at least 99% of the clocks on **34 of 48** programs. The remaining fourteen returned correct results with zero exact credit. These are finite results for the named programs and the recorded inputs.

The native compiler is the control. All sixteen native source captures, executable text sections, shared objects and audit binaries were byte-identical across v3.5 and v3.6. The clearest speed result comes from exact RAM64 queries. At the largest budget band, the median fell from 970.6 ns to 24.6 ns per call in the first run, a factor of **39.5**. The replication gave a factor of **43.4**. The native RAM64 loop remained unchanged.

## What the compiler knows

The [parent](https://github.com/nampara-ai/chip/tree/cd58ffbe3cddf1823806f69948eed3bc0cc471c9/Hyper-ID4) supplies a digital ISA, native JIT, affine powers and packed arithmetic recognition. The [freeze manifest](FROZEN.json) records the compiler inputs at commit `12c99b8f0175e0f952f0aa47f86c7fda44f9a1da`. The [seeds](seeds.json) bind the next three sets to that manifest. The processor consumes the program bytes. The laboratory owns workload names, expected states and known periods.

For a first-return map T with positive cost c, an exact query has to integrate c along the trajectory, locate an affordable prefix and reconstruct any omitted fields. Guarded solvers exploit different closure properties.

| Solver | Certified structure | Work at query time |
|---|---|---|
| [Affine](../v3.5/Linear.md) | Up to 64 recurrent bits closed under a binary affine map, fixed duration | Apply selected powers, reconstruct the last traversal |
| [Packed inverse](Inverse.md) | Consecutive RAM digits with proven unit carry or borrow | A reciprocal multiply, digit costs and one exceptional carry correction for eligible prices. Other prices use binary search |
| [Cascade](Cascade.md) | Independent nibble transitions linked by counted events | Follow precomputed local orbits at each level, search the clock budget and replay bounded history |
| [Controller](Controller.md) | Up to sixteen live bits and a guaranteed positive return from every projected state | Lift weighted transitions, remove complete graph laps, reserve a final ordinary traversal |
| [Stride](Stride.md) | Verified modular addition, input-dependent carry costs and additive output events | Locate a weighted interval in a compact block index, process edges and replay scratch |

The controller uses a statically certified finite graph and may take advantage of periodicity. The stride index integrates whole periods and partial blocks. The exact path also retains native fallback. For the no-skip throughput control, the JIT executes each fused iteration and all analytical credit must be zero. A mathematical answer for a distant endpoint gives no measurement of executed guest instructions per second.

The architecture supports specific provable classes. General potential-function discovery, arbitrary observable lifting and a compact clock law for every variable-length generator remain open. The processor has no input for known periods, feedback polynomials or desired output values.

## Native throughput

The host was an AMD EPYC 9V74, GCC 14.2.0, Linux x86-64, CPU 3, OMP_NUM_THREADS=1. Each program used one warm-up per version and six measured pairs with alternating order. Each call started at zero. LFSR32 ran for five billion clocks, each other program for one billion. Each fresh scalar endpoint, native module, exact module and instrumented copy agreed. A second process repeated the timing sequence on the same compiled modules, with the same budgets.

| Measurement in billions of guest clocks per second | First v3.5 | First v3.6 | Repeat v3.5 | Repeat v3.6 |
|---|---:|---:|---:|---:|
| Geometric mean of 16 warm medians | 9.613 | 9.625 | 9.399 | 9.524 |
| Slowest v3.6 workload, c12_down | 2.935 | 3.033 | 2.818 | 2.907 |
| LFSR32 | 68.323 | 67.058 | 65.398 | 67.152 |

The fraction of v3.6 workload medians above three billion clocks per second changed from 16/16 to 15/16. Five individual v3.6 samples across both runs fell below that threshold. Identical native bytes provide a direct control for run-to-run noise. These measurements support no native speedup claim or universal floor. The [raw traces](results/native.jsonl) and [repeat traces](results/confirm/native.jsonl) retain the warm-ups and outliers.

## Exact query latency

Each cell is in **nanoseconds per query**, including reset, function call and ordinary suffix. A batch contains 1,024 requests. One request hits the chosen ceiling and the other 1,023 are seeded draws from its upper half. Each cell is the median of eleven batch averages after a warm-up. The maximum ceiling is 18,446,744,073,709,551,615. The table describes that distribution, including the maximum. It supplies no individual worst-case bound.

| Program | v3.6 at 1B ceiling | v3.5 at maximum ceiling | v3.6 at maximum ceiling | v3.6 repeat at maximum |
|---|---:|---:|---:|---:|
| lfsr32 | 205.2 | 431.1 | 411.4 | 370.8 |
| ram64 | 22.8 | 970.6 | 24.6 | 25.4 |
| shift8 | 35.7 | ordinary | 36.8 | 31.3 |
| timer | 1,455.2 | ordinary | 4,167.5 | 3,680.4 |
| hist32 | 25,905.7 | ordinary | 29,075.1 | 29,255.9 |
| slew | 34.6 | ordinary | 40.4 | 35.6 |
| counter12 | 376.3 | ordinary | 841.7 | 842.6 |
| fork16 | 46.4 | ordinary | 45.3 | 49.9 |
| c12_down | 335.0 | ordinary | 828.9 | 822.3 |
| counter32 | 21.0 | 564.4 | 21.9 | 21.8 |
| mix32 | 887.6 | ordinary | 2,521.8 | 2,564.2 |
| borrow64 | 24.6 | 963.6 | 26.3 | 26.2 |
| borrow44 | 24.7 | 655.1 | 24.6 | 23.4 |

The prior version used ordinary fallback on the eight new targets. The latency experiment sends the largest queries only to certified paths. It evaluates five ceilings and 66,560 budget positions on v3.6 per pass. Every position has an independently predicted full state, traversal count and clock charge. A matched empty control measured 2.73 ns per call in the first pass and 2.46 ns in the second. All reported measurements retain this overhead. See [all samples](results/exact.jsonl), [repeat samples](results/confirm/exact.jsonl) and [verification](review.py).

At a fixed budget of one billion clocks, exact mode fell back on Ripple32, Scan32 and Classify32. First-pass median wall times were 39.12 ms, 45.68 ms and 126.98 ms respectively. Each charged zero exact clocks. The warm-query results apply after compilation. Across 48 fresh v3.6 processes per mode, the first-pass median compile and load times were 361.9 ms for native and 367.5 ms for exact. Individual cold samples include process timing and compiler, verifier and execution time in [cold.jsonl](results/cold.jsonl).

Hist32 has the largest index at 16,777,232 bytes, in addition to code, runtime and loader data. At one billion clocks the solver accounted for 999,999,907 clocks. That includes **5,501 individually evaluated boundary updates costing 383,356 clocks**. The remaining 93 clocks ran as ordinary instructions. The explicit edge counters keep that work visible. At a small budget every charged traversal can be an edge update. The full-period reference resides in the laboratory.

## First exposure and follow-up

| Group | Credited at 1,000,003 clocks | Ordinary path | Full state correct on tested stops |
|---|---:|---:|---:|
| [Independent ISA-only author](Blind.md) | 34 | 14 | 48/48 |
| [Layout, dependency and history probes](challenge.json) | 36 | 8 | 44/44 |
| [Stride and rejection probes](StrideChallenges.md) | 7 | 9 | 16/16 |

The 108-image total includes two targeted suites built with knowledge of the implementation. The 48-image result is the independent discovery test. The seed, cases and family membership remain public in the study. Closely related programs share structure. The recognition fractions describe these corpora.

All 124 programs including the original sixteen passed in release, audit and sanitizer configurations. Each configuration checked 3,055,112 direct endpoints plus 3,055,112 partitions. The [ledger](results/coverage.txt) separates distant checks against a full-state orbit from consistency checks using scalar suffixes and split queries. An independent [cascade oracle](cascade_validation.md) also checked 28 new accelerated programs at full width. The [electrical comparison](results/circuit.jsonl) covers 1,182 modeled instruction boundaries, including twelve credited stops on each of the thirteen targets.

A separate [exploratory run](transfer.md) measured all 48 independent images after the recognition results were known. It used five stops within seven clocks of ten million. The median of the 48 per-image native medians was **3.91 billion guest clocks/s**. In exact mode the 34 accelerated programs had a median of medians of **38.94 ns** per query. Their individual program medians ranged from 24.24 ns to 2.55 µs. The fourteen fallback programs had a median of medians of **3.24 ms**. These are different program groups with different batch sizes. They support no cross-group speedup calculation. The [individual measurements](results/transfer-summary.jsonl) include warm rates, query latency, controls and spread. All 240 scalar endpoints were independently regenerated during replay.

## Development implications

The [miss analysis](BlindReview.md) isolates the first opportunity for the next freeze. Three small arithmetic loops qualified for the weighted controller once an ordinary balanced kernel ceased to claim their entry points in a diagnostic. Two cellular programs passed the existing affine emitter when the diagnostic supplied unconditional loop paths. These probes change neither the reported coverage nor the frozen engine. A new planner can compare eligible exact certificates before allocating fallback kernels and extend discovery to unconditional cycles. A fresh set must measure the effect.

The nine remaining misses exceed the sixteen-bit controller budget. History retention, larger projections and wraparound control flow need separate treatment. Simply raising the width cap multiplies storage exponentially. The [validation record](Evidence.md) and [reproduction guide](REPLAY.md) specify the evidence behind each claim, including the optional browser check and the limits of sanitizer coverage.
