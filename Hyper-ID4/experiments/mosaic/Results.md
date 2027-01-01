# Mosaic results

The [compiler freeze](https://github.com/nampara-ai/chip/commit/ca8aa9d60ab988ab4ff61a4c7dc6a3d29ec20129) precedes [the primary draw](evidence/SEED). A second evaluator used the public API to design a batch handoff experiment after that freeze. Its [separate publication](https://github.com/nampara-ai/chip/commit/3eecf47956b7c968b801e29207a19eecd0a7e420) precedes [the transfer draw](evidence/TRANSFER_SEED). The compiler and SDK in this directory are identical to their first published versions. The [Cadence parent](https://github.com/nampara-ai/chip/commit/a58b8d4cda048d15b366711638add867de5e312c) remains unchanged.

## Main finding

The relationships between timed components can supply an executable law for the composite. For the supported syntax, a returning control signature fixes the future schedule of events, including simultaneous deliveries and jumps. A sequence of affine updates within that schedule determines a return map on each payload. Powers of those maps advance changing data. The [proof](sdk/Composition.md) specifies which information may be omitted from the recurrence search, how to recover it, and which commands require a fallback.

Mosaic certified control periods of 8 through 90 ticks on all 16 primary feedback systems. The starting transients took 2 through 9 ticks. Across 1,068,135 requested ticks the evaluator represented 1,067,685 by complete copies. The C++ control using full dynamic recurrence also found a shortcut on 15 systems. Construction, the partial traversal, host arithmetic and input validation still cost time.

The clearest individual example was feedback11. The ordinary Mosaic calendar visited 10,102 boundaries in 65,666 ticks. The checked product found a four-tick prefix and a 78-tick period. At 994,030 ticks it took 39.98 microseconds in the first run. The faster C++ control took 5,261 microseconds. Its recurrence search skipped zero ticks. The opposite extreme at long deadlines was feedback7, where the C++ recurrence control took 2.19 microseconds and Mosaic took 88.63. The control has a bounded search. A miss establishes no lower bound on the actual period.

## Speed results

The [frozen protocol](Protocol.md) and [raw primary measurements](evidence/race.json) use Linux on one pinned logical CPU, number 3 on an AMD EPYC 9V74 host, Node 24.24.0, GCC 14.2, native optimization and OMP_NUM_THREADS=1. Each warm result uses one warmup and nine measured calls. Ratios divide comparison time by Mosaic time and aggregate per-case ratios geometrically. Above one favors Mosaic. The stronger comparison takes the faster C++ median separately for each graph. The first-query measurement includes JS compilation, discovery, checking and the answer in an existing process. Its comparator is warm.

| First run, 16 held-out feedback graphs | Mosaic wins | Ratio | Per-case range |
| --- | ---: | ---: | ---: |
| **Primary warm product vs faster C++** | **9** | **1.111×** | 0.068 to 9.975 |
| Warm product vs event-driven C++ | 16 | 14.217× | 4.238 to 36.788 |
| First product vs faster C++ | 0 | 0.00813× | 0.000227 to 0.0952 |
| Longer deadline vs faster C++ | 6 | 0.925× | 0.0248 to 131.597 |
| Longer deadline vs event-driven C++ | 16 | 149.484× | 33.200 to 440.343 |
| Adaptive five-query session vs JS calendar | 16 | 8.561× | 2.623 to 27.956 |

Primary deadlines ranged from 65,666 to 67,529 ticks. Longer deadlines ranged from 936,339 to 994,030 ticks. The median of the primary per-case medians was 23.49 microseconds for the product, 32.95 for the recurrence control and 333.68 for the event control. Median first answer was 2.718 milliseconds. Medians of separate populations answer a different question from paired ratios.

**Additional process variation.** After viewing the primary result, we repeated the same campaign three times. All four runs had identical input and result digests and work facts. The primary ratios were 1.111, 1.027, 1.049 and 1.089. Long ratios were 0.925, 1.119, 1.180 and 1.221. The sign of the longer comparison changed across runs. The [follow-up analysis](review/Protocol.md) preserves all four ledgers. Aggregating each solver's four process medians by their median before comparison gives 1.097× for the primary and 1.249× for longer deadlines. These runs describe one host and the same sample of graphs.

**Economics.** Let F denote the first product answer, Q a warm answer and D the faster warm C++ control. Reusing the same checked plan for n equal-cost requests reaches parity when F+(n−1)Q ≤ nD. For D > Q take the ceiling of (F−Q)/(D−Q). The primary data give 12 to 1,119 queries across the nine favorable cases. For the other seven the observed warm gap gives no break-even point under this model. This estimate assumes unchanged costs and guards. The selector currently chooses among Mosaic routes. The C++ benchmark programs run separately.

The four generated nonlinear XOR controls all declined affine closure. All returned correct states. The primary adaptive-to-local comparison on these declined cases gave a comparator/Mosaic ratio of 0.890, zero wins. Search and selection have a measurable cost.

### Applications

The calendar loses all six short application comparisons. These are elapsed microseconds per 1,024-tick request from reset, with all node states and wire counts compared. Mosaic additionally charges the guest execution of the sorter routines. The conventional simulator directly implements those decisions. Neither benchmark includes UI work.

| Application | Subsystems | JS calendar | C++ event control |
| --- | ---: | ---: | ---: |
| Factory | 1 | 9,757 | 5.10 |
| Factory | 4 | 16,358 | 22.60 |
| Factory | 16 | 38,235 | 108.86 |
| Grid | 1 | 1,748 | 4.42 |
| Grid | 4 | 5,743 | 15.87 |
| Grid | 16 | 23,979 | 75.25 |

The practical next experiment is to run the verified calendar, invalidation logic and watch probes in one native call with the same guest charging. Compare it against both controls at equal observation scope. The repeated state control is also a candidate for explicit pricing as a third route.

## Verification

| Campaign | Outcome |
| --- | --- |
| [Mixed draw](evidence/blind.json) | 512 networks in eight cohorts. 2,048 queries, 7,346 comparisons, 690 predecessor checks, 75 ties, 512 splits, 512 edits and 19,340,762 literal ID4 instructions. All matched. |
| [Cycle draw](evidence/cycles.json) | 256 of 256 proposals certified in this family. 1,368 literal comparisons, 521 folds, 332 stops, 1,426,013 literal ID4 instructions. All matched. A separate 4,001-bit query matched full recurrence on a fixed graph with a 96-tick dynamic period and a six-tick control period. |
| [Transfer](evidence/transfer.json) | 48 networks with 207 stations and 876 wires. 432 bounded direct and 432 scheduled comparisons, 528 product checks, 48 forks, 192 hits and 48 misses. All matched. Large-prefix accounting has an independent formula. The first two payload digits on these prefixes rely on split agreement and bounded suffixes. |
| Relationship checks | All 256 addition/XOR pairs and 4,096 inputs, 80 commuting pairs, 358 false accumulations rejected. 2,025 rate pairs, 528 disjoint, 162,450 positions and 4,050 rejected alterations. |
| Boundaries and history | 600 stepped guard boundaries, 306 direct checks, 37 bad horizon claims rejected. 384 local snapshot checks, 48 edits. Paired systems with periods 8 and 11 composed with an independent 13-tick machine. |
| Safety and instrumentation | Both controls passed address and undefined-behavior sanitizers on their supported panel, including the longer deadlines. 20 false cycle claims and ten damaged measurement ledgers rejected. A second calculation verified 1,660 sample fields per run, including nested build times. |
| [Post-freeze sensitivity](evidence/sensitivity.json) | Seventeen deliberate implementation changes led to failed assertions. A further mutation that discarded a watched stop triggered the internal unsettled-component guard. Each original test passed before mutation. |
| Applications | Factory and demand response passed direct replay, branch isolation, API checks and desktop and phone browser exercises. |

During development a watched copy could unnecessarily repeat its prefix, exhausting the cut budget. Probing near the clock or diagnostic ceiling could also fail while trying to price a legal short call. [Regression tests](tests/system.js) cover the corrected paths. All primary and transfer cases were retained.

The mixed draw used 54,341 local calendar cuts versus 68,747 ordered cuts. Local settlement used 161,030 spans versus 277,294 under eager settlement. The calendar accumulated 19,304 deliveries and invalidated 73,550 forecasts. These counts establish a change in physical work for the specified implementation. Speed requires the timing comparisons above.

## Reproduce

From this directory run `make -f Release.mk replay-all` with the [SDK prerequisites](README.md). This verifies the published manifests, rebuilds the native components, reruns the fixed and held-out checks, tests sanitized controls, checks the recorded timings, regenerates the transfer ledger and reruns the sensitivity experiment in temporary copies. For optional browser and fresh timing commands see the [SDK](README.md) and [measurement protocol](Protocol.md). Workload draws provide empirical transfer evidence. The theorem applies under its explicit machine, observation and arithmetic assumptions.
