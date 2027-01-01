# Where the time went

[Protocol](PROTOCOL.md) · [Raw observations](ledger.json) · [Score](summary.json) · [Second run](run2/ledger.json) · [Third run](run3/ledger.json) · [All groups](../extra/comparison.tsv)

The primary run used one process pinned to logical CPU 3 on an AMD EPYC 9V74, Node 24.24.0 and OMP_NUM_THREADS=1. It recorded 40,320 exact query replies including warmup, with 34,560 in the scored blocks. All six methods completed every episode with the expected result. The 960 reference inputs used 7,959,536 profiled scalar ticks and 15,058 tail ticks. All 762 JavaScript and seven additional Python fault checks passed. These are warmed-process measurements of a digital simulator. The cold window includes construction and the first answer.

## Primary result

Times in this table sum per-episode medians, in milliseconds. There are 40 episodes on eight known ROMs. Each episode makes 24 requests. The two family rows and five workload rows are separate groupings of the same episodes. Ratios divide forced Relay time by forced Prism time. A paired win means the within-episode median of the six block ratios exceeds one. Cold, reuse and total medians are computed separately.

| Group or window | Relay | Prism | Ratio | Paired Prism wins |
| --- | ---: | ---: | ---: | ---: |
| Entire panel | 80.046 | 63.252 | 1.266 | 13/40 |
| Construction and first answer | 17.297 | 52.995 | 0.326 | 0/40 |
| Remaining 23 answers | 60.955 | 7.956 | 7.661 | 35/40 |
| Independent | 9.770 | 28.362 | 0.344 | 0/20 |
| Feedback | 70.276 | 34.890 | 2.014 | 13/20 |
| 512-return window | 20.028 | 11.329 | 1.768 | 4/8 |
| Overwritten input edits | 6.407 | 11.314 | 0.566 | 0/8 |
| Translated input edits | 7.516 | 13.220 | 0.569 | 1/8 |
| Rotating live edits | 19.652 | 14.405 | 1.364 | 4/8 |
| Clock deadlines | 26.443 | 12.984 | 2.037 | 4/8 |

Prism saved 35.386 ms on feedback episodes and spent an additional 18.592 ms on independent episodes. The median episode ratio was 0.519 with median absolute deviation 0.212. Giving each episode equal weight favors Relay. The reuse aggregate was heavily influenced by feedback, with a 14.35× ratio there and 1.11× on independent programs. The median paired reuse ratio across all episodes was 1.338.

## Repeatability and ablations

After reading the first run we collected two further complete panels with fresh processes on the same CPU and the same episode schedule. All recorded runs appear below. These trials describe host variation on a fixed sample. They share programs and execution order. The independent blind test is reported [separately](../lab/README.md).

| Run | Relay forced | Relay auto | Prism | Keep overwritten | Disable symmetry | One component | Total ratio | Reuse ratio | Paired wins total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 80.046 | 86.137 | 63.252 | 66.702 | 51.308 | 80.851 | 1.266 | 7.661 | 13/40 |
| 2 | 108.671 | 108.683 | 68.847 | 82.172 | 58.179 | 88.318 | 1.578 | 8.347 | 15/40 |
| 3 | 95.184 | 103.533 | 68.103 | 68.818 | 52.449 | 84.632 | 1.398 | 8.614 | 15/40 |

Every first-answer comparison favored Relay. The second and third runs gave Prism 35 and 33 paired reuse wins. The replay checks require identical input and answer digests and identical logical work. Timing variation has no pass threshold. The automatic Prism control was checked for semantic and diagnostic repeatability outside the timer.

Prism built 1,220 rows in one pass through the episodes. Disabling splitting raised that to 13,440 and increased total time in every run. Keeping overwritten variables produced 1,693 rows. Disabling translation discovery raised construction to 2,180 rows and gave the shortest panel time in every run. For these local periods the extra rows cost less than discovering and propagating the translation basis. The costs include different diagram work, basis computations, profile sizes and host runtime effects. The experiment does not isolate individual instructions.

## A capacity test after the freeze

The timing result motivated an additional [fifteen-digit loop](../extra/long.js). This is an exploratory, constructed test. It shifts a row of digits left by one position and fills the last position with the XOR of the previous first two digits. All sixty RAM coordinates in the row propagate linearly and every return has the same cost. No local reward distinguishes a translation. The four bit planes therefore each admit a full translation basis. A single representative per plane suffices.

Iterating the digit rule from a single nonzero low bit first restored the row after 32,767 returns. A direct instruction run confirmed full-state equality one return into the trace and one complete period later. With symmetry disabled the first orbit exceeded the 4,096-row component cap. The full plan used four rows, rank sixty, and matched sixteen clock queries, including boundaries around a multiple of 2^600 periods. The reference reduces elapsed clocks using that checked full-state recurrence. The [record](../extra/long.json) measures capability. Neither the extra example nor the two repeat runs changed the frozen compiler.

A useful follow-up is to estimate the cost of an ordinary local orbit before investing in translation proofs. A short direct trial could supply a conservative bound on work and switch to symmetry analysis when growth persists. A selector would need fresh held-out timing tests including its own cost.
