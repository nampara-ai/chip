# Timing Cascade against the previous nonlinear study

[Protocol](Protocol.md) · [Driver](race.js) · [Input and timing ledger](ledger.json) · [Summary](summary.json) · [Replay](replay.json)

The [original study](../../weighted/nonlinear/README.md) suspended one of six profiles at 2²⁴ traversals. This is zero-based case 4. All fifteen continuation gates emit three events per sixteen local visits. These six original programs are known regression cases. The [separate new ROM sample](../lab/) studies generalization.

The compiler freeze at `c9cbb63` passed all 25 manifest checks before and after the formal run. All 3,360 timed responses from 664 new plans matched the expected replies. The [semantic replay](replay.json) regenerated 380 replies across 74 distinct method and schedule combinations. The ledger verifier rejected 53 deliberate corruptions. The host ran Node 24.24.0 on an AMD EPYC 9V74, Linux 6.18.64, logical CPU 3, OMP_NUM_THREADS=1.

## Replaying the stopping point

We repeated the original 65,536-clock query and nine ascending round queries from 2⁸ through 2²⁴. For each method and pair, one fresh plan served the whole sequence. We checked every Weighted work counter retained in the original record. At 16,777,216 rounds, the returned clock count was **127,764,965**. Weighted built 192,505 rules, applied 748,032 and composed 940,536. Cascade used its 256 local transitions and evaluated the complete prefix with zero residual instructions.

The table reports four paired trials, with each method going first twice. Time includes construction in the full sequence column. The final paired ratio compares the last query on each already exercised plan. Ratios are the median of the four within-pair ratios. The final query had nine preceding calls on the same input state and board.

| Method | Full sequence (ms) | Relative MAD | Final query (µs) | Relative MAD |
| --- | ---: | ---: | ---: | ---: |
| weighted | 4,799.206 | 7.9% | 3,444,115.22 | 5.3% |
| cascade | 5.459 | 24.8% | 68.88 | 5.9% |

Weighted took **997.27×** as long for the full sequence and **53,728×** as long for its final query. Full sequence times ranged from 4.090 to 7.047 seconds for Weighted and 1.840 to 7.314 milliseconds for Cascade. These ratios are specific to this probe sequence and its history. Both methods compute the requested endpoint by reusing prior work.

## Target board timings

All times in the tables below are microseconds. Cold includes construction and first response. First is the response alone. Each other response uses the same plan. Total includes construction and all five calls. Relative MAD divides the median absolute deviation by the median. The four groups follow the [protocol](Protocol.md). The two long horizons have no scalar or Weighted timing estimates.

### 65,536 completed returns

| Method | Setup | First | Cold | Same | High | Low | Full | Total | Cold MAD | Total MAD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| dense | 87.20 | 37,080.22 | 37,184.23 | 36,403.96 | 36,490.67 | 35,962.30 | 36,927.24 | 185,914.39 | 23.0% | 10.6% |
| weighted | 166.98 | 21,083.35 | 21,264.12 | 70.74 | 19.33 | 20,941.47 | 26,161.90 | 81,787.43 | 10.1% | 21.1% |
| cascade | 355.21 | 472.03 | 820.64 | 104.33 | 82.10 | 89.66 | 156.46 | 1,304.53 | 23.3% | 30.0% |
| oracle | 207.88 | 41.95 | 273.14 | 11.66 | 127.41 | 124.24 | 162.53 | 653.67 | 48.6% | 22.1% |

### 524,289 guest clocks

| Method | Setup | First | Cold | Same | High | Low | Full | Total | Cold MAD | Total MAD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| dense | 60.13 | 37,411.36 | 37,485.45 | 36,278.09 | 33,746.17 | 32,167.36 | 36,825.13 | 177,352.71 | 10.2% | 18.4% |
| weighted | 179.36 | 19,446.89 | 19,600.05 | 92.41 | 29.53 | 20,687.98 | 21,485.50 | 62,946.00 | 12.6% | 16.3% |
| cascade | 331.40 | 550.48 | 881.87 | 90.89 | 84.19 | 80.68 | 172.64 | 1,362.72 | 15.6% | 12.8% |
| oracle | 173.08 | 89.79 | 259.95 | 31.18 | 149.02 | 143.70 | 149.22 | 726.64 | 11.6% | 6.0% |

### 2⁴⁰ completed returns

| Method | Setup | First | Cold | Same | High | Low | Full | Total | Cold MAD | Total MAD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| cascade | 310.46 | 442.89 | 747.41 | 72.00 | 72.08 | 71.26 | 124.32 | 1,168.91 | 14.4% | 20.0% |
| oracle | 152.63 | 30.69 | 183.45 | 11.81 | 125.29 | 125.72 | 123.87 | 597.96 | 26.2% | 8.6% |

### 2⁴⁸ guest clocks

| Method | Setup | First | Cold | Same | High | Low | Full | Total | Cold MAD | Total MAD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| cascade | 278.40 | 612.16 | 956.90 | 126.93 | 119.28 | 117.82 | 175.65 | 1,472.59 | 19.7% | 14.5% |
| oracle | 130.03 | 77.46 | 206.37 | 59.27 | 176.69 | 177.74 | 171.99 | 815.91 | 23.0% | 8.2% |

At 65,536 returns, Cascade had a 28.12× median paired advantage over Weighted on cold time and 55.32× over the five-call sequence. At 524,289 clocks those factors were 23.60× and 52.76×. A high-only edit at the shorter round target favored Weighted, whose guards could match the already compiled result without touching that digit. The privileged arithmetic reference was faster on every cold target. Close measurements, especially repeated calls, are sensitive to noise.

The target required **8,373,203,934,569 clocks** to complete 2⁴⁰ returns. Every digit received an update. The highest received thirteen. At **281,474,976,710,656 clocks**, the inverse query found 36,961,360,578,265 complete returns and five scalar steps. The range had 25 candidate round counts. Five cost evaluations resolved it. The highest digit received 460 updates. The low digit's count was one above the complete return count because the next store had already executed.

## Process startup

Four new Node processes per target produced the following millisecond medians. Each child performed all five calls on a fresh Cascade plan. The inside cold column includes construction and the first call. The final column includes the full child process lifetime, module loading, generation of expected inputs, all five calls, output checking, process exit and transport of the timing row to the parent. Fresh plans in the earlier tables benefit from shared runtime warmup.

| Target | Inside cold | Inside total | Parent span |
| --- | ---: | ---: | ---: |
| 2⁴⁰ returns | 11.764 | 15.037 | 135.837 |
| 2⁴⁸ clocks | 11.612 | 16.364 | 146.939 |

## Six-board comparison

Each row takes the median of the six board medians. The noise columns summarize the corresponding per-board relative MADs. All time entries are microseconds.

### 65,536 completed returns

| Method | Setup | First | Cold | Same | High | Low | Full | Total | Cold MAD | Total MAD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| dense | 72.77 | 31,985.02 | 32,063.86 | 30,084.06 | 30,959.18 | 30,082.14 | 33,651.74 | 153,218.49 | 10.3% | 11.6% |
| weighted | 160.81 | 2,357.15 | 2,514.41 | 43.31 | 17.10 | 2,337.47 | 2,640.36 | 8,041.85 | 23.4% | 16.4% |
| cascade | 317.44 | 465.13 | 809.37 | 55.99 | 62.24 | 59.48 | 117.45 | 1,074.37 | 26.8% | 29.0% |
| oracle | 164.61 | 40.90 | 206.12 | 11.41 | 130.14 | 124.29 | 127.06 | 619.85 | 27.3% | 17.2% |

### 524,289 guest clocks

| Method | Setup | First | Cold | Same | High | Low | Full | Total | Cold MAD | Total MAD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| dense | 65.49 | 36,964.76 | 37,045.02 | 37,301.55 | 36,481.85 | 36,043.60 | 36,788.74 | 178,919.97 | 15.3% | 11.7% |
| weighted | 151.45 | 2,196.15 | 2,388.85 | 43.02 | 25.71 | 2,336.98 | 2,642.83 | 7,365.59 | 12.2% | 13.4% |
| cascade | 319.00 | 520.19 | 829.68 | 74.89 | 73.65 | 78.93 | 171.06 | 1,311.53 | 20.3% | 25.9% |
| oracle | 168.21 | 64.66 | 241.58 | 29.48 | 159.16 | 143.46 | 150.38 | 743.01 | 18.8% | 13.0% |

### 2⁴⁰ completed returns

| Method | Setup | First | Cold | Same | High | Low | Full | Total | Cold MAD | Total MAD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| cascade | 300.07 | 448.61 | 784.88 | 64.99 | 64.88 | 64.29 | 109.44 | 1,116.62 | 26.5% | 28.5% |
| oracle | 160.79 | 32.78 | 199.14 | 12.47 | 134.17 | 127.83 | 130.22 | 614.20 | 19.2% | 12.8% |

### 2⁴⁸ guest clocks

| Method | Setup | First | Cold | Same | High | Low | Full | Total | Cold MAD | Total MAD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| cascade | 260.62 | 521.46 | 781.49 | 94.92 | 98.18 | 93.24 | 180.49 | 1,439.23 | 23.0% | 32.8% |
| oracle | 138.80 | 78.16 | 217.09 | 54.91 | 183.71 | 182.36 | 177.20 | 857.18 | 9.0% | 10.0% |

Across boards, median paired Weighted to Cascade time ratios for entire five-call trajectories were 7.50× at 65,536 returns and 6.34× at 524,289 clocks. Dense Dispatch to Cascade ratios were 144.45× and 132.75×. On same-state repeats and high-only edits, Weighted had the lower median latency at both moderate horizons.

## Long endpoints

These values use the original initial state of each image. The second column gives the elapsed clock cost of the requested complete returns. The next two columns split a fixed deadline into complete returns and scalar instructions. The final column counts cost evaluations during inversion.

| Case | Clocks for 2⁴⁰ returns | Returns within 2⁴⁸ clocks | Residual instructions | Probes |
| ---: | ---: | ---: | ---: | ---: |
| 0 | 8,136,386,045,541 | 38,037,159,014,953 | 8 | 4 |
| 1 | 7,118,192,465,242 | 43,478,033,409,850 | 5 | 5 |
| 2 | 8,136,433,021,750 | 38,036,939,405,037 | 0 | 4 |
| 3 | 7,174,316,307,387 | 43,137,909,810,688 | 1 | 5 |
| 4 | 8,373,203,934,569 | 36,961,360,578,265 | 5 | 5 |
| 5 | 7,110,175,192,951 | 43,527,058,254,225 | 1 | 4 |

## Reproduction and interpretation

Run `make check` here with Node. The verification step regenerates inputs, full endpoint expectations, timing order and summaries, including row integrity controls. The semantic replay repeats every distinct case and backend, including Weighted's original ten-probe sequence, and checks the recorded work as well as the returned state, masks, elapsed clocks and delivery counts. On Linux, run `make race CPU=3` with a suitable logical CPU to collect another full ledger under the build tree.

Each five-call trajectory starts with a fresh plan in the existing process. The first call includes lazy specialization. Same repeats the identical request. High changes the logical top digit by XOR with nine, which may leave the traversed path unchanged. Low changes the bottom digit by XOR with eleven. Full forces the first traversal to reach all sixteen digits. The last three edits each start from an independent copy of the original state. The driver validates every state, including all untouched digits. The first reply after compilation and the total trajectory each have their own median. Component medians may sum to a different value.

The round benchmark gives dense Dispatch an exact precomputed deadline. Its scalar loop executes every instruction. Weighted uses its original forced engine including rule composition. Cascade must accept each image, build a sixteen-stage map with 256 local rows and charge each guest clock to either a completed prefix or a scalar suffix. The arithmetic reference has the original generator's hidden stage metadata and precomputes a table for each seed. It runs identity checks during construction and rebuilds after each edit. Comparing against it measures the existing handwritten implementation including those costs. The reference also generates expected replies for long targets. Agreement with itself adds no independent evidence.

The eight timed blocks follow a warmup block. Each block rotates the order of backends. The original cutoff track has four timed pairs, and the isolated checks have four fresh processes per horizon. The primary clock is process.hrtime.bigint. The [ledger](ledger.json) stores timestamps as nanoseconds relative to the start of each plan and canonical results in data.inputs. Each timing row carries their digests. The ledger hash detects accidental edits. Timings depend on JIT warmup, system load and garbage collection. These observations describe endpoint latency on this host.
