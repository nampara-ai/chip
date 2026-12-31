# Did the edit regression persist?

[Supplemental protocol](Protocol.md) · [Timing ledger](ledger.json) · [Board statistics](summary.json) · [Work replay](replay.json)

The earlier [Quotient experiment](../../quotient/bench/README.md) took 4.69 times as long as Context to edit RAM. In this new direct comparison **Confluence and Context split the edit wins eight apiece**. The median of their paired board ratios was 0.991. The ratio of summed board medians was 1.134 in favor of Confluence. These data put typical edit latency near parity on this panel. The spread includes both clear wins and losses. No statistical equivalence margin was specified.

This follow-up was planned after the [primary benchmark](../bench/README.md) and recorded at local commit `01fa7ef` before its own timing run. The driver reuses the earlier timing procedure, oracle and sixteen shared boards. Each board received one warmup and six measured pairs in alternating order on AMD EPYC 9V74 logical CPU 3. Summed board medians below are milliseconds. A ratio above one favors Confluence.

| Operation | Context | Confluence | Ratio | Paired wins |
| --- | ---: | ---: | ---: | ---: |
| Setup and first query | 461.776 | 93.351 | 4.95 | 16/16 |
| Warm clock | 2.225 | 1.105 | 2.01 | 12/16 |
| Edit RAM | 4.210 | 3.713 | 1.13 | 8/16 |
| Restore input | 3.548 | 1.149 | 3.09 | 14/16 |
| Complete nine-call plan | 952.145 | 195.900 | 4.86 | 16/16 |

The median within-board edit ratios ranged from 0.490 to 5.175. Context won all four warm public clock calls. These early publications cost 0.118 ms summed for Context and 0.249 ms for Confluence. First-call preparation dominates those plans. Every timed answer, including warmup, passed all 2,016 endpoint checks. The replay inspected 288 plan calls. Sixty deliberate changes were detected. Run `make check` in this directory for a deterministic replay.
