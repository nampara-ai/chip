# Repeating the timing study after the descriptor fix

[First study](../README.md) · [Unchanged protocol](../Protocol.md) · [Repeat ledger](ledger.json) · [Repeat summary](summary.json) · [Cross-run checks](comparison.json) · [Semantic replay](replay.json)

Commit `50d2ff1` froze the updated compiler after an input-copying correction for inherited and nonenumerable descriptor fields. We checked the 32-entry freeze manifest and the original 25-entry manifest with its archived compiler before and after timing. The original driver used the same inputs, method orders, budgets and timing boundaries. Both runs used Node 24.24.0, Linux 6.18.64, AMD EPYC 9V74, logical CPU 3 and OMP_NUM_THREADS=1.

Each study matched all 3,360 timed responses across 664 fresh plans and rejected 53 ledger corruptions. The [comparison](compare.js) checks both ledger hashes, complete input and expectation sets, method order, every returned digest and every recorded work entry across the two studies. The semantic replays matched exactly across all 380 checked responses and 74 plans. The same programs appear in both windows. These programs use ordinary descriptors. The [input tests](../../tests/inputs.js) exercise the corrected cases directly.

## Case 4 at Weighted's earlier cutoff

This trajectory includes construction, one initial clock query and nine ascending round queries ending at 16,777,216 rounds. Each study alternated method order across four pairs. Each paired ratio divides Weighted time by Cascade time in one pair before taking the median. Relative MAD describes the median absolute deviation as a percentage of the median.

| Measurement | First | Repeat |
| --- | ---: | ---: |
| Weighted sequence | 4,799.206 ms | 4,063.044 ms |
| Cascade sequence | 5.459 ms | 1.176 ms |
| Weighted relative MAD | 7.9% | 7.2% |
| Cascade relative MAD | 24.8% | 2.1% |
| Paired sequence ratio | 997.27× | 3,386.56× |
| Weighted final query | 3,444.12 ms | 3,004.29 ms |
| Cascade final query | 68.88 µs | 56.99 µs |
| Paired final query ratio | 53,728× | 53,758× |

The complete trajectory varied substantially between windows. Cascade sequence times ranged from 1.840 to 7.314 ms in the first and 1.131 to 1.305 ms in the repeat. The final query benefits from all nine preceding calls and the same initial state. Both measurements price endpoint evaluation. The changes in latency between windows include JIT warmup, collection pauses and host variation. Their design cannot isolate a timing effect of the descriptor correction.

## Fresh plans and exact repeats

Times are microseconds on case 4. A fresh plan includes construction and the first query in a running process. The same-state call immediately repeats that request. Each cell uses eight measured blocks after warmup.

| Target | First fresh | Repeat fresh | First same | Repeat same |
| --- | ---: | ---: | ---: | ---: |
| 65,536 rounds | 820.64 | 475.85 | 104.33 | 39.17 |
| 524,289 clocks | 881.87 | 856.16 | 90.89 | 75.95 |
| 2⁴⁰ rounds | 747.41 | 657.51 | 72.00 | 44.96 |
| 2⁴⁸ clocks | 956.90 | 988.21 | 126.93 | 83.57 |

At 2⁴⁸ clocks the repeat reached 36,961,360,578,265 complete rounds followed by five scalar instructions. Five cost probes resolved a bracket of 25 possible counts. The fresh-plan relative MAD was 35.6%. In the separate fresh-process experiment, the median inside-process cold measurement was 9.77 ms for this target and 10.31 ms for 2⁴⁰ rounds. The corresponding parent spans were 146.47 and 145.07 ms including launch, fixture creation, all five calls, validation and exit. The first study's inside-process figures were 11.61 and 11.76 ms respectively.

Across the six boards, median paired ratios for the five-call trajectories at 65,536 returns were 7.50× in the first run and 8.36× in the repeat. At 524,289 clocks they were 6.34× and 5.72×. The older Weighted guard cache remained effective for high-digit edits on short trajectories. At 65,536 returns its median across six board medians was 14.68 µs in the repeat, compared with 46.63 µs for Cascade. The [repeat summary](summary.json) retains the per-board spreads, all state edits, scalar controls and privileged arithmetic-oracle measurements.

Run `make check` here for verification, cross-run comparison and replay. Use `make race CPU=3` with an available CPU for a fresh ledger under the build directory. The timing values have no acceptance threshold.
