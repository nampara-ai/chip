# Follow-up on automatic selection

[Preregistration](Protocol.md) · [Seeds](SEEDS) · [Raw observations](ledger.json) · [Distributions](summary.json) · [Semantic replay](replay.json)

**The candidate took 6.03% longer on the preregistered metric.** Keep the original selector as the default. Across 72 held-out short traces the sums of complete-plan medians were 125.793 ms for the candidate and 118.637 ms for original Context. Forced dense took 117.252 ms. Forced compilation, including fallback on refusal, took 620.849 ms. Choosing the faster static strategy per trace with hindsight gave 86.181 ms.

The [first campaign](../../bench/README.md) informed this candidate. We checked both compiler manifests before drawing three seeds after follow-up freeze `d2e686e`. Each seed produced 24 fresh images in the same declared program families. The study checked image uniqueness and disjointness from the first timing campaign. Four fixed controls appear separately. Every reply matched the reference. The recorder checked 12,312 timed replies across 2,736 plan runs including warmups. Untimed replay checked all 1,368 calls on 304 distinct plans. The audit and replay rejected 121 injected faults including a resealed work digest.

We measured wall time on AMD EPYC 9V74 80-Core Processor under Linux 6.18.64 in Node v24.24.0 on logical CPU 3 with `OMP_NUM_THREADS=1`. Eight paired blocks follow one excluded warmup. Per-plan totals include construction, decision costs, fallback and execution for the full request sequence. This run measures short clock-budget query latency on one host.

## Comparisons

Each row gives sums of trace medians in milliseconds. C/O divides the candidate sum by the original sum. A paired win means the median of the eight within-block original/candidate ratios exceeded one on a trace. The last column gives the median of these per-trace paired ratios. The two ratios have opposite directions and different weights. Identical and changed refer to decision sequences, including delegations. Hints apply to different workloads and their effect is observational.

| Group | Plans | Candidate | Original | Dense | Compiled | C/O | Paired wins | Paired O/C |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| All fresh | 72 | 125.793 | 118.637 | 117.252 | 620.849 | 1.060× | 32 | 0.983× |
| Draw 1 | 24 | 42.502 | 45.462 | 40.379 | 200.244 | 0.935× | 9 | 0.932× |
| Draw 2 | 24 | 45.142 | 40.982 | 38.952 | 227.214 | 1.102× | 13 | 1.017× |
| Draw 3 | 24 | 38.149 | 32.194 | 37.920 | 193.391 | 1.185× | 10 | 0.937× |
| chain | 12 | 36.096 | 25.405 | 23.656 | 78.709 | 1.421× | 4 | 0.746× |
| rank | 12 | 11.220 | 9.923 | 22.180 | 7.314 | 1.131× | 5 | 0.964× |
| pairs | 12 | 29.401 | 28.576 | 25.083 | 36.944 | 1.029× | 5 | 0.982× |
| triple | 12 | 22.653 | 28.795 | 21.837 | 386.735 | 0.787× | 8 | 1.033× |
| visible | 12 | 2.040 | 1.670 | 1.134 | 44.464 | 1.222× | 3 | 0.829× |
| refusal | 12 | 24.383 | 24.268 | 23.362 | 66.683 | 1.005× | 7 | 1.013× |
| medium | 18 | 46.352 | 37.872 | 34.716 | 125.120 | 1.224× | 5 | 0.886× |
| reuse | 18 | 48.709 | 42.877 | 51.931 | 146.259 | 1.136× | 4 | 0.928× |
| tiny | 18 | 1.728 | 2.007 | 1.346 | 70.608 | 0.861× | 16 | 1.089× |
| mixed | 18 | 29.004 | 35.882 | 29.258 | 278.862 | 0.808× | 7 | 0.971× |
| Reuse unknown | 36 | 71.869 | 63.896 | 61.464 | 289.925 | 1.125× | 16 | 0.992× |
| Reuse given | 36 | 53.924 | 54.742 | 55.788 | 330.923 | 0.985× | 16 | 0.938× |
| Identical | 62 | 106.128 | 93.686 | 95.459 | 550.468 | 1.133× | 27 | 0.983× |
| Changed | 10 | 19.665 | 24.951 | 21.793 | 70.381 | 0.788× | 5 | 0.966× |
| Fixed controls | 4 | 2.929 | 3.445 | 7.022 | 2.585 | 0.850× | 3 | 1.161× |

## Decision quality

The comparator H is the smaller of the forced dense and forced compile medians for each trace. Alignment counts a pure route that chose that strategy. Delegation belongs to the attempted compile route. Mixed traces contain dense and attempted compilation. The final three columns give the median and largest per-plan factors against H, then the ratio of sums.

| Selector | Aligned | Missed | Mixed | Median / H | Worst / H | Sum / ΣH |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Candidate | 55 | 4 | 13 | 1.297× | 4.087× | 1.460× |
| Original | 51 | 3 | 18 | 1.356× | 5.044× | 1.377× |

### Changed decisions

The trace label gives draw, family, width and schedule. D means dense, C compiled and F delegated. Timings are full-plan medians in microseconds. Relative median absolute deviations appear in parentheses.

| Trace | Hint | Original route | Candidate route | Original µs | Candidate µs | Dense µs | Compiled µs | Paired O/C |
| --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1. chain 16 mixed | 6 | `DDDCDC` | `DDDDDD` | 4,430.21 (15.1%) | 2,366.30 (12.3%) | 2,150.22 | 22,875.49 | 1.697× |
| 1. rank 8 reuse | 0 | `DDDCCCCC` | `DCCCCCCC` | 1,042.00 (8.9%) | 718.45 (13.4%) | 2,736.00 | 353.06 | 1.371× |
| 1. rank 12 mixed | 6 | `DCCCCC` | `DDDCCC` | 633.94 (11.3%) | 1,232.08 (21.0%) | 1,931.45 | 822.01 | 0.494× |
| 1. triple 6 mixed | 6 | `DDDFDD` | `DDDDDD` | 7,602.92 (8.1%) | 1,799.67 (13.6%) | 1,507.31 | 30,804.04 | 4.405× |
| 2. rank 8 medium | 0 | `DCC` | `CCC` | 695.73 (3.1%) | 354.37 (4.1%) | 1,150.02 | 300.91 | 2.024× |
| 2. pairs 8 mixed | 6 | `DDDFDD` | `DDDDDD` | 1,981.99 (6.8%) | 1,618.67 (4.2%) | 1,658.11 | 7,587.23 | 1.158× |
| 3. chain 8 medium | 3 | `DDC` | `CCC` | 2,171.08 (16.0%) | 3,004.36 (39.1%) | 1,692.38 | 1,324.57 | 0.647× |
| 3. rank 12 mixed | 6 | `DCCCCC` | `DDDCCC` | 632.22 (12.2%) | 1,072.11 (9.7%) | 2,032.19 | 695.59 | 0.560× |
| 3. pairs 16 reuse | 8 | `DFFFFFFF` | `DDFFFFFF` | 3,565.78 (5.3%) | 4,552.50 (10.6%) | 4,037.52 | 3,345.33 | 0.773× |
| 3. refusal 6 reuse | 8 | `FFFFFFFF` | `DDDDDDDD` | 2,195.23 (15.5%) | 2,946.07 (4.2%) | 2,897.39 | 2,272.82 | 0.687× |

### Where the difference came from

On the ten plans with changed decisions, the candidate saved 5.29 ms. Avoiding one fallback on draw 1 triple 6 mixed accounts for 5.80 ms of savings. The other nine changes cost a net 0.52 ms. Delaying rank compilation on the two rank 12 mixed traces raised the total time in both cases.

The 62 identical routes cost an extra 12.44 ms in aggregate. Four chain traces contributed 11.19 ms of that gap. In the largest difference, draw 2 chain 12 medium, both selectors made two dense calls and compiled on the third. Candidate latency was 10.61 ms with 39.8% relative median absolute deviation. Original latency was 4.69 ms with 17.2% relative median absolute deviation.

The selectors ran separate copies of the Context module. The original copy also served both forced controls. This creates different opportunities for runtime optimization. Predictor overhead, garbage collection and timing variation can also affect identical routes. A useful follow-up would place both selectors behind one shared execution path and balance warmup calls. The observed total supports the deployment decision. Attributing the difference to any one model choice requires a separate test.

## Reproduction

Run `make check` in this directory to verify both freezes, regenerate and check all sampled programs, recompute the scores, run the fault controls and replay the plans. Run `make race CPU=3` with an available logical CPU to retain separate measurements under the build directory. All original observations, orderings and timing distributions remain in the linked files. These three draws describe variation within one session. Repetition on independent hosts would test portability.
