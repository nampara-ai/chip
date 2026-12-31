# Feedback timing and independent arithmetic

[Protocol](Protocol.md) · [Raw ledger](ledger.json) · [Timing distributions](summary.json) · [Untimed replay](replay.json) · [Ring checks](rings.json) · [Supplemental periods](Periods.md)

Compiler freeze `6b544bd` preceded this study. We verified the freeze before and after collection and checked the parent evidence. On AMD EPYC 9V74 Linux 6.18.64 we pinned Node 24.24.0 to logical CPU 3 with OMP_NUM_THREADS=1. The two new-ROM studies had finished. These seven timing programs are known inputs. We retained all 392 plans including warmup. All 1,960 timed replies matched the reference. The scorer caught 42 injected ledger changes. Untimed replay reproduced all 280 distinct plan calls including their work records.

## Long requests

Medians are in microseconds with relative median absolute deviation in parentheses. Fresh includes compilation and the first query inside an already running process. Same is an immediate repeated call on the same input and plan. Final stores count the last logical digit's actual stores on the initial input. Both budgets use Feedback. The comparison methods were tested at the smaller budgets below.

| Program | Fresh 2⁴⁰ rounds | Same 2⁴⁰ rounds | Fresh 2⁴⁸ clocks | Same 2⁴⁸ clocks | Final stores at 2⁴⁸ |
| --- | ---: | ---: | ---: | ---: | ---: |
| gain | 3,931.90 (26.1%) | 238.88 (19.9%) | 2,522.31 (8.5%) | 240.29 (13.9%) | 7,155,116 |
| toggle | 4,102.08 (31.3%) | 161.79 (30.8%) | 3,847.81 (13.4%) | 175.71 (18.7%) | 545,537,739,480 |
| copy | 2,920.85 (20.0%) | 36.45 (6.8%) | 2,701.28 (17.5%) | 50.06 (15.3%) | 934,693,263 |
| triple | 18,800.24 (13.5%) | 1,038.16 (6.2%) | 14,396.40 (5.9%) | 1,029.91 (10.6%) | 3,892,153 |
| ring8 | 1,486.04 (44.0%) | 16.34 (23.1%) | 2,595.94 (39.8%) | 65.08 (53.4%) | 162,151 |
| ring16 | 2,521.89 (27.1%) | 15.22 (19.0%) | 2,536.23 (17.5%) | 86.98 (11.1%) | 1 |

At 2⁴⁸ clocks, ring16 reached 43,527,058,254,215 returns plus five instructions. Its first terminal update crossed all sixteen stages and fired the feedback wire. The subsequent interval lasted almost 2⁶⁰ rounds. The engine inspected 194 nodes and applied zero complete orbit repetitions. Ring8 repeatedly exercised the entire path. It inspected 104 nodes and applied 10,134 complete orbit repetitions. The toggle program exercised eight groups with active feedback. Its last pair fired the return wire over half a trillion times.

The visible program stopped on the first store from its eighth stage at clock 11,314 after 1,087 complete returns on the initial input, including delivery to the earlier digit. For the 2⁴⁰-round request, the fresh and same-state medians were 3,378.21 and 203.45 µs. For 2⁴⁸ requested clocks they were 3,041.38 and 204.52 µs. Both requests ended at the same short deadline.

## Paired short workloads

Each row gives the median time for a complete plan with five calls. The six measured blocks use every method order once. The ratios are medians of six paired ratios, each formed within a block. A value above one favors Feedback. Independent medians can have a different ordering than paired ratios. Dense Dispatch received the known deadline even for round queries. Cascade declined every backward write and used its Weighted path. For some clock-budget calls that path saturated and delegated a suffix to the prior engine. The [ledger](ledger.json) records these transitions.

| Program | Target | Feedback µs | Cascade µs | Dense µs | Cascade / Feedback | Dense / Feedback |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| gain | 4,096 rounds | 6,469.16 | 31,748.77 | 11,125.38 | 4.74× | 1.70× |
| gain | 65,537 clocks | 9,509.63 | 31,447.85 | 16,134.14 | 3.60× | 1.81× |
| toggle | 4,096 rounds | 7,177.60 | 192,522.79 | 48,330.00 | 26.74× | 6.62× |
| toggle | 65,537 clocks | 6,793.98 | 33,088.16 | 15,367.81 | 4.94× | 2.53× |
| copy | 4,096 rounds | 5,948.49 | 49,775.85 | 17,954.51 | 8.32× | 3.25× |
| copy | 65,537 clocks | 6,158.55 | 38,649.53 | 18,732.03 | 6.41× | 3.54× |
| triple | 4,096 rounds | 45,528.37 | 27,204.42 | 11,300.40 | 0.66× | 0.28× |
| triple | 65,537 clocks | 40,043.66 | 28,400.02 | 16,064.43 | 0.73× | 0.42× |
| visible | 4,096 rounds | 8,050.60 | 6,550.15 | 2,518.39 | 0.81× | 0.32× |
| visible | 65,537 clocks | 7,709.65 | 7,115.86 | 2,485.20 | 0.89× | 0.34× |
| ring8 | 4,096 rounds | 4,608.37 | 2,071.62 | 5,503.46 | 0.43× | 1.59× |
| ring8 | 65,537 clocks | 2,705.09 | 2,838.67 | 12,470.41 | 1.59× | 4.47× |
| ring16 | 4,096 rounds | 5,426.60 | 2,480.05 | 7,388.42 | 0.52× | 1.21× |
| ring16 | 65,537 clocks | 5,285.72 | 3,205.84 | 15,523.18 | 0.75× | 3.41× |

The toggle workload at 4,096 rounds benefits most from the new compiler across this sample. The triple workload builds 9,472 rows compared with 2,048 for pairs. Its construction and change-of-parameter costs dominate its short runs. The two ring16 trajectories favor the earlier Cascade path over Feedback. The visible stop gives dense execution a short path to the answer. A deployment policy should consider both the requested horizon and the expected frequency of parameter changes. These measurements concern exact query latency. Throughput for instruction-by-instruction execution requires its own measurement.

## Feedback call breakdown

All entries are median microseconds. The high and low edits start from the original state with one digit changed. R1 starts from the original RAM and changes the step by two. This changes the proof context. Component medians need not add to a total median.

| Program | Target | Fresh | Same | High | Low | R1 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| gain | 4,096 rounds | 3,077.94 | 238.11 | 213.00 | 228.24 | 2,372.58 |
| gain | 65,537 clocks | 4,695.28 | 254.26 | 376.95 | 295.04 | 2,601.76 |
| toggle | 4,096 rounds | 3,073.07 | 144.00 | 156.41 | 184.81 | 2,409.61 |
| toggle | 65,537 clocks | 3,021.07 | 200.04 | 173.11 | 155.25 | 2,565.64 |
| copy | 4,096 rounds | 2,892.75 | 35.94 | 35.42 | 37.43 | 2,300.56 |
| copy | 65,537 clocks | 2,636.16 | 49.36 | 48.38 | 53.70 | 2,949.25 |
| triple | 4,096 rounds | 19,775.07 | 902.65 | 2,158.30 | 3,012.37 | 17,746.47 |
| triple | 65,537 clocks | 14,768.58 | 1,014.33 | 1,878.84 | 4,612.18 | 18,377.87 |
| visible | 4,096 rounds | 4,170.07 | 296.36 | 230.07 | 293.48 | 3,200.37 |
| visible | 65,537 clocks | 3,614.95 | 202.40 | 230.61 | 293.92 | 2,924.37 |
| ring8 | 4,096 rounds | 1,436.04 | 13.48 | 12.03 | 18.21 | 854.35 |
| ring8 | 65,537 clocks | 955.56 | 18.40 | 17.98 | 16.78 | 1,281.48 |
| ring16 | 4,096 rounds | 2,970.62 | 12.08 | 14.97 | 22.95 | 2,040.32 |
| ring16 | 65,537 clocks | 2,606.09 | 24.60 | 20.26 | 34.42 | 1,825.93 |

The raw distributions include substantial variation. Ring8 at 2⁴⁸ clocks had 53.4% relative median absolute deviation on repeated calls. Estimates with six measured blocks per method and input describe this host session. The study uses no latency thresholds.

## Additional checks

The [fixed ring controls](rings.js) checked 208 configurations and 3,718 answers, including every odd step, widths four through sixteen, both starting patterns, deadlines around the first feedback event and full periods, and queries above 2¹²⁸. The latest steady prefix began after fifteen rounds. The largest query inspected 379 nodes. The [independent formula](Protocol.md#independent-ring-calculation) gives 2⁶⁴ − 120 completed returns and 119,288,945,009,988,433,056 guest clocks per period on ring16.

The post-freeze [whole-period supplement](Periods.md) checks the four quiet grouped programs at 904 endpoints, including over 10¹⁰⁰ periods. It uses the frozen fixtures and a separate period-cost calculation. The timing checks and this supplement share earlier instruction semantics for short suffixes.

From this directory, run `make check` to recompute the summary, semantic replay and fixed ring results. Run `node periods.js | cmp periods.json -` for the additional grouped checks. Run `make race CPU=3` using an available logical CPU for new measurements under the build directory. Fresh recordings leave the archived sample intact.
