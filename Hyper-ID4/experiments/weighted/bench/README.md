# First payoff study

Freeze `acfe566` passed all 28 file checks before sampling. The [seed](SEED) generated twenty variable-length boards plus a railway control under the [predeclared protocol](Protocol.md). Measurements used Node 24.24.0 on Linux 6.18.64, AMD EPYC 9V74, logical CPU 3. The [case manifest](records/cases.json) records every input and reference signature.

Every one of 25,296 timed replies matched the independent calculations. These cover 4,566 new plans, including 72 fresh Node children. The 592 distinct request bodies include 51 public stops, 1,909,033 wire transfers and 28,969,046 shared clocks. A separate [semantic replay](replay.json) checked all 3,552 arm and request combinations. Verification rejected all 4,098 deliberate ledger mutations and reproduced [the summary](summary.json) byte for byte.

## End-to-end findings

On the 100 primary schedules, automatic selection with unknown reuse consumed 210.87 ms summed over per-case medians. Dispatch consumed 416.03 ms and frozen Projection consumed 450.08 ms. The largest savings came from long carry and borrow trajectories. Dispatch won 61 of the 100 head-to-head comparisons with automatic selection. For short, delay, joint and signal schedules, the automatic policy incurred substantial overhead.

Each entry below reports subject wins and the median of comparator time divided by subject time. A multiple above one favors the subject. The five family rows and the five schedule rows each partition the same 100 cases. Deep and railway are separate controls.

| Group | Cases | Weighted / Dispatch | Auto / Dispatch | Auto / Projection | Hint / Projection with uses |
| --- | ---: | ---: | ---: | ---: | ---: |
| Primary | 100 | 38 · 0.63× | 39 · 0.80× | 55 · 1.07× | 49 · 0.96× |
| Carry | 20 | 16 · 5.72× | 14 · 5.94× | 16 · 5.98× | 16 · 4.71× |
| Borrow | 20 | 15 · 6.38× | 15 · 5.64× | 17 · 6.35× | 16 · 6.40× |
| Delay | 20 | 3 · 0.47× | 3 · 0.55× | 5 · 0.79× | 4 · 0.75× |
| Joint | 20 | 0 · 0.48× | 3 · 0.74× | 6 · 0.88× | 1 · 0.69× |
| Signal | 20 | 4 · 0.62× | 4 · 0.63× | 11 · 1.01× | 12 · 1.08× |
| Short | 20 | 0 · 0.45× | 0 · 0.47× | 2 · 0.80× | 2 · 0.73× |
| Cold | 20 | 8 · 0.73× | 9 · 0.96× | 10 · 1.02× | 9 · 0.96× |
| Medium | 20 | 11 · 1.07× | 9 · 0.97× | 15 · 1.14× | 13 · 1.47× |
| Long | 20 | 10 · 0.96× | 11 · 1.02× | 13 · 1.85× | 13 · 2.39× |
| Mixed | 20 | 9 · 0.87× | 10 · 0.99× | 15 · 1.25× | 12 · 1.14× |
| Deep | 2 | 2 · 100.94× | 2 · 88.16× | 2 · 95.47× | 2 · 76.31× |
| Railway | 5 | 0 · 0.17× | 1 · 0.27× | 1 · 0.40× | 1 · 0.54× |

The following columns summarize fresh construction, construction plus first request, and later requests. The first three columns use microseconds and medians of per-case estimates. Warm covers repeated schedules. The sum column gives equal weight to one median trajectory of each case. The last column reports median relative absolute deviation across repeat timings. Noise is substantial for close decisions.

| Method | Build µs | Cold µs | Warm µs | Sum ms | Relative MAD |
| --- | ---: | ---: | ---: | ---: | ---: |
| Dispatch | 34.52 | 68.83 | 172.67 | 416.03 | 18.8% |
| Projection | 63.46 | 117.11 | 204.26 | 450.08 | 18.0% |
| Projection with uses | 64.10 | 115.00 | 227.32 | 450.33 | 17.9% |
| Weighted | 51.81 | 153.03 | 117.59 | 318.25 | 18.2% |
| Auto | 48.12 | 157.08 | 124.67 | 210.87 | 19.5% |
| Hint | 51.28 | 157.20 | 127.64 | 251.48 | 18.0% |

## Forecast errors

The fastest of Dispatch, matched Projection and forced weighted chose weighted on 38 of 100 schedules in both regimes. Each policy's first choice repeated on all six trials of a case. Subsequent paths varied on 26 cases for Auto and 27 for Hint. Counts below use one initial decision per case. Every automatic total includes actual changes of strategy.

| Measure | Auto | Hint |
| --- | ---: | ---: |
| Exact cheapest initial choice | 53 | 49 |
| Initial choice within 10% | 57 | 50 |
| Profitable weighted choices | 35 | 37 |
| Correct declines | 21 | 15 |
| Excess weighted choices | 41 | 47 |
| Missed weighted choices | 3 | 1 |
| Static gap from excess weighted choices | 13.974 ms | 120.928 ms |
| Static gap from missed weighted choices | 0.713 ms | 0.047 ms |
| Median actual cost / hindsight | 1.345× | 1.528× |
| Summed actual cost / hindsight | 1.294× | 1.550× |
| Cases over 10% behind hindsight | 66 | 75 |
| Worst actual cost / hindsight | 3.779× | 3.477× |

The static gap compares forced weighted with the faster prior. It measures the cost of staying with the initial binary choice. During the timed runs, Auto changed strategy on 118 of 600 trajectories and Hint changed on 149. The observed total includes those revisions. Supplying the exact use count increased weighted commitments, particularly for joint boards. Hint won 39 of its 100 paired comparisons with Auto. See `variable.choices` in the summary for elapsed distributions and opportunity costs by outcome.

## Deep and first-process controls

Each deep trajectory has two independent starting states and deadlines totaling 3,500,004 clocks. Both deadlines exceed the calibrated horizon. The automatic policy routes variable paths with a discovered return to weighted execution at these limits. These two runs test that extrapolation rule. The fresh-process columns use six independent Node processes per method and case, counting the full long trajectory after module loading. All entries below are median milliseconds.

| Method | Five-digit carry | Five-digit borrow | Fresh process carry | Fresh process rail |
| --- | ---: | ---: | ---: | ---: |
| Dispatch | 105.956 | 113.534 | 39.95 | 39.49 |
| Projection | 126.797 | 110.684 | 49.16 | 39.25 |
| Projection with uses | 123.066 | 82.037 | 47.31 | 59.20 |
| Weighted | 1.291 | 0.948 | 21.38 | 69.23 |
| Auto | 1.233 | 1.256 | 24.30 | 91.22 |
| Hint | 1.366 | 1.312 | 26.07 | 78.89 |

Run `make test` here to verify the archived timings and independently compare fresh responses. Run `make race CPU=3` to collect a separate timing ledger under the product build directory. The primary study describes this local runtime, its warmup and these program families. The development team controlled the draw and host.
