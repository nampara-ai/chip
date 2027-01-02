# Measured wall time

The unit of comparison is a paired ratio of median elapsed times. A value above one favors the denominator. Each paid panel contains four requests, including construction. Steady uses a retained plan. See [timing definitions](../sdk/Timing.md).

## Paid histories for shared (48)

| Ratio | Primary | Repeat 2 | Repeat 3 | Primary W / T / L |
| --- | ---: | ---: | ---: | ---: |
| Spectrum auto / Residue auto | 0.959 | 1.019 | 1.022 | 25 / 0 / 23 |
| Native / Residue auto | 1.742 | 1.784 | 1.778 | 31 / 0 / 17 |
| Probe disabled / enabled | 1.251 | 1.233 | 1.289 | 27 / 0 / 21 |
| Spectrum explicit / Residue explicit | 0.959 | 0.959 | 0.942 | 21 / 0 / 27 |
| Native / Residue explicit | 1.454 | 1.350 | 1.381 | 28 / 0 / 20 |
| Fastest fixed / Residue auto | 0.919 | 0.995 | 0.995 | 16 / 0 / 32 |

## Paid histories for all (60)

| Ratio | Primary | Repeat 2 | Repeat 3 | Primary W / T / L |
| --- | ---: | ---: | ---: | ---: |
| Spectrum auto / Residue auto | 1.285 | 1.385 | 1.404 | 37 / 0 / 23 |
| Native / Residue auto | 2.272 | 2.469 | 2.405 | 43 / 0 / 17 |
| Probe disabled / enabled | 1.786 | 1.841 | 1.892 | 39 / 0 / 21 |
| Spectrum explicit / Residue explicit | 1.235 | 1.222 | 1.199 | 33 / 0 / 27 |
| Native / Residue explicit | 1.903 | 1.824 | 1.805 | 40 / 0 / 20 |
| Fastest fixed / Residue auto | 0.966 | 1.079 | 1.084 | 20 / 0 / 40 |

## Automatic selection relative to Spectrum

| Group | Short | Long | Changed | Steady | Paid | Paid 2 | Paid 3 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| pair | 0.968 | 1.182 | 1.067 | 1.927 | 1.069 | 1.125 | 1.114 |
| hidden | 0.724 | 0.792 | 0.783 | 1.355 | 0.766 | 0.914 | 1.157 |
| singular | 1.345 | 0.972 | 0.799 | 1.275 | 1.015 | 0.996 | 0.893 |
| linked | 1.072 | 0.980 | 1.005 | 1.117 | 1.018 | 1.054 | 0.948 |
| memory | 2.523 | 4.158 | 6.814 | 1.835 | 4.150 | 4.727 | 5.001 |
| shared | 1.002 | 0.972 | 0.905 | 1.389 | 0.959 | 1.019 | 1.022 |
| all | 1.206 | 1.299 | 1.355 | 1.468 | 1.285 | 1.385 | 1.404 |

## Primary ratios by family and history

| Family and history | Spectrum auto | Native | Probe off | Explicit gain over Spectrum | Explicit gain over native | Fastest fixed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| pair short | 0.968 | 1.051 | 0.879 | 0.838 | 1.364 | 0.591 |
| pair long | 1.182 | 6.703 | 1.008 | 0.882 | 10.012 | 0.526 |
| pair changed | 1.067 | 7.118 | 1.029 | 1.051 | 1.121 | 6.120 |
| pair steady | 1.927 | 31.937 | 0.710 | 0.953 | 51.414 | 0.528 |
| pair paid | 1.069 | 3.688 | 0.970 | 0.919 | 2.483 | 1.239 |
| hidden short | 0.724 | 0.649 | 0.808 | 0.797 | 0.679 | 0.605 |
| hidden long | 0.792 | 3.769 | 3.684 | 1.159 | 5.832 | 0.565 |
| hidden changed | 0.783 | 1.000 | 1.015 | 1.033 | 1.090 | 0.905 |
| hidden steady | 1.355 | 47.638 | 14.844 | 1.500 | 62.990 | 0.756 |
| hidden paid | 0.766 | 1.347 | 1.446 | 0.984 | 1.628 | 0.676 |
| singular short | 1.345 | 1.262 | 1.045 | 0.914 | 0.872 | 1.064 |
| singular long | 0.972 | 5.326 | 5.149 | 1.070 | 6.641 | 0.680 |
| singular changed | 0.799 | 1.053 | 1.064 | 0.998 | 1.070 | 0.960 |
| singular steady | 1.275 | 56.053 | 18.890 | 1.200 | 66.095 | 0.848 |
| singular paid | 1.015 | 1.920 | 1.789 | 0.992 | 1.837 | 0.886 |
| linked short | 1.072 | 0.927 | 0.991 | 0.894 | 0.311 | 0.927 |
| linked long | 0.980 | 0.989 | 0.984 | 0.992 | 0.844 | 0.978 |
| linked changed | 1.005 | 0.981 | 0.957 | 0.946 | 0.828 | 0.980 |
| linked steady | 1.117 | 0.968 | 1.027 | 0.972 | 0.951 | 0.888 |
| linked paid | 1.018 | 0.965 | 0.977 | 0.943 | 0.602 | 0.962 |
| memory short | 2.523 | 1.853 | 2.544 | 5.603 | 4.030 | 0.460 |
| memory long | 4.158 | 17.743 | 17.627 | 4.872 | 29.823 | 0.595 |
| memory changed | 6.814 | 8.623 | 9.101 | 1.426 | 1.450 | 5.948 |
| memory steady | 1.835 | 73.873 | 19.539 | 2.861 | 124.593 | 0.593 |
| memory paid | 4.150 | 6.569 | 7.417 | 3.389 | 5.585 | 1.176 |
| shared short | 1.002 | 0.945 | 0.926 | 0.860 | 0.708 | 0.771 |
| shared long | 0.972 | 3.397 | 2.083 | 1.021 | 4.254 | 0.667 |
| shared changed | 0.905 | 1.646 | 1.016 | 1.006 | 1.020 | 1.511 |
| shared steady | 1.389 | 16.953 | 3.781 | 1.137 | 21.240 | 0.740 |
| shared paid | 0.959 | 1.742 | 1.251 | 0.959 | 1.454 | 0.919 |
| all short | 1.206 | 1.082 | 1.134 | 1.251 | 1.003 | 0.695 |
| all long | 1.299 | 4.728 | 3.192 | 1.395 | 6.280 | 0.652 |
| all changed | 1.355 | 2.293 | 1.575 | 1.079 | 1.094 | 1.987 |
| all steady | 1.468 | 22.755 | 5.252 | 1.367 | 30.257 | 0.708 |
| all paid | 1.285 | 2.272 | 1.786 | 1.235 | 1.903 | 0.966 |

## Primary time and dispatch

Times below are medians across the four graph medians per family, in milliseconds per paid history or per retained request. Route totals count each deterministic history once. F means feedback, N native, O orbit and A anchor. The raw ledgers include setup and failed attempt charges.

| Graph | Spectrum | Residue | Probe off | Native | Spectrum law | Law | Spectrum routes | Residue routes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| pair short | 2.0924 | 2.3655 | 2.0258 | 2.0362 | 0.9871 | 1.4033 | 5F 11O | 5F 11O |
| pair long | 2.3828 | 1.6846 | 1.9364 | 10.2699 | 0.8314 | 0.9381 | 9F 7O | 9F 7O |
| pair changed | 1.2744 | 0.9639 | 0.7365 | 8.3023 | 8.6749 | 7.4202 | 16O | 16O |
| pair steady | 0.0594 | 0.0488 | 0.0370 | 1.8268 | 0.0291 | 0.0311 | 18F 6O | 18F 6O |
| hidden short | 2.0766 | 2.8278 | 2.2486 | 1.7138 | 1.9847 | 2.6640 | 14N 2O | 16N |
| hidden long | 2.9633 | 4.2959 | 16.0386 | 15.6297 | 3.1990 | 2.4400 | 16F | 16F |
| hidden changed | 11.2767 | 14.1519 | 15.4471 | 13.8635 | 13.6127 | 13.7397 | 13F 3N | 5F 11N |
| hidden steady | 0.0947 | 0.0763 | 2.1902 | 3.7398 | 0.0655 | 0.0563 | 24F | 24F |
| singular short | 2.5229 | 1.7747 | 2.0956 | 2.7141 | 2.7423 | 2.4666 | 14N 2O | 16N |
| singular long | 3.2992 | 3.0785 | 15.5431 | 15.1782 | 2.4788 | 2.6999 | 16F | 16F |
| singular changed | 11.7152 | 14.0854 | 14.3759 | 14.0646 | 12.9577 | 13.0401 | 13F 3N | 5F 11N |
| singular steady | 0.0905 | 0.0676 | 3.0649 | 3.7871 | 0.0674 | 0.0557 | 24F | 24F |
| linked short | 2.0828 | 1.9374 | 2.0281 | 1.8175 | 5.2903 | 6.2268 | 14N 2O | 16N |
| linked long | 17.1012 | 17.8756 | 16.3981 | 17.2359 | 20.2630 | 20.1800 | 16N | 16N |
| linked changed | 16.4991 | 15.7715 | 15.8991 | 17.3083 | 18.3875 | 19.0709 | 16N | 16N |
| linked steady | 4.1733 | 3.5567 | 3.6071 | 3.5600 | 3.6460 | 3.5834 | 24N | 24N |
| memory short | 2.5148 | 0.8978 | 2.5275 | 2.0688 | 2.5296 | 0.3711 | 14N 2O | 16F |
| memory long | 3.1870 | 0.8418 | 15.2302 | 13.9323 | 2.4382 | 0.5084 | 16F | 16F |
| memory changed | 11.1136 | 1.4336 | 14.2765 | 15.7699 | 12.8087 | 10.0740 | 13F 3N | 16F |
| memory steady | 0.0921 | 0.0523 | 2.4392 | 3.4217 | 0.0823 | 0.0293 | 24F | 24F |

## Loss audit

For Spectrum automatic divided by Residue automatic, the following lists every losing block by process, global graph index and family. Loss indices for all other method pairs are stored in the scores field of each [raw ledger](../evidence).

| Process | Index | Family | History | Ratio | Spectrum routes | Residue routes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0 | pair | short | 0.7429 | OFFF | OFFF |
| 1 | 1 | pair | short | 0.9027 | OOOO | OOOO |
| 1 | 1 | pair | changed | 0.7131 | OOOO | OOOO |
| 1 | 4 | hidden | changed | 0.6268 | FFFF | FFNN |
| 1 | 5 | hidden | short | 0.9075 | NNNN | NNNN |
| 1 | 5 | hidden | long | 0.5048 | FFFF | FFFF |
| 1 | 6 | hidden | short | 0.6797 | NNNN | NNNN |
| 1 | 6 | hidden | long | 0.9565 | FFFF | FFFF |
| 1 | 6 | hidden | changed | 0.6581 | FFFF | FNNN |
| 1 | 7 | hidden | short | 0.4425 | NOON | NNNN |
| 1 | 7 | hidden | long | 0.7117 | FFFF | FFFF |
| 1 | 7 | hidden | changed | 0.8894 | FFNN | FNNN |
| 1 | 8 | singular | changed | 0.6743 | FFFF | FFNN |
| 1 | 9 | singular | long | 0.7612 | FFFF | FFFF |
| 1 | 9 | singular | changed | 0.6664 | FFNF | FNNN |
| 1 | 10 | singular | long | 0.7488 | FFFF | FFFF |
| 1 | 10 | singular | changed | 0.7652 | FFFF | FNNN |
| 1 | 13 | linked | short | 0.8513 | NNNN | NNNN |
| 1 | 13 | linked | long | 0.9383 | NNNN | NNNN |
| 1 | 14 | linked | long | 0.9714 | NNNN | NNNN |
| 1 | 14 | linked | steady | 0.9286 | NNNNNN | NNNNNN |
| 1 | 15 | linked | short | 0.9582 | NOON | NNNN |
| 1 | 15 | linked | long | 0.9819 | NNNN | NNNN |
| 1 | 15 | linked | changed | 0.8861 | NNNN | NNNN |
| 2 | 0 | pair | changed | 0.8173 | OOOO | OOOO |
| 2 | 0 | pair | steady | 0.3018 | FFFFFF | FFFFFF |
| 2 | 2 | pair | short | 0.7580 | OOOF | OOOF |
| 2 | 2 | pair | long | 0.7077 | OFFF | OFFF |
| 2 | 3 | pair | short | 0.9712 | OOOF | OOOF |
| 2 | 4 | hidden | short | 0.8484 | NNNN | NNNN |
| 2 | 4 | hidden | changed | 0.6639 | FFFF | FFNN |
| 2 | 5 | hidden | changed | 0.8274 | FFNF | FNNN |
| 2 | 6 | hidden | long | 0.6451 | FFFF | FFFF |
| 2 | 6 | hidden | changed | 0.4185 | FFFF | FNNN |
| 2 | 7 | hidden | long | 0.8444 | FFFF | FFFF |
| 2 | 7 | hidden | changed | 0.8593 | FFNN | FNNN |
| 2 | 8 | singular | long | 0.9280 | FFFF | FFFF |
| 2 | 8 | singular | changed | 0.6859 | FFFF | FFNN |
| 2 | 9 | singular | short | 0.9259 | NNNN | NNNN |
| 2 | 9 | singular | changed | 0.8918 | FFNF | FNNN |
| 2 | 10 | singular | changed | 0.7642 | FFFF | FNNN |
| 2 | 11 | singular | long | 0.6769 | FFFF | FFFF |
| 2 | 12 | linked | steady | 0.9308 | NNNNNN | NNNNNN |
| 2 | 14 | linked | long | 0.9660 | NNNN | NNNN |
| 2 | 14 | linked | steady | 0.9134 | NNNNNN | NNNNNN |
| 2 | 15 | linked | short | 0.7782 | NOON | NNNN |
| 2 | 15 | linked | changed | 0.9492 | NNNN | NNNN |
| 3 | 1 | pair | long | 0.9469 | OOOO | OOOO |
| 3 | 1 | pair | steady | 0.5438 | OOOOOO | OOOOOO |
| 3 | 2 | pair | short | 0.7939 | OOOF | OOOF |
| 3 | 2 | pair | long | 0.7213 | OFFF | OFFF |
| 3 | 2 | pair | changed | 0.4945 | OOOO | OOOO |
| 3 | 3 | pair | long | 0.9695 | OFFF | OFFF |
| 3 | 4 | hidden | changed | 0.7950 | FFFF | FFNN |
| 3 | 6 | hidden | long | 0.8618 | FFFF | FFFF |
| 3 | 6 | hidden | changed | 0.5422 | FFFF | FNNN |
| 3 | 6 | hidden | steady | 0.6211 | FFFFFF | FFFFFF |
| 3 | 7 | hidden | changed | 0.9532 | FFNN | FNNN |
| 3 | 8 | singular | short | 0.9770 | NNNN | NNNN |
| 3 | 8 | singular | long | 0.7990 | FFFF | FFFF |
| 3 | 8 | singular | changed | 0.5066 | FFFF | FFNN |
| 3 | 9 | singular | changed | 0.9056 | FFNF | FNNN |
| 3 | 10 | singular | changed | 0.6084 | FFFF | FNNN |
| 3 | 11 | singular | short | 0.9658 | NOON | NNNN |
| 3 | 11 | singular | long | 0.9445 | FFFF | FFFF |
| 3 | 11 | singular | changed | 0.7506 | FFNN | FNNN |
| 3 | 12 | linked | short | 0.7273 | NNNN | NNNN |
| 3 | 12 | linked | long | 0.9260 | NNNN | NNNN |
| 3 | 12 | linked | changed | 0.9775 | NNNN | NNNN |
| 3 | 12 | linked | steady | 0.7301 | NNNNNN | NNNNNN |
| 3 | 13 | linked | long | 0.9950 | NNNN | NNNN |
| 3 | 13 | linked | changed | 0.9384 | NNNN | NNNN |
| 3 | 13 | linked | steady | 0.9659 | NNNNNN | NNNNNN |
| 3 | 14 | linked | short | 0.7567 | NNNN | NNNN |
| 3 | 14 | linked | long | 0.9244 | NNNN | NNNN |
| 3 | 15 | linked | short | 0.9610 | NOON | NNNN |
| 3 | 15 | linked | long | 0.9781 | NNNN | NNNN |
| 3 | 15 | linked | changed | 0.9284 | NNNN | NNNN |

Repeated processes use the same declarations, deadlines and host. They measure repeat variability. Treat the measured speedups as descriptive for this workload mix.
