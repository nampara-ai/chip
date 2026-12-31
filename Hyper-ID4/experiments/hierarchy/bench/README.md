# Adaptive runtime measurements

[Raw evidence](results.json) · [Design and replay](Protocol.md) · [C driver](clock.c) · [Generator and checker](race.py)

All 740,166 invocations in 756 batches produced the expected state, first clock and hit mask. These counts include many repetitions. All eight corrupt-record controls failed verification as intended. Compilation and execution ran on logical CPU three of an AMD EPYC 9V74 host, one OpenMP thread, GCC 14.2. The combined measurement build took 8.64 seconds. The register monitor uses code generated ahead of time for a specific watch and ROM. We have no comparable per-program construction charge for that monitor.

## What paid for itself

The largest benefit came from keeping a shared graph alive across several related watches. On two switching sequences COMPOSE took 7.52 and 8.10 milliseconds, including runtime setup and query work. Recreating that same policy per request took 134.81 and 154.11 milliseconds. Across the first four distinct watches, before any repeated watch could hit a cache, the ratios were 8.91 and 10.38. Each shared run paid for a single graph with 25 transition powers, four bindings and 96 watch certificates. Retaining the graph, construction tables and eight binding slots cost 10,640,432 bytes per runtime. The two pools of four compact frozen plans reported 484,316 and 489,452 bytes respectively. Those figures exclude process overhead and transient compilation storage.

On the sixteen fixed catalog cases, unhinted AUTO beat FROZEN in first-use wall time on all sixteen and in charged sequence time on six. Supplying the actual number of remaining comparable queries improved paid wall time on fourteen of sixteen relative to AUTO. FORECAST beat FROZEN on ten paid sequences and STEP on thirteen. The two losses against AUTO were Counter12 and Counter32. In warm median wall time AUTO beat the specialized register monitor on seven of sixteen and FORECAST on eight. Across first use plus all five subsequent batches, neither automatic mode beat the precompiled register monitor on any of those sixteen. Forced composition won two such sequences, Mix32 and Borrow44. The startup cost matters for these horizons. Results reflect one run with interleaved methods, and close margins may move across hosts.

The two separate long trials crossed the register monitor on the first query. RAM64 reached a store at 89,478,479 clocks and Borrow64 exhausted a 100,000,000-clock budget with no hit. The six-query totals for AUTO beat the register baselines by 19.80 and 9.19 times in wall time, or 22.09 and 9.19 times in thread CPU time. FORECAST was slower than AUTO on RAM64 and faster on Borrow64. Five single-call repeats produce noisy warm estimates for short calls. For example, AUTO took between 9 and 2,897 microseconds on the five RAM64 store repeats. The paid totals include that outlier.

## When the selector struggled

AUTO started the mixed-radix timer by stepping, built seven shared levels in its first subsequent batch and reached twenty by the fourth such batch. The final two calls together took 23 microseconds. Its five-batch median still charged 5.70 milliseconds per query. The accurate forecast reached twenty levels in the first subsequent batch and returned a 44.6 microsecond median. Their eleven-call totals were 49.10 and 30.24 milliseconds. The register monitor took 5.60 milliseconds over those eleven calls.

On Ripple32 and Hist32 the automatic policies attempted construction and used zero jumps. The same two cases reported three and two retained levels, respectively. Both selectors also paid for unsuccessful graph growth on LFSR32 and Scan32. Each of these four programs reported one resource failure per automatic runtime. Partial plans remained available. Forced COMPOSE reported seven resource failures across the sixteen images, including Classify32 where first use alone took 470 milliseconds. No correctness check uses timing or treats a missed optimization as an incorrect state.

The strongest practical opportunity is to avoid expensive partial construction where the resulting block covers too few instructions. On the short Shift8, Slew, Counter12 and Fork16 first-hit cases both automatic modes ran every call by scalar stepping and retained 23,280 bytes each. The specialized register code won on all four. The experiment measures two automatic selectors sharing the same scalar fallback. It does not include a selector with the precompiled register monitor as a fallback.

## Fixed queries

All times below are monotonic wall time. Each initial call includes that method's setup for the program. The first column of counts is per method. The last two rows are the additional long trials. Warm values are medians of five batch means and retain any compilation during those batches. Charged totals sum setup and calls for the full measured sequence, excluding teardown, harness compilation and validation.

### First use in microseconds

| Workload | Calls | Register | STEP | FROZEN | COMPOSE | AUTO | FORECAST |
|---|---:|---:|---:|---:|---:|---:|---:|
| lfsr32 | 11 | 901.445 | 4,865.534 | 27,141.339 | 25,540.706 | 5,282.285 | 32,022.466 |
| ram64 | 11 | 586.838 | 3,654.211 | 12,544.486 | 6,388.569 | 3,925.572 | 11,852.268 |
| ripple32 | 11 | 747.180 | 4,483.196 | 18,818.773 | 20,489.522 | 5,551.652 | 26,325.203 |
| scan32 | 11 | 697.636 | 5,002.662 | 23,108.865 | 18,512.710 | 4,954.900 | 22,416.017 |
| shift8 | 8,656 | 1.512 | 7.722 | 3,262.057 | 2,697.943 | 34.782 | 8.873 |
| timer | 11 | 438.393 | 3,953.904 | 299,849.136 | 29,283.120 | 3,965.301 | 9,029.546 |
| classify32 | 11 | 828.885 | 4,665.682 | 31,792.268 | 470,018.279 | 4,945.486 | 36,369.887 |
| hist32 | 11 | 617.625 | 3,924.711 | 41,758.913 | 38,949.160 | 3,831.679 | 21,327.660 |
| slew | 76,926 | 1.041 | 3.175 | 38,350.194 | 34,591.334 | 6.149 | 3.565 |
| counter12 | 28,171 | 1.152 | 2.714 | 3,598.116 | 861.714 | 5.058 | 4.066 |
| fork16 | 7,016 | 2.855 | 343.710 | 117,828.265 | 45,731.936 | 516.222 | 226.553 |
| c12_down | 2,441 | 4.166 | 28.524 | 10,525.086 | 2,979.736 | 20.981 | 1,120.866 |
| counter32 | 11 | 677.765 | 4,679.456 | 129,623.930 | 13,983.285 | 3,868.790 | 27,515.579 |
| mix32 | 11 | 2,471.948 | 11,400.920 | 9,287.404 | 1,914.055 | 6,433.188 | 8,901.390 |
| borrow64 | 11 | 499.706 | 5,178.401 | 12,934.660 | 10,056.097 | 4,114.422 | 16,256.152 |
| borrow44 | 11 | 674.570 | 4,448.748 | 10,855.696 | 3,304.958 | 3,989.263 | 11,643.327 |
| ram64/store | 6 | 50,102.654 | 576,919.589 | 16,795.278 | 11,049.219 | 12,594.224 | 23,624.454 |
| borrow64/quiet | 6 | 56,085.381 | 529,807.641 | 63,879.888 | 13,515.517 | 35,003.210 | 25,880.176 |

### Warm median per query in microseconds

| Workload | Calls | Register | STEP | FROZEN | COMPOSE | AUTO | FORECAST |
|---|---:|---:|---:|---:|---:|---:|---:|
| lfsr32 | 11 | 905.446 | 4,650.068 | 587.705 | 533.928 | 589.101 | 511.914 |
| ram64 | 11 | 565.771 | 3,763.631 | 17.346 | 16.630 | 14.291 | 7.371 |
| ripple32 | 11 | 700.090 | 4,366.989 | 3,687.856 | 3,781.739 | 7,466.285 | 4,258.416 |
| scan32 | 11 | 691.992 | 4,622.622 | 862.295 | 807.512 | 870.818 | 875.841 |
| shift8 | 8,656 | 0.520 | 5.016 | 2.499 | 2.532 | 4.382 | 4.213 |
| timer | 11 | 504.133 | 3,915.987 | 43.351 | 38.754 | 5,704.980 | 44.587 |
| classify32 | 11 | 879.366 | 5,021.416 | 2,159.894 | 1,985.716 | 2,011.570 | 1,856.215 |
| hist32 | 11 | 500.362 | 3,915.371 | 24,603.403 | 25,074.896 | 5,701.029 | 3,878.885 |
| slew | 76,926 | 0.069 | 0.661 | 1.928 | 2.006 | 0.578 | 0.534 |
| counter12 | 28,171 | 0.231 | 1.411 | 2.939 | 3.076 | 1.337 | 1.317 |
| fork16 | 7,016 | 1.295 | 6.791 | 126.209 | 116.479 | 5.981 | 5.592 |
| c12_down | 2,441 | 3.522 | 19.329 | 3.134 | 3.114 | 3.151 | 3.205 |
| counter32 | 11 | 639.753 | 4,026.258 | 13.665 | 18.658 | 13.245 | 5.859 |
| mix32 | 11 | 518.264 | 4,588.258 | 13.255 | 18.628 | 18.378 | 10.175 |
| borrow64 | 11 | 503.010 | 4,328.010 | 24.422 | 35.804 | 37.382 | 38.212 |
| borrow44 | 11 | 580.904 | 4,191.198 | 5.874 | 22.104 | 25.028 | 26.064 |
| ram64/store | 6 | 45,222.565 | 442,910.728 | 45.539 | 29.114 | 62.895 | 66.811 |
| borrow64/quiet | 6 | 54,897.615 | 494,509.643 | 39.059 | 46.761 | 12.629 | 55.945 |

### Charged totals in milliseconds

| Workload | Calls | Register | STEP | FROZEN | COMPOSE | AUTO | FORECAST |
|---|---:|---:|---:|---:|---:|---:|---:|
| lfsr32 | 11 | 10.584 | 52.534 | 32.993 | 30.898 | 51.627 | 37.330 |
| ram64 | 11 | 6.377 | 41.034 | 12.705 | 6.550 | 28.530 | 11.966 |
| ripple32 | 11 | 7.968 | 48.542 | 56.689 | 60.196 | 80.799 | 69.616 |
| scan32 | 11 | 7.838 | 51.658 | 31.771 | 26.791 | 39.390 | 31.018 |
| shift8 | 8,656 | 4.572 | 43.545 | 25.088 | 24.851 | 38.487 | 36.349 |
| timer | 11 | 5.604 | 43.108 | 300.281 | 29.674 | 49.100 | 30.245 |
| classify32 | 11 | 9.360 | 55.905 | 53.300 | 490.770 | 56.020 | 55.209 |
| hist32 | 11 | 5.751 | 42.997 | 289.875 | 293.930 | 72.086 | 59.988 |
| slew | 76,926 | 5.304 | 52.654 | 186.990 | 194.276 | 44.465 | 41.208 |
| counter12 | 28,171 | 7.321 | 39.723 | 101.293 | 90.579 | 38.592 | 43.333 |
| fork16 | 7,016 | 9.344 | 48.011 | 975.254 | 872.005 | 45.327 | 42.511 |
| c12_down | 2,441 | 8.976 | 55.409 | 18.393 | 11.061 | 18.953 | 9.907 |
| counter32 | 11 | 7.038 | 44.631 | 129.747 | 14.204 | 27.249 | 27.702 |
| mix32 | 11 | 8.516 | 54.664 | 9.394 | 2.070 | 17.529 | 9.018 |
| borrow64 | 11 | 8.689 | 52.632 | 13.116 | 10.352 | 53.695 | 16.580 |
| borrow44 | 11 | 6.492 | 45.670 | 10.987 | 3.466 | 15.865 | 11.887 |
| ram64/store | 6 | 310.141 | 2,868.367 | 18.323 | 14.780 | 15.667 | 26.395 |
| borrow64/quiet | 6 | 334.016 | 3,050.373 | 64.788 | 16.101 | 36.335 | 28.638 |

## Changing watches

The first eight queries for each image reach two simultaneous watches at every hit, four distinct bindings followed by four repeated bindings with edited inputs. The ninth query reuses one binding and changes the guarded register. Every method stepped all 8,192 clocks of that final query. AUTO and FORECAST reported five watch-cache hits per image, including this guarded case. Each successful cache lookup still needs runtime checks. In the pooled frozen method all four pre-existing plans get a direct lookup key. FRESH rebuilds COMPOSE for each query. The shared and fresh COMPOSE methods performed the same 156 accepted jumps and the same ordinary instruction count per image.

Each task appears once per method in the following totals. The distinct and returning groups target the same digit values in a different order with slightly different initial states. The first column includes the first call's setup. The full nine-call total includes the guard probe. Every timing here is in milliseconds.

| Image | Method | First wall | Distinct four wall | Returning four wall | Total wall | Total CPU |
|---|---|---:|---:|---:|---:|---:|
| ram64/switch | STEP | 27.658 | 273.757 | 254.120 | 527.911 | 527.836 |
| ram64/switch | FROZEN | 37.234 | 74.540 | 0.294 | 74.871 | 74.862 |
| ram64/switch | COMPOSE | 6.318 | 7.307 | 0.172 | 7.518 | 7.490 |
| ram64/switch | AUTO | 21.776 | 22.658 | 0.192 | 22.888 | 22.883 |
| ram64/switch | FORECAST | 21.639 | 22.621 | 0.164 | 22.822 | 22.816 |
| ram64/switch | FRESH | 32.082 | 65.090 | 58.497 | 134.811 | 134.794 |
| borrow64/switch | STEP | 28.238 | 338.559 | 290.343 | 628.935 | 599.509 |
| borrow64/switch | FROZEN | 8.597 | 45.863 | 0.183 | 46.141 | 46.117 |
| borrow64/switch | COMPOSE | 5.976 | 7.802 | 0.194 | 8.097 | 8.093 |
| borrow64/switch | AUTO | 15.758 | 17.902 | 0.129 | 18.067 | 18.063 |
| borrow64/switch | FORECAST | 13.065 | 17.181 | 0.149 | 17.365 | 17.340 |
| borrow64/switch | FRESH | 15.260 | 81.008 | 61.007 | 154.110 | 153.962 |

The two shared COMPOSE sequences completed the full nine calls 17.93 and 19.03 times faster than FRESH. The four-plan frozen pools needed 9.96 and 5.70 times the wall time of shared COMPOSE. AUTO also improved on both pools. The protocols use fixed inputs, a single pinned host and known reuse patterns. The raw record provides every duration, guard outcome and runtime snapshot for inspection.
