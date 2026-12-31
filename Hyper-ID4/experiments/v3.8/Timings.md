# v3.8 paired measurements

AMD EPYC 9V74 80-Core Processor, logical CPU 3, one OpenMP thread. gcc (Debian 14.2.0-19) 14.2.0. The [protocol](Protocol.md) and [raw nanoseconds](results/race.jsonl) specify the controls and timing boundaries. All rates are guest clocks per second on this host. Measurements exclude compilation unless explicitly labeled.

## Index construction

Milliseconds, median of five fresh modules with observed range. The build is charged inside the first call that uses the index. v3.7 built at one billion clocks. v3.8 deferred until the following trillion-clock request. The two builders include the reverse lookup. The ratio divides the two medians.

| Program | v3.7 ms | v3.8 ms | Build ratio |
| --- | ---: | ---: | ---: |
| ripple32 | 937.515 (867.172 to 1022.575) | 23.342 (16.698 to 28.982) | 40.16× |
| scan32 | 1072.992 (929.627 to 1228.985) | 21.385 (14.768 to 35.153) | 50.17× |
| classify32 | 324.203 (250.377 to 334.953) | 20.482 (14.261 to 22.742) | 15.83× |

## Indexed queries

Microseconds per call. A trial value is the median of three 2,048-query batch averages after one warmup batch. The reported median and range describe five trials. These are reset queries at varied 64-bit budgets. Caller-supplied resume words can incur additional probes.

| Program | v3.7 µs | v3.8 µs | v3.8 / v3.7 |
| --- | ---: | ---: | ---: |
| ripple32 | 1.143 (1.000 to 1.773) | 1.066 (0.995 to 1.696) | 0.933× |
| scan32 | 1.319 (1.104 to 1.669) | 1.600 (1.149 to 1.698) | 1.212× |
| classify32 | 0.907 (0.663 to 0.978) | 0.688 (0.573 to 0.886) | 0.759× |

## First exact call after compilation

Milliseconds at one billion clocks with one expected request. Compilation and loading have separate columns. For the three streams each column reports a median of five calls on fresh modules. Each other row has one observation per column. Very short calls are sensitive to timer resolution and dispatch.

| Program | Compile 3.7 | Compile 3.8 | Call 3.7 | Call 3.8 |
| --- | ---: | ---: | ---: | ---: |
| lfsr32 | 626.234593 | 542.925115 | 0.003405 | 0.004667 |
| ram64 | 517.458502 | 576.960629 | 0.001582 | 0.001803 |
| ripple32 | 882.351842 | 900.383198 | 937.645659 | 2.235281 |
| scan32 | 754.280996 | 850.583670 | 1073.014826 | 3.294174 |
| shift8 | 336.392948 | 330.717705 | 0.001593 | 0.001792 |
| timer | 381.331074 | 552.319218 | 0.004737 | 0.003786 |
| classify32 | 799.875302 | 904.400249 | 324.231030 | 1.177262 |
| hist32 | 687.613806 | 640.356842 | 0.040061 | 0.043015 |
| slew | 393.775328 | 303.394085 | 0.001713 | 0.001132 |
| counter12 | 268.480648 | 355.848469 | 0.003315 | 0.004106 |
| fork16 | 316.364688 | 300.674399 | 0.003044 | 0.005278 |
| c12_down | 423.107086 | 686.130041 | 0.002594 | 0.003455 |
| counter32 | 566.290208 | 480.866848 | 0.003786 | 0.002964 |
| mix32 | 1115.082756 | 711.007185 | 0.007782 | 0.004717 |
| borrow64 | 737.368504 | 973.949719 | 0.001752 | 0.003366 |
| borrow44 | 587.338397 | 586.206764 | 0.002594 | 0.002614 |

## Native execution

Billions of guest clocks per second. One warmup and five measured calls on a single module per version and image. Each call starts at reset, runs one billion guest clocks and has zero analytical debits. The range is the minimum and maximum of the five warm calls.

| Program | v3.7 GHz | v3.8 GHz | v3.8 / v3.7 |
| --- | ---: | ---: | ---: |
| lfsr32 | 68.059 (64.106 to 70.724) | 67.439 (65.904 to 67.973) | 0.991× |
| ram64 | 6.168 (4.799 to 8.993) | 4.699 (3.697 to 5.421) | 0.762× |
| ripple32 | 20.855 (19.589 to 23.472) | 22.635 (18.384 to 25.193) | 1.085× |
| scan32 | 19.895 (16.684 to 22.759) | 20.352 (17.303 to 22.862) | 1.023× |
| shift8 | 9.513 (8.797 to 9.922) | 9.117 (8.786 to 9.725) | 0.958× |
| timer | 11.321 (7.827 to 11.790) | 8.282 (6.257 to 10.210) | 0.732× |
| classify32 | 5.930 (5.595 to 7.332) | 5.853 (5.434 to 7.243) | 0.987× |
| hist32 | 6.876 (6.712 to 7.034) | 7.556 (6.985 to 8.387) | 1.099× |
| slew | 3.942 (3.332 to 5.571) | 5.078 (4.802 to 5.463) | 1.288× |
| counter12 | 3.649 (3.120 to 4.387) | 3.465 (2.962 to 3.756) | 0.950× |
| fork16 | 4.472 (4.161 to 4.610) | 4.553 (3.853 to 4.691) | 1.018× |
| c12_down | 1.799 (1.128 to 1.914) | 1.924 (1.666 to 1.985) | 1.069× |
| counter32 | 5.487 (4.718 to 6.996) | 5.284 (3.538 to 9.620) | 0.963× |
| mix32 | 8.390 (6.694 to 8.578) | 11.626 (11.249 to 11.749) | 1.386× |
| borrow64 | 6.994 (5.804 to 7.057) | 7.173 (6.826 to 8.313) | 1.026× |
| borrow44 | 8.197 (8.001 to 8.525) | 5.652 (5.514 to 6.452) | 0.690× |
| Geometric mean | 7.907 | 7.798 | 0.986× |

The native comparison uses one measurement pass per program and version. CPU scheduling, turbo frequency, generated code placement and compilation variability affect the observations. The ranges describe the sample. No statistical equivalence or fixed minimum hardware rate is implied.

## Supplemental alternating trials

The spread in the primary run motivated this follow-up. Both modules were resident and warm. In each of eight pairs the versions ran back to back, with order reversed on alternate pairs. Wall measurements time the callback loop. The thread CPU clock brackets the foreign-function call, including its small harness overhead. Indexed batches contain 16,384 calls each. Each native call executes one billion clocks. Data below are medians. [Raw alternating records](results/interleave.jsonl).

| Program | Mode | Wall 3.7 | Wall 3.8 | CPU 3.7 | CPU 3.8 |
| --- | --- | ---: | ---: | ---: | ---: |
| ripple32 | exact µs | 1.819 | 1.812 | 1.820 | 1.814 |
| classify32 | exact µs | 0.947 | 0.942 | 0.949 | 0.944 |
| scan32 | exact µs | 1.692 | 1.690 | 1.693 | 1.692 |
| lfsr32 | native GHz | 67.913 | 68.494 | 67.845 | 68.424 |
| ram64 | native GHz | 4.758 | 4.753 | 4.759 | 4.753 |
| ripple32 | native GHz | 16.928 | 16.961 | 16.922 | 16.974 |
| scan32 | native GHz | 14.204 | 14.244 | 14.199 | 14.239 |
| shift8 | native GHz | 8.024 | 8.031 | 8.024 | 8.030 |
| timer | native GHz | 6.233 | 6.236 | 6.310 | 6.251 |
| classify32 | native GHz | 5.518 | 5.189 | 5.520 | 5.389 |
| hist32 | native GHz | 6.316 | 6.332 | 6.315 | 6.331 |
| slew | native GHz | 5.017 | 5.340 | 5.018 | 5.340 |
| counter12 | native GHz | 4.388 | 3.968 | 4.523 | 3.968 |
| fork16 | native GHz | 3.991 | 4.012 | 4.034 | 4.011 |
| c12_down | native GHz | 1.948 | 1.860 | 1.961 | 1.965 |
| counter32 | native GHz | 5.043 | 4.726 | 5.185 | 4.863 |
| mix32 | native GHz | 8.935 | 10.778 | 9.472 | 10.787 |
| borrow64 | native GHz | 8.057 | 8.755 | 8.125 | 8.753 |
| borrow44 | native GHz | 5.752 | 5.858 | 5.759 | 5.927 |
| Geometric mean | native GHz | 7.167 | 7.211 | 7.236 | 7.272 |
