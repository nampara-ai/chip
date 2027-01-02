# Phase timing and losses

Each ratio is reference wall time divided by Phase wall time. Paid combines short, long and changed with equal weight. Each paid history starts from a fresh compiler and contains four calls. Steady uses six individual requests on a retained plan. The main comparison uses the four shared families with Spectrum as reference. See the [protocol](../phase/Timing.md).

## Spectrum reference

| Panel | Paid | Repeat 2 | Repeat 3 | W / T / L | Short | Long | Changed | Steady |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| shared | 1.521 | 1.634 | 1.634 | 29 / 0 / 19 | 1.027 | 1.431 | 2.393 | 0.794 |
| all | 1.828 | 1.949 | 1.964 | 41 / 0 / 19 | 1.126 | 1.690 | 3.213 | 0.935 |
| pair | 0.886 | 1.078 | 1.010 | 5 / 0 / 7 | 1.035 | 0.736 | 0.915 | 0.630 |
| hidden | 3.119 | 2.878 | 2.733 | 10 / 0 / 2 | 1.327 | 3.001 | 7.619 | 0.737 |
| singular | 1.964 | 2.332 | 2.580 | 9 / 0 / 3 | 0.781 | 1.997 | 4.860 | 0.838 |
| linked | 0.985 | 0.986 | 1.000 | 5 / 0 / 7 | 1.037 | 0.951 | 0.969 | 1.020 |
| memory | 3.822 | 3.946 | 4.104 | 12 / 0 / 0 | 1.626 | 3.293 | 10.429 | 1.804 |

## Residue reference

| Panel | Paid | Repeat 2 | Repeat 3 | W / T / L | Short | Long | Changed | Steady |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| shared | 1.480 | 1.594 | 1.514 | 25 / 0 / 23 | 0.942 | 1.578 | 2.180 | 0.656 |
| all | 1.359 | 1.373 | 1.379 | 29 / 0 / 31 | 0.917 | 1.382 | 1.981 | 0.751 |
| pair | 0.716 | 0.912 | 0.770 | 2 / 0 / 10 | 0.712 | 0.830 | 0.621 | 0.556 |
| hidden | 2.961 | 3.031 | 2.784 | 10 / 0 / 2 | 1.163 | 2.937 | 7.600 | 0.529 |
| singular | 2.274 | 2.518 | 2.595 | 9 / 0 / 3 | 0.962 | 2.572 | 4.754 | 0.636 |
| linked | 0.996 | 0.927 | 0.946 | 4 / 0 / 8 | 0.990 | 0.990 | 1.007 | 0.989 |
| memory | 0.965 | 0.757 | 0.948 | 4 / 0 / 8 | 0.821 | 0.811 | 1.352 | 1.288 |

## Native reference

| Panel | Paid | Repeat 2 | Repeat 3 | W / T / L | Short | Long | Changed | Steady |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| shared | 2.422 | 2.533 | 2.608 | 35 / 0 / 13 | 0.930 | 4.016 | 3.804 | 12.080 |
| all | 2.936 | 2.976 | 3.151 | 47 / 0 / 13 | 1.092 | 4.895 | 4.732 | 17.536 |
| pair | 4.142 | 4.531 | 4.084 | 11 / 0 / 1 | 1.379 | 6.233 | 8.267 | 23.652 |
| hidden | 3.477 | 3.377 | 3.462 | 10 / 0 / 2 | 0.894 | 7.046 | 6.676 | 20.616 |
| singular | 2.545 | 3.081 | 3.454 | 9 / 0 / 3 | 0.637 | 6.396 | 4.045 | 34.408 |
| linked | 0.939 | 0.873 | 0.947 | 5 / 0 / 7 | 0.952 | 0.926 | 0.938 | 1.269 |
| memory | 6.338 | 5.669 | 6.716 | 12 / 0 / 0 | 2.079 | 10.808 | 11.330 | 77.870 |

## All three processes on the shared families

| History | Reference | First | Second | Third |
| --- | ---: | ---: | ---: | ---: |
| short | spectrum | 1.027 | 1.055 | 1.075 |
| short | residue | 0.942 | 0.947 | 0.908 |
| short | native | 0.930 | 0.903 | 0.948 |
| long | spectrum | 1.431 | 1.505 | 1.533 |
| long | residue | 1.578 | 1.660 | 1.610 |
| long | native | 4.016 | 4.219 | 4.514 |
| changed | spectrum | 2.393 | 2.748 | 2.645 |
| changed | residue | 2.180 | 2.575 | 2.375 |
| changed | native | 3.804 | 4.267 | 4.147 |
| steady | spectrum | 0.794 | 0.673 | 0.726 |
| steady | residue | 0.656 | 0.565 | 0.585 |
| steady | native | 12.080 | 9.967 | 11.192 |

## First process elapsed times

Median of graph medians in milliseconds. The last column concatenates the four Phase session traces. X denotes the new route, N native, F feedback, A anchor and O orbit. The [raw ledgers](../evidence) retain every interval, route and loss index.

| Block | Spectrum | Residue | Native | Phase | Traces |
| --- | ---: | ---: | ---: | ---: | ---: |
| pair short | 1.3296 | 0.5990 | 1.1918 | 1.0919 | OOOO OFFF OOOO OOOO |
| pair long | 0.7264 | 0.7958 | 8.0120 | 1.2647 | OOOO OFFF OOOO OOOO |
| pair changed | 0.8918 | 0.5051 | 8.7245 | 1.3177 | OOOO OOOO OOOO OOOO |
| pair steady | 0.0556 | 0.0489 | 2.1429 | 0.0659 | OOOOOO FFFFFF FFFFFF OOOOOO |
| hidden short | 2.1114 | 2.0731 | 1.5007 | 1.9605 | XXXX XXXX XXXX XXXX |
| hidden long | 4.6531 | 5.4440 | 11.5738 | 2.0205 | XXXX XXXX XXXX XXXX |
| hidden changed | 13.8082 | 14.1902 | 11.0767 | 1.7881 | XXXX XXXX XXXX XXXX |
| hidden steady | 0.0911 | 0.0646 | 2.4506 | 0.1183 | XXXXXX XXXXXX XXXXXX XXXXXX |
| singular short | 1.6171 | 1.9553 | 1.1983 | 1.9459 | XXXX XXXX XXXX XXXX |
| singular long | 3.9444 | 3.9364 | 11.7065 | 2.1557 | XXXX XXXX XXXX XXXX |
| singular changed | 12.8890 | 13.5297 | 10.8833 | 2.8115 | XXXX XXXX XXXX XXXX |
| singular steady | 0.0702 | 0.0565 | 2.8333 | 0.0947 | XXXXXX XXXXXX XXXXXX XXXXXX |
| linked short | 1.4599 | 1.6165 | 1.3360 | 1.7185 | NNNN NNNN NNNN NNNN |
| linked long | 12.2232 | 13.5410 | 11.6002 | 13.4341 | NNNN NNNN NNNN NNNN |
| linked changed | 14.3289 | 15.6784 | 13.2671 | 14.5247 | NNNN NNNN NNNN NNNN |
| linked steady | 2.8181 | 2.9071 | 3.1443 | 2.6288 | NNNNNN NNNNNN NNNNNN NNNNNN |
| memory short | 1.3500 | 0.6325 | 1.8733 | 0.7802 | XXXX XXXX XXXX XXXX |
| memory long | 3.4303 | 0.9485 | 11.6586 | 1.0773 | XXXX XXXX XXXX XXXX |
| memory changed | 10.4874 | 1.2103 | 11.1487 | 0.9335 | XXXX XXXX XXXX XXXX |
| memory steady | 0.0591 | 0.0427 | 2.5410 | 0.0343 | XXXXXX XXXXXX XXXXXX XXXXXX |

## All losses relative to Spectrum

| Process | Index | Group | History | Ratio | Spectrum | Phase |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0 | pair | long | 0.5426 | OOOO | OOOO |
| 1 | 0 | pair | changed | 0.7695 | OOOO | OOOO |
| 1 | 0 | pair | steady | 0.2481 | OOOOOO | OOOOOO |
| 1 | 1 | pair | short | 0.9171 | OFFF | OFFF |
| 1 | 1 | pair | steady | 0.8301 | FFFFFF | FFFFFF |
| 1 | 2 | pair | short | 0.8097 | OOOO | OOOO |
| 1 | 2 | pair | long | 0.6318 | OOOO | OOOO |
| 1 | 2 | pair | changed | 0.6293 | OOOO | OOOO |
| 1 | 2 | pair | steady | 0.8796 | FFFFFF | FFFFFF |
| 1 | 3 | pair | long | 0.8228 | OOOO | OOOO |
| 1 | 3 | pair | steady | 0.8668 | OOOOOO | OOOOOO |
| 1 | 4 | hidden | short | 0.5631 | NNNN | XXXX |
| 1 | 4 | hidden | steady | 0.9178 | FFFFFF | XXXXXX |
| 1 | 5 | hidden | short | 0.8330 | NNNN | XXXX |
| 1 | 5 | hidden | steady | 0.4221 | FFFFFF | XXXXXX |
| 1 | 6 | hidden | steady | 0.8626 | FFFFFF | XXXXXX |
| 1 | 7 | hidden | steady | 0.8824 | FFFFFF | XXXXXX |
| 1 | 8 | singular | short | 0.9551 | NNNN | XXXX |
| 1 | 8 | singular | steady | 0.9044 | FFFFFF | XXXXXX |
| 1 | 9 | singular | short | 0.8934 | NNNN | XXXX |
| 1 | 9 | singular | steady | 0.7150 | FFFFFF | XXXXXX |
| 1 | 10 | singular | short | 0.4339 | NOON | XXXX |
| 1 | 10 | singular | steady | 0.7735 | FFFFFF | XXXXXX |
| 1 | 11 | singular | steady | 0.9880 | FFFFFF | XXXXXX |
| 1 | 12 | linked | short | 0.7254 | NNNN | NNNN |
| 1 | 12 | linked | long | 0.8990 | NNNN | NNNN |
| 1 | 12 | linked | changed | 0.9515 | NNNN | NNNN |
| 1 | 13 | linked | changed | 0.8539 | NNNN | NNNN |
| 1 | 13 | linked | steady | 0.9323 | NNNNNN | NNNNNN |
| 1 | 14 | linked | long | 0.9272 | NNNN | NNNN |
| 1 | 15 | linked | short | 0.7134 | NNON | NNNN |
| 1 | 15 | linked | long | 0.9187 | NNNN | NNNN |
| 1 | 15 | linked | steady | 0.8203 | NNNNNN | NNNNNN |
| 2 | 0 | pair | long | 0.7268 | OOOO | OOOO |
| 2 | 1 | pair | short | 0.6108 | OFFF | OFFF |
| 2 | 1 | pair | steady | 0.7151 | FFFFFF | FFFFFF |
| 2 | 2 | pair | short | 0.9901 | OOOO | OOOO |
| 2 | 2 | pair | long | 0.6221 | OOOO | OOOO |
| 2 | 2 | pair | steady | 0.7232 | FFFFFF | FFFFFF |
| 2 | 3 | pair | changed | 0.9842 | OOOO | OOOO |
| 2 | 3 | pair | steady | 0.8395 | OOOOOO | OOOOOO |
| 2 | 4 | hidden | short | 0.8752 | NNNN | XXXX |
| 2 | 4 | hidden | steady | 0.2473 | FFFFFF | XXXXXX |
| 2 | 5 | hidden | short | 0.9895 | NNNN | XXXX |
| 2 | 5 | hidden | steady | 0.1474 | FFFFFF | XXXXXX |
| 2 | 6 | hidden | short | 0.8366 | NOON | XXXX |
| 2 | 6 | hidden | steady | 0.5026 | FFFFFF | XXXXXX |
| 2 | 7 | hidden | steady | 0.7196 | FFFFFF | XXXXXX |
| 2 | 8 | singular | short | 0.6669 | NNNN | XXXX |
| 2 | 8 | singular | steady | 0.7572 | FFFFFF | XXXXXX |
| 2 | 9 | singular | steady | 0.7411 | FFFFFF | XXXXXX |
| 2 | 10 | singular | steady | 0.7549 | FFFFFF | XXXXXX |
| 2 | 11 | singular | steady | 0.6644 | FFFFFF | XXXXXX |
| 2 | 12 | linked | short | 0.6128 | NNNN | NNNN |
| 2 | 12 | linked | long | 0.9653 | NNNN | NNNN |
| 2 | 12 | linked | changed | 0.9662 | NNNN | NNNN |
| 2 | 12 | linked | steady | 0.8845 | NNNNNN | NNNNNN |
| 2 | 13 | linked | changed | 0.9788 | NNNN | NNNN |
| 2 | 13 | linked | steady | 0.9151 | NNNNNN | NNNNNN |
| 2 | 14 | linked | long | 0.9298 | NNNN | NNNN |
| 2 | 15 | linked | short | 0.6645 | NNON | NNNN |
| 2 | 15 | linked | steady | 0.8960 | NNNNNN | NNNNNN |
| 3 | 0 | pair | short | 0.9478 | OOOO | OOOO |
| 3 | 0 | pair | changed | 0.7249 | OOOO | OOOO |
| 3 | 0 | pair | steady | 0.5917 | OOOOOO | OOOOOO |
| 3 | 1 | pair | short | 0.6429 | OFFF | OFFF |
| 3 | 1 | pair | steady | 0.7839 | FFFFFF | FFFFFF |
| 3 | 2 | pair | short | 0.7088 | OOOO | OOOO |
| 3 | 2 | pair | long | 0.4697 | OOOO | OOOO |
| 3 | 3 | pair | long | 0.8567 | OOOO | OOOO |
| 3 | 3 | pair | steady | 0.9331 | OOOOOO | OOOOOO |
| 3 | 4 | hidden | short | 0.6823 | NNNN | XXXX |
| 3 | 4 | hidden | steady | 0.4177 | FFFFFF | XXXXXX |
| 3 | 5 | hidden | short | 0.7512 | NNNN | XXXX |
| 3 | 5 | hidden | steady | 0.1365 | FFFFFF | XXXXXX |
| 3 | 6 | hidden | short | 0.9875 | NOON | XXXX |
| 3 | 6 | hidden | steady | 0.6528 | FFFFFF | XXXXXX |
| 3 | 7 | hidden | steady | 0.7233 | FFFFFF | XXXXXX |
| 3 | 8 | singular | short | 0.8604 | NNNN | XXXX |
| 3 | 8 | singular | steady | 0.8844 | FFFFFF | XXXXXX |
| 3 | 9 | singular | steady | 0.6667 | FFFFFF | XXXXXX |
| 3 | 10 | singular | short | 0.5999 | NOON | XXXX |
| 3 | 10 | singular | steady | 0.8621 | FFFFFF | XXXXXX |
| 3 | 11 | singular | steady | 0.9095 | FFFFFF | XXXXXX |
| 3 | 12 | linked | long | 0.7706 | NNNN | NNNN |
| 3 | 12 | linked | changed | 0.8409 | NNNN | NNNN |
| 3 | 12 | linked | steady | 0.9953 | NNNNNN | NNNNNN |
| 3 | 13 | linked | short | 0.8903 | NNNN | NNNN |
| 3 | 13 | linked | steady | 0.9793 | NNNNNN | NNNNNN |
| 3 | 14 | linked | long | 0.9292 | NNNN | NNNN |
| 3 | 14 | linked | changed | 0.9230 | NNNN | NNNN |
| 3 | 15 | linked | short | 0.9544 | NNON | NNNN |
| 3 | 15 | linked | long | 0.9246 | NNNN | NNNN |
| 3 | 15 | linked | changed | 0.9357 | NNNN | NNNN |
| 3 | 15 | linked | steady | 0.8485 | NNNNNN | NNNNNN |

All comparisons include the cost of the route that answered. The raw records retain all losses relative to each reference.
