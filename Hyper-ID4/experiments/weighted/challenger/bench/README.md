# Second payoff study

The revised selector won **63 of 100** schedule comparisons with the first selector in each information regime. With unknown reuse, the summed time of the 100 median trajectories fell from 189.59 to 160.82 ms. With declared uses it fell from 234.76 to 156.74 ms. The measured package includes both the new cost model and a different approach to starting plans. The experiment measures their combined effect.

Both manifests verified at `707998b96a07943bd796c21e5ff658c3b1e133df` before the [fresh draw](SEED). The [protocol](Protocol.md) prespecified the comparisons after inspecting the first study. All eight arms ran on the new sample. The [manifest](records/cases.json) records the signatures, Node 24.24.0, Linux 6.18.64, AMD EPYC 9V74 and logical CPU 3.

Every timed reply matched the independent calculations. The 43,392 checks cover 7,832 new plans, including 128 fresh Node children. The 592 unique requests cover 28,969,274 shared clocks, 1,920,399 deliveries and 50 public stops. Validation rejected all 5,724 deliberate ledger corruptions. The [semantic replay](replay.json) checked another 4,736 responses. Rebuilding the [summary](summary.json) reproduced every byte.

## Paired timing

Each cell reports challenger wins and the median ratio of comparator time to challenger time. A larger ratio favors the challenger. Each case receives equal weight. The family rows and schedule rows each divide the same 100 cases into five groups. Deep and rail are separate controls.

| Group | Cases | Next / Auto | Next / Dispatch | Next / Projection | NextHint / Hint | NextHint / Dispatch | NextHint / ProjectionHint |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Primary | 100 | 63 · 1.17× | 40 · 0.95× | 92 · 1.35× | 63 · 1.33× | 43 · 0.96× | 86 · 1.39× |
| Carry | 20 | 9 · 0.92× | 12 · 6.33× | 20 · 6.21× | 5 · 0.94× | 14 · 5.89× | 20 · 6.09× |
| Borrow | 20 | 7 · 0.94× | 13 · 6.17× | 19 · 6.57× | 5 · 0.96× | 16 · 6.03× | 20 · 6.24× |
| Delay | 20 | 19 · 1.68× | 3 · 0.90× | 17 · 1.16× | 18 · 1.64× | 2 · 0.80× | 10 · 1.00× |
| Joint | 20 | 14 · 1.32× | 8 · 0.97× | 16 · 1.16× | 20 · 1.79× | 8 · 0.97× | 17 · 1.13× |
| Signal | 20 | 14 · 1.49× | 4 · 0.86× | 20 · 1.35× | 15 · 1.45× | 3 · 0.88× | 19 · 1.34× |
| Short | 20 | 20 · 1.75× | 2 · 0.76× | 19 · 1.36× | 20 · 2.01× | 1 · 0.81× | 20 · 1.39× |
| Cold | 20 | 12 · 1.16× | 10 · 1.03× | 19 · 1.30× | 12 · 1.17× | 11 · 1.09× | 18 · 1.38× |
| Medium | 20 | 9 · 0.95× | 4 · 0.92× | 15 · 1.14× | 7 · 0.97× | 9 · 0.97× | 16 · 1.30× |
| Long | 20 | 12 · 1.08× | 12 · 1.15× | 20 · 1.91× | 12 · 1.18× | 13 · 1.06× | 18 · 2.18× |
| Mixed | 20 | 10 · 1.00× | 12 · 1.09× | 19 · 1.77× | 12 · 1.08× | 9 · 0.98× | 14 · 1.60× |
| Deep | 2 | 2 · 1.09× | 2 · 83.23× | 2 · 87.15× | 1 · 0.94× | 2 · 77.83× | 2 · 78.92× |
| Rail | 5 | 4 · 3.54× | 1 · 0.94× | 3 · 1.01× | 4 · 2.59× | 1 · 0.90× | 4 · 1.33× |

Dispatch won the majority of individual cases against both challengers. The largest savings accrued on long arithmetic paths. The primary ratios of summed medians against Dispatch were 2.53× for Next and 2.60× for NextHint. Against matched Projection they were 2.77× and 2.83×.

## Paired savings and sensitivity

Each of the twenty generated programs contributes five correlated schedules. The program comparison sums their five medians before comparing the two automatic policies. The omission range recomputes the full summed ratio after dropping each program in turn.

| Measure | Unknown reuse | Declared uses |
| --- | ---: | ---: |
| First policy time / challenger time, sums | 1.179× | 1.498× |
| Total saved | 28.763 ms | 78.020 ms |
| Median saved per schedule | 28.23 µs | 36.62 µs |
| Largest loss / largest saving | 1.195 / 7.779 ms | 0.475 / 12.177 ms |
| Wins over program sums | 10 of 20 | 12 of 20 |
| Program multiple, low / median / high | 0.634 / 1.058 / 2.690× | 0.860 / 1.051 / 2.153× |
| Omit one program, low / median / high | 1.141 / 1.182 / 1.194× | 1.415 / 1.501 / 1.520× |

The next table counts cases by the number of paired rounds won. No round ties occurred. Measurement dispersion limits conclusions from narrow leads. All repetitions shared a host and a program sample.

| Rounds won | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Next | 2 | 5 | 9 | 16 | 7 | 10 | 13 | 15 | 23 |
| NextHint | 2 | 1 | 12 | 15 | 4 | 5 | 9 | 13 | 39 |

## Accuracy and cost

Hindsight prices each choice using the complete median trajectory of Dispatch, matched Projection or forced weighted. Forced weighted was cheapest in 35 cases. Each policy repeated its first decision in all eight trials on each case. Initial counts therefore give each case one vote. Retrospective counts use every measured trajectory. All actual costs include strategy changes.

| Measure | Auto | Next | Hint | NextHint |
| --- | ---: | ---: | ---: | ---: |
| Initial optimum of 100 | 51 | 75 | 48 | 80 |
| Initial within 10% of 100 | 54 | 78 | 52 | 87 |
| Chose weighted profitably | 32 | 16 | 35 | 23 |
| Correctly declined weighted | 21 | 65 | 16 | 64 |
| Excess weighted choices | 44 | 0 | 49 | 1 |
| Missed weighted choices | 3 | 19 | 0 | 12 |
| Static gap from excess choices, ms | 11.749 | 0 | 107.070 | 0.037 |
| Static gap from missed choices, ms | 1.336 | 48.020 | 0 | 44.864 |
| Final vote optimal of 800 | 374 | 573 | 380 | 587 |
| Trajectories changing strategy of 800 | 145 | 101 | 190 | 173 |
| Cases with inconsistent paths across trials | 26 | 3 | 26 | 27 |
| Median actual cost / hindsight | 1.270× | 1.112× | 1.516× | 1.115× |
| Summed actual cost / hindsight | 1.241× | 1.052× | 1.559× | 1.041× |
| Actual losses over 10% of 100 | 62 | 53 | 64 | 53 |
| Sum of positive excesses, ms | 39.857 | 13.234 | 86.452 | 8.831 |
| Worst actual cost / hindsight | 3.243× | 2.424× | 3.465× | 1.923× |

Comparing the first choice on identical cases, both unhinted selectors were optimal on 31 cases, Next alone on 44, Auto alone on 20 and neither on five. With hints these counts were 36, 44, 12 and eight. The revised policies frequently delayed useful compilation. They also removed most costly false commitments.

A supplemental breakdown of the initial misses explains part of the discrepancy between static and actual losses. In both regimes, the four mixed carry and four mixed borrow schedules started outside weighted and later switched to weighted on every trial. Summing the automatic median minus the forced weighted median across all initially missed cases gives 4.726 ms for Next and 1.311 ms for NextHint. Static gap prices a commitment to the faster prior over the whole trajectory.

## Cost components and controls

The first three columns give microseconds as medians over cases. Build stops at construction, cold includes the first request, and warm averages subsequent requests on repeated schedules. Relative median absolute deviation refers to whole trajectories. The sum column totals the 100 primary case medians. Deep columns give trajectory medians across two long deadlines on different starting states. Fresh columns use eight independent child processes per method and case with module loading excluded. All columns from the sum onward use milliseconds.

| Arm | Build µs | Cold µs | Warm µs | Relative MAD | Sum | Deep carry | Deep borrow | Fresh carry | Fresh rail |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Dispatch | 32.18 | 64.17 | 158.14 | 18.6% | 406.73 | 100.162 | 108.227 | 55.70 | 30.01 |
| Projection | 62.30 | 93.75 | 184.38 | 18.0% | 446.16 | 107.968 | 110.007 | 57.02 | 32.58 |
| ProjectionHint | 63.14 | 99.96 | 186.97 | 16.6% | 443.76 | 104.509 | 106.664 | 56.99 | 55.14 |
| Weighted | 46.02 | 147.71 | 118.02 | 18.6% | 288.72 | 1.154 | 1.053 | 28.58 | 56.51 |
| Auto | 44.35 | 137.30 | 126.28 | 18.2% | 189.59 | 1.358 | 1.361 | 28.35 | 68.15 |
| Hint | 46.67 | 149.17 | 116.23 | 19.7% | 234.76 | 1.151 | 1.370 | 28.44 | 71.33 |
| Next | 36.93 | 73.48 | 142.00 | 20.2% | 160.82 | 1.206 | 1.297 | 31.15 | 34.86 |
| NextHint | 37.97 | 75.73 | 141.19 | 18.1% | 156.74 | 1.310 | 1.366 | 31.46 | 31.74 |

Both deep deadlines exceed both models' calibrated ranges and exercise their explicit long-horizon routing. The first-process railway comparison shows a substantial improvement over the previous automatic plans. Dispatch remains fastest there. The observed generalization is to new samples of the specified families on this host.

Run `make test` here for verification and replay or `make race CPU=3` for a new ledger under the build tree.
