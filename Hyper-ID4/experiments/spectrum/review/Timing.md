# Measured wall time

The unit of comparison is a paired ratio of median elapsed times. A value above one favors the denominator. Each paid panel contains four requests, including construction. Steady uses a retained plan. See [timing definitions](../sdk/Timing.md).

## Paid histories

| Ratio | Primary | Repeat 2 | Repeat 3 | Primary W / T / L |
| --- | ---: | ---: | ---: | ---: |
| Axis auto / Spectrum auto | 1.338 | 1.428 | 1.337 | 33 / 0 / 15 |
| Native / Spectrum auto | 2.115 | 2.293 | 2.131 | 27 / 0 / 21 |
| Probe disabled / enabled | 1.162 | 1.321 | 1.218 | 23 / 0 / 25 |
| Axis explicit / Spectrum explicit | 1.160 | 1.127 | 1.212 | 27 / 0 / 21 |
| Native / Spectrum explicit | 1.181 | 1.213 | 1.242 | 23 / 0 / 25 |
| Fastest fixed / Spectrum auto | 1.297 | 1.346 | 1.265 | 19 / 0 / 29 |

## Automatic selection relative to Axis

| Group | Short | Long | Changed | Steady | Paid | Paid 2 | Paid 3 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| pair | 0.804 | 1.372 | 0.977 | 1.377 | 1.025 | 1.333 | 1.059 |
| hidden | 0.997 | 4.573 | 1.162 | 12.556 | 1.744 | 1.651 | 1.727 |
| singular | 1.111 | 4.108 | 1.084 | 16.893 | 1.704 | 1.751 | 1.683 |
| linked | 1.120 | 1.010 | 1.030 | 1.172 | 1.052 | 1.079 | 1.038 |
| all | 0.999 | 2.258 | 1.061 | 4.302 | 1.338 | 1.428 | 1.337 |

## Primary ratios by family and history

| Family and history | Axis auto | Native | Probe off | Explicit gain over Axis | Explicit gain over native | Fastest fixed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| pair short | 0.804 | 1.843 | 0.683 | 1.741 | 0.956 | 1.309 |
| pair long | 1.372 | 16.367 | 0.661 | 0.861 | 5.208 | 2.361 |
| pair changed | 0.977 | 20.900 | 1.025 | 1.001 | 1.266 | 15.375 |
| pair steady | 1.377 | 52.668 | 0.849 | 0.980 | 44.029 | 0.920 |
| pair paid | 1.025 | 8.575 | 0.773 | 1.145 | 1.848 | 3.623 |
| hidden short | 0.997 | 0.961 | 0.922 | 0.953 | 0.687 | 0.781 |
| hidden long | 4.573 | 4.612 | 4.435 | 1.134 | 5.455 | 0.771 |
| hidden changed | 1.162 | 1.058 | 1.080 | 0.926 | 0.941 | 1.015 |
| hidden steady | 12.556 | 33.567 | 11.594 | 1.002 | 47.502 | 0.657 |
| hidden paid | 1.744 | 1.674 | 1.641 | 1.000 | 1.522 | 0.848 |
| singular short | 1.111 | 0.794 | 0.896 | 1.993 | 0.475 | 0.794 |
| singular long | 4.108 | 3.894 | 4.101 | 1.783 | 3.306 | 1.178 |
| singular changed | 1.084 | 1.073 | 1.084 | 1.220 | 1.046 | 1.022 |
| singular steady | 16.893 | 37.467 | 12.330 | 4.650 | 49.814 | 0.752 |
| singular paid | 1.704 | 1.491 | 1.585 | 1.631 | 1.179 | 0.985 |
| linked short | 1.120 | 0.888 | 0.761 | 0.961 | 0.307 | 0.888 |
| linked long | 1.010 | 0.937 | 0.976 | 0.951 | 0.819 | 0.937 |
| linked changed | 1.030 | 0.983 | 1.002 | 0.997 | 0.803 | 0.983 |
| linked steady | 1.172 | 1.029 | 1.135 | 0.909 | 0.919 | 0.977 |
| linked paid | 1.052 | 0.935 | 0.906 | 0.969 | 0.587 | 0.935 |
| all short | 0.999 | 1.057 | 0.810 | 1.335 | 0.556 | 0.921 |
| all long | 2.258 | 4.074 | 1.851 | 1.134 | 2.961 | 1.191 |
| all changed | 1.061 | 2.198 | 1.047 | 1.031 | 1.000 | 1.990 |
| all steady | 4.302 | 16.158 | 3.427 | 1.427 | 17.591 | 0.816 |
| all paid | 1.338 | 2.115 | 1.162 | 1.160 | 1.181 | 1.297 |

## Primary time and dispatch

Times below are medians across the four graph medians per family, in milliseconds per paid history or per retained request. Route totals count each deterministic history once. F means feedback, N native, O orbit and A anchor. The raw ledgers include setup and failed attempt charges.

| Graph | Axis | Spectrum | Probe off | Native | Axis law | Law | Axis routes | Spectrum routes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| pair short | 0.4354 | 1.0030 | 0.4111 | 1.1203 | 2.7984 | 1.1418 | 3F 13O | 3F 13O |
| pair long | 0.5865 | 0.3930 | 0.2767 | 9.0519 | 1.2738 | 1.5327 | 3F 13O | 3F 13O |
| pair changed | 0.4109 | 0.4656 | 0.3050 | 9.5158 | 7.4918 | 7.6629 | 16O | 16O |
| pair steady | 0.0479 | 0.0317 | 0.0297 | 2.0726 | 0.0370 | 0.0316 | 12F 12O | 12F 12O |
| hidden short | 1.8633 | 1.6188 | 1.7429 | 1.7456 | 1.9283 | 2.1674 | 14N 2O | 14N 2O |
| hidden long | 11.9984 | 2.6367 | 12.1096 | 12.8797 | 2.8185 | 2.3413 | 16N | 16F |
| hidden changed | 13.9065 | 10.7255 | 13.2651 | 11.8256 | 11.6538 | 13.1826 | 16N | 11F 5N |
| hidden steady | 2.2207 | 0.0898 | 2.3444 | 3.0553 | 0.0684 | 0.0589 | 6F 18N | 24F |
| singular short | 1.9434 | 1.6711 | 1.3877 | 1.3417 | 5.5828 | 2.7430 | 14N 2O | 14N 2O |
| singular long | 12.1300 | 3.2507 | 12.5993 | 12.8495 | 6.9907 | 3.9079 | 16N | 16F |
| singular changed | 12.3811 | 11.4533 | 12.0207 | 11.8142 | 14.0964 | 11.6481 | 16N | 11F 5N |
| singular steady | 2.2029 | 0.0907 | 2.5307 | 3.5267 | 0.3242 | 0.0703 | 6F 18N | 24F |
| linked short | 2.4901 | 2.0976 | 1.6377 | 2.1571 | 5.6692 | 4.8208 | 14N 2O | 14N 2O |
| linked long | 13.1593 | 12.6145 | 12.9914 | 12.6406 | 14.3484 | 14.7318 | 16N | 16N |
| linked changed | 12.9765 | 12.2528 | 13.5942 | 12.7587 | 15.1562 | 15.9303 | 16N | 16N |
| linked steady | 2.8963 | 2.9124 | 3.0773 | 2.7626 | 2.4808 | 2.7914 | 24N | 24N |

## Loss audit

For Axis automatic divided by Spectrum automatic, the following lists every losing block by process, global graph index and family. Loss indices for all other method pairs are stored in the scores field of each [raw ledger](../evidence).

| Process | Index | Family | History | Ratio | Axis routes | Spectrum routes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0 | pair | short | 0.3583 | OOOO | OOOO |
| 1 | 0 | pair | long | 0.8009 | OOOO | OOOO |
| 1 | 0 | pair | steady | 0.7994 | FFFFFF | FFFFFF |
| 1 | 1 | pair | short | 0.8997 | OFFF | OFFF |
| 1 | 2 | pair | short | 0.9149 | OOOO | OOOO |
| 1 | 3 | pair | long | 0.9964 | OOOO | OOOO |
| 1 | 3 | pair | changed | 0.6281 | OOOO | OOOO |
| 1 | 4 | hidden | short | 0.9715 | NNOO | NNOO |
| 1 | 4 | hidden | changed | 0.8893 | NNNN | FFNN |
| 1 | 5 | hidden | changed | 0.9445 | NNNN | FFFN |
| 1 | 7 | hidden | short | 0.7480 | NNNN | NNNN |
| 1 | 8 | singular | changed | 0.5939 | NNNN | FFNN |
| 1 | 11 | singular | short | 0.6642 | NNNN | NNNN |
| 1 | 12 | linked | short | 0.8544 | NNOO | NNOO |
| 1 | 12 | linked | long | 0.9490 | NNNN | NNNN |
| 1 | 12 | linked | changed | 0.9583 | NNNN | NNNN |
| 1 | 14 | linked | steady | 0.8109 | NNNNNN | NNNNNN |
| 2 | 0 | pair | steady | 0.3147 | FFFFFF | FFFFFF |
| 2 | 1 | pair | short | 0.9367 | OFFF | OFFF |
| 2 | 1 | pair | long | 0.8352 | OFFF | OFFF |
| 2 | 2 | pair | long | 0.6940 | OOOO | OOOO |
| 2 | 3 | pair | short | 0.8897 | OOOO | OOOO |
| 2 | 4 | hidden | changed | 0.9958 | NNNN | FFNN |
| 2 | 5 | hidden | short | 0.5053 | NNNN | NNNN |
| 2 | 5 | hidden | changed | 0.8710 | NNNN | FFFN |
| 2 | 6 | hidden | short | 0.8063 | NNNN | NNNN |
| 2 | 6 | hidden | changed | 0.8966 | NNNN | FFNN |
| 2 | 8 | singular | changed | 0.6711 | NNNN | FFNN |
| 2 | 9 | singular | short | 0.9093 | NNNN | NNNN |
| 2 | 12 | linked | short | 0.9066 | NNOO | NNOO |
| 2 | 12 | linked | long | 0.9651 | NNNN | NNNN |
| 2 | 14 | linked | long | 0.9726 | NNNN | NNNN |
| 2 | 14 | linked | changed | 0.9816 | NNNN | NNNN |
| 2 | 14 | linked | steady | 0.8287 | NNNNNN | NNNNNN |
| 2 | 15 | linked | long | 0.9857 | NNNN | NNNN |
| 3 | 0 | pair | short | 0.6862 | OOOO | OOOO |
| 3 | 0 | pair | steady | 0.9575 | FFFFFF | FFFFFF |
| 3 | 1 | pair | short | 0.7197 | OFFF | OFFF |
| 3 | 1 | pair | long | 0.3518 | OFFF | OFFF |
| 3 | 2 | pair | short | 0.8184 | OOOO | OOOO |
| 3 | 3 | pair | changed | 0.7269 | OOOO | OOOO |
| 3 | 4 | hidden | changed | 0.8741 | NNNN | FFNN |
| 3 | 5 | hidden | changed | 0.8212 | NNNN | FFFN |
| 3 | 6 | hidden | short | 0.6869 | NNNN | NNNN |
| 3 | 6 | hidden | changed | 0.9940 | NNNN | FFNN |
| 3 | 8 | singular | changed | 0.7341 | NNNN | FFNN |
| 3 | 9 | singular | short | 0.5575 | NNNN | NNNN |
| 3 | 12 | linked | long | 0.9585 | NNNN | NNNN |
| 3 | 13 | linked | changed | 0.9522 | NNNN | NNNN |
| 3 | 13 | linked | steady | 0.7385 | NNNNNN | NNNNNN |
| 3 | 14 | linked | long | 0.8999 | NNNN | NNNN |
| 3 | 14 | linked | changed | 0.8001 | NNNN | NNNN |
| 3 | 14 | linked | steady | 0.9128 | NNNNNN | NNNNNN |
| 3 | 15 | linked | short | 0.8982 | NNNN | NNNN |
| 3 | 15 | linked | steady | 0.6574 | NNNNNN | NNNNNN |

Repeated processes use the same declarations, deadlines and host. They measure repeat variability. Treat the measured speedups as descriptive for this workload mix.
