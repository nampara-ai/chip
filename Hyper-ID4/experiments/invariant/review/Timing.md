# Measured time to exact state

The key is `e29a3f60244e1db2c0b2d52bbfb22f54`. The host reports INTEL(R) XEON(R) PLATINUM 8573C, Node v24.24.0, CPU 3, OMP_NUM_THREADS=1. All latency columns are milliseconds. Every row uses raw timings. See the [protocol](../Protocol.md) for boundaries and checks.

## First query at one quintillion ticks

Process one is primary. The 46 fresh draws comprise observers, clocks and long. Historical uses the original 18 transfer inputs. Each program has a new plan and session. Setup includes compilation and session creation. Paid includes setup and the first call. Route counts refer to that call.

| Process | Panel | Programs | Feedback | Trajectory | Median setup | Median paid | Max paid | At least 1 s |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | fresh | 46 | 26 | 20 | 0.9185 | 18.5537 | 92.6638 | 0 |
| 1 | observers | 18 | 18 | 0 | 1.7515 | 30.6690 | 92.6638 | 0 |
| 1 | clocks | 20 | 0 | 20 | 0.5051 | 4.0175 | 17.0989 | 0 |
| 1 | long | 8 | 8 | 0 | 5.5765 | 38.7716 | 88.6106 | 0 |
| 1 | historical | 18 | 18 | 0 | 0.7350 | 5.8523 | 48.2173 | 0 |
| 2 | fresh | 46 | 26 | 20 | 0.7537 | 18.2856 | 90.2208 | 0 |
| 2 | observers | 18 | 18 | 0 | 0.8741 | 21.6425 | 90.2208 | 0 |
| 2 | clocks | 20 | 0 | 20 | 0.5144 | 5.6367 | 18.4370 | 0 |
| 2 | long | 8 | 8 | 0 | 2.2328 | 22.2365 | 45.1706 | 0 |
| 2 | historical | 18 | 18 | 0 | 0.8224 | 6.8622 | 72.5667 | 0 |
| 3 | fresh | 46 | 26 | 20 | 0.8796 | 16.0908 | 103.1595 | 0 |
| 3 | observers | 18 | 18 | 0 | 2.2187 | 24.3488 | 103.1595 | 0 |
| 3 | clocks | 20 | 0 | 20 | 0.4957 | 3.6111 | 19.2703 | 0 |
| 3 | long | 8 | 8 | 0 | 1.9337 | 27.7419 | 51.2280 | 0 |
| 3 | historical | 18 | 18 | 0 | 0.7073 | 3.4225 | 46.6118 | 0 |

## Retained session

Medians across the same graphs after the initial answer. The first three columns use offsets from one quintillion. The final two summarize a 3073-bit deadline.

| Process | Panel | +1 | +173 | +43211 | 10²⁴ + 91 | 2³⁰⁷² + 331 | Last maximum |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | fresh | 1.7966 | 1.4953 | 2.2313 | 1.1437 | 2.9697 | 61.4220 |
| 1 | observers | 3.6020 | 3.0120 | 3.4037 | 2.1297 | 4.8982 | 29.5778 |
| 1 | clocks | 0.1716 | 0.1225 | 0.1212 | 0.1560 | 0.1607 | 1.5688 |
| 1 | long | 20.2771 | 21.0076 | 20.7299 | 28.3488 | 42.8268 | 61.4220 |
| 1 | historical | 0.4452 | 0.3546 | 0.3608 | 0.8784 | 1.3733 | 7.8846 |
| 2 | fresh | 1.7252 | 1.4074 | 1.8356 | 1.3308 | 2.3104 | 31.6171 |
| 2 | observers | 3.1516 | 2.9832 | 3.4509 | 2.3083 | 4.2091 | 26.7079 |
| 2 | clocks | 0.2001 | 0.1179 | 0.1122 | 0.1936 | 0.1644 | 2.1179 |
| 2 | long | 13.0178 | 12.3777 | 12.1500 | 18.3699 | 23.8083 | 31.6171 |
| 2 | historical | 0.6334 | 0.8425 | 0.6321 | 0.3986 | 2.1784 | 10.5326 |
| 3 | fresh | 1.8614 | 1.6106 | 1.9616 | 1.7437 | 2.4786 | 42.3192 |
| 3 | observers | 2.9536 | 3.5137 | 3.9795 | 3.9689 | 6.6644 | 20.1372 |
| 3 | clocks | 0.2061 | 0.1169 | 0.1487 | 0.1544 | 0.1817 | 4.8610 |
| 3 | long | 12.1829 | 12.6562 | 14.3952 | 16.1401 | 22.6777 | 42.3192 |
| 3 | historical | 0.4089 | 0.3812 | 0.4769 | 0.4399 | 1.4504 | 5.7224 |

## Bounded diagnostic at 200003 ticks

Each native call follows the last query on the same declaration. Both use the same original input. The automatic session retains its laws. The native worker reports zero skipped ticks. The ratio is the geometric mean of native time divided by retained query time. Losses count slower automatic calls. This fixed-order diagnostic has no compilation charge.

| Process | Panel | Median native | Median retained | Ratio | Losses | Ties |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | fresh | 15.9254 | 0.6022 | 9.143 | 8 | 0 |
| 1 | observers | 13.4722 | 3.4149 | 4.892 | 0 | 0 |
| 1 | clocks | 20.2215 | 0.1266 | 108.429 | 0 | 0 |
| 1 | long | 0.0147 | 0.1049 | 0.077 | 8 | 0 |
| 1 | historical | 12.9783 | 0.3791 | 23.263 | 0 | 0 |
| 2 | fresh | 17.3223 | 0.4755 | 11.235 | 7 | 0 |
| 2 | observers | 13.3085 | 1.8885 | 5.981 | 0 | 0 |
| 2 | clocks | 20.7026 | 0.1167 | 95.472 | 0 | 0 |
| 2 | long | 0.0159 | 0.0948 | 0.220 | 7 | 0 |
| 2 | historical | 17.5001 | 0.3779 | 28.739 | 0 | 0 |
| 3 | fresh | 17.7179 | 1.0310 | 9.307 | 8 | 0 |
| 3 | observers | 13.4729 | 2.1920 | 6.180 | 0 | 0 |
| 3 | clocks | 20.8409 | 0.1213 | 94.093 | 0 | 0 |
| 3 | long | 0.0140 | 0.0921 | 0.072 | 8 | 0 |
| 3 | historical | 12.9247 | 0.4177 | 21.308 | 1 | 0 |

## Four-method scheduler study

Each ratio is the geometric mean of reference time divided by Invariant time. Above one favors Invariant. Paid includes the short, long and changed histories with fresh plans. Each entry also gives Invariant losses and ties. Shared includes pair, hidden, singular and linked, with memory added for all. The [timing protocol](../sdk/Selection.md) defines the blocks.

| Process | Panel | Block | Phase / losses / ties | Residue / losses / ties | Native / losses / ties |
| --- | --- | --- | --- | --- | --- |
| 1 | shared | paid | 1.0876 / 24 / 0 | 1.9810 / 11 / 0 | 3.8897 / 3 / 0 |
| 1 | shared | short | 1.1649 / 5 / 0 | 1.1878 / 5 / 0 | 1.3683 / 3 / 0 |
| 1 | shared | long | 1.1990 / 8 / 0 | 1.9780 / 3 / 0 | 6.7570 / 0 / 0 |
| 1 | shared | changed | 0.9212 / 11 / 0 | 3.3088 / 3 / 0 | 6.3650 / 0 / 0 |
| 1 | shared | steady | 1.9909 / 3 / 0 | 1.7165 / 6 / 0 | 26.4454 / 0 / 0 |
| 1 | all | paid | 1.0903 / 29 / 0 | 1.6952 / 19 / 0 | 4.4450 / 3 / 0 |
| 1 | all | short | 1.1838 / 6 / 0 | 1.1129 / 8 / 0 | 1.5412 / 3 / 0 |
| 1 | all | long | 1.2275 / 9 / 0 | 1.5816 / 6 / 0 | 7.9715 / 0 / 0 |
| 1 | all | changed | 0.8919 / 14 / 0 | 2.7676 / 5 / 0 | 7.1486 / 0 / 0 |
| 1 | all | steady | 1.6676 / 6 / 0 | 1.4403 / 10 / 0 | 31.3053 / 0 / 0 |
| 1 | pair | paid | 0.6715 / 10 / 0 | 0.6938 / 9 / 0 | 5.5359 / 1 / 0 |
| 1 | pair | short | 0.5924 / 3 / 0 | 0.5844 / 3 / 0 | 1.1053 / 1 / 0 |
| 1 | pair | long | 0.6607 / 3 / 0 | 0.6076 / 3 / 0 | 11.0716 / 0 / 0 |
| 1 | pair | changed | 0.7736 / 4 / 0 | 0.9407 / 3 / 0 | 13.8633 / 0 / 0 |
| 1 | pair | steady | 0.9825 / 3 / 0 | 0.8542 / 4 / 0 | 35.1233 / 0 / 0 |
| 1 | hidden | paid | 0.8318 / 6 / 0 | 2.3831 / 1 / 0 | 3.0192 / 1 / 0 |
| 1 | hidden | short | 1.4996 / 0 / 0 | 1.3192 / 1 / 0 | 1.0706 / 1 / 0 |
| 1 | hidden | long | 0.9484 / 2 / 0 | 2.0927 / 0 / 0 | 5.7080 / 0 / 0 |
| 1 | hidden | changed | 0.4047 / 4 / 0 | 4.9021 / 0 / 0 | 4.5038 / 0 / 0 |
| 1 | hidden | steady | 1.3154 / 0 / 0 | 0.9497 / 2 / 0 | 30.0194 / 0 / 0 |
| 1 | singular | paid | 0.6852 / 8 / 0 | 2.5796 / 1 / 0 | 3.9419 / 1 / 0 |
| 1 | singular | short | 0.9889 / 2 / 0 | 1.2467 / 1 / 0 | 1.5780 / 1 / 0 |
| 1 | singular | long | 0.6454 / 3 / 0 | 2.4142 / 0 / 0 | 6.9696 / 0 / 0 |
| 1 | singular | changed | 0.5040 / 3 / 0 | 5.7031 / 0 / 0 | 5.5696 / 0 / 0 |
| 1 | singular | steady | 1.4019 / 0 / 0 | 1.3399 / 0 / 0 | 54.2113 / 0 / 0 |
| 1 | linked | paid | 3.6562 / 0 / 0 | 3.6104 / 0 / 0 | 3.4743 / 0 / 0 |
| 1 | linked | short | 2.0957 / 0 / 0 | 2.0708 / 0 / 0 | 1.8773 / 0 / 0 |
| 1 | linked | long | 5.1102 / 0 / 0 | 4.9862 / 0 / 0 | 4.7328 / 0 / 0 |
| 1 | linked | changed | 4.5635 / 0 / 0 | 4.5577 / 0 / 0 | 4.7199 / 0 / 0 |
| 1 | linked | steady | 8.6727 / 0 / 0 | 7.9863 / 0 / 0 | 8.5569 / 0 / 0 |
| 1 | memory | paid | 1.1010 / 5 / 0 | 0.9090 / 8 / 0 | 7.5810 / 0 / 0 |
| 1 | memory | short | 1.2625 / 1 / 0 | 0.8577 / 3 / 0 | 2.4808 / 0 / 0 |
| 1 | memory | long | 1.3484 / 1 / 0 | 0.6466 / 3 / 0 | 15.4416 / 0 / 0 |
| 1 | memory | changed | 0.7840 / 3 / 0 | 1.3546 / 2 / 0 | 11.3737 / 0 / 0 |
| 1 | memory | steady | 0.8209 / 3 / 0 | 0.7140 / 4 / 0 | 61.4735 / 0 / 0 |
| 2 | shared | paid | 1.0917 / 25 / 0 | 1.8393 / 15 / 0 | 3.4528 / 6 / 0 |
| 2 | shared | short | 1.0331 / 8 / 0 | 1.0946 / 8 / 0 | 1.1367 / 6 / 0 |
| 2 | shared | long | 1.1004 / 9 / 0 | 1.7886 / 4 / 0 | 5.8858 / 0 / 0 |
| 2 | shared | changed | 1.1445 / 8 / 0 | 3.1783 / 3 / 0 | 6.1530 / 0 / 0 |
| 2 | shared | steady | 1.7076 / 5 / 0 | 1.6678 / 6 / 0 | 26.6887 / 0 / 0 |
| 2 | all | paid | 1.1048 / 30 / 0 | 1.6879 / 21 / 0 | 3.9956 / 6 / 0 |
| 2 | all | short | 1.1321 / 9 / 0 | 1.1966 / 9 / 0 | 1.3554 / 6 / 0 |
| 2 | all | long | 1.0829 / 12 / 0 | 1.4179 / 8 / 0 | 6.8188 / 0 / 0 |
| 2 | all | changed | 1.1000 / 9 / 0 | 2.8343 / 4 / 0 | 6.9019 / 0 / 0 |
| 2 | all | steady | 1.4389 / 9 / 0 | 1.3835 / 10 / 0 | 30.4519 / 0 / 0 |
| 2 | pair | paid | 0.6668 / 10 / 0 | 0.6408 / 11 / 0 | 5.2052 / 1 / 0 |
| 2 | pair | short | 0.5268 / 4 / 0 | 0.7313 / 4 / 0 | 1.2279 / 1 / 0 |
| 2 | pair | long | 0.4841 / 4 / 0 | 0.4186 / 4 / 0 | 8.4177 / 0 / 0 |
| 2 | pair | changed | 1.1626 / 2 / 0 | 0.8596 / 3 / 0 | 13.6447 / 0 / 0 |
| 2 | pair | steady | 0.7957 / 4 / 0 | 0.7590 / 4 / 0 | 35.9956 / 0 / 0 |
| 2 | hidden | paid | 0.7006 / 8 / 0 | 1.9800 / 2 / 0 | 2.2086 / 3 / 0 |
| 2 | hidden | short | 0.9210 / 2 / 0 | 0.9117 / 2 / 0 | 0.6982 / 3 / 0 |
| 2 | hidden | long | 0.6738 / 3 / 0 | 1.9760 / 0 / 0 | 3.9266 / 0 / 0 |
| 2 | hidden | changed | 0.5540 / 3 / 0 | 4.3086 / 0 / 0 | 3.9292 / 0 / 0 |
| 2 | hidden | steady | 0.9929 / 1 / 0 | 0.8998 / 2 / 0 | 38.7548 / 0 / 0 |
| 2 | singular | paid | 0.8558 / 7 / 0 | 2.7618 / 2 / 0 | 3.8861 / 2 / 0 |
| 2 | singular | short | 1.0157 / 2 / 0 | 1.0945 / 2 / 0 | 1.0013 / 2 / 0 |
| 2 | singular | long | 0.9198 / 2 / 0 | 2.6716 / 0 / 0 | 8.0410 / 0 / 0 |
| 2 | singular | changed | 0.6709 / 3 / 0 | 7.2047 / 0 / 0 | 7.2887 / 0 / 0 |
| 2 | singular | steady | 1.3440 / 0 / 0 | 1.2921 / 0 / 0 | 45.1963 / 0 / 0 |
| 2 | linked | paid | 3.5532 / 0 / 0 | 3.2661 / 0 / 0 | 3.1815 / 0 / 0 |
| 2 | linked | short | 2.3116 / 0 / 0 | 1.9671 / 0 / 0 | 1.9444 / 0 / 0 |
| 2 | linked | long | 4.8870 / 0 / 0 | 4.6311 / 0 / 0 | 4.5154 / 0 / 0 |
| 2 | linked | changed | 3.9711 / 0 / 0 | 3.8243 / 0 / 0 | 3.6679 / 0 / 0 |
| 2 | linked | steady | 8.0076 / 0 / 0 | 8.7676 / 0 / 0 | 8.0469 / 0 / 0 |
| 2 | memory | paid | 1.1589 / 5 / 0 | 1.1972 / 6 / 0 | 7.1645 / 0 / 0 |
| 2 | memory | short | 1.6325 / 1 / 0 | 1.7092 / 1 / 0 | 2.7400 / 0 / 0 |
| 2 | memory | long | 1.0157 / 3 / 0 | 0.5601 / 4 / 0 | 12.2832 / 0 / 0 |
| 2 | memory | changed | 0.9386 / 1 / 0 | 1.7924 / 1 / 0 | 10.9269 / 0 / 0 |
| 2 | memory | steady | 0.7255 / 4 / 0 | 0.6552 / 4 / 0 | 51.6136 / 0 / 0 |
| 3 | shared | paid | 1.1931 / 22 / 0 | 1.9677 / 12 / 0 | 3.8570 / 3 / 0 |
| 3 | shared | short | 1.3353 / 6 / 0 | 1.3020 / 5 / 0 | 1.4701 / 3 / 0 |
| 3 | shared | long | 1.2834 / 6 / 0 | 2.0136 / 3 / 0 | 6.6931 / 0 / 0 |
| 3 | shared | changed | 0.9912 / 10 / 0 | 2.9058 / 4 / 0 | 5.8314 / 0 / 0 |
| 3 | shared | steady | 2.1111 / 5 / 0 | 1.8045 / 6 / 0 | 27.8362 / 0 / 0 |
| 3 | all | paid | 1.1877 / 27 / 0 | 1.6450 / 19 / 0 | 4.4806 / 3 / 0 |
| 3 | all | short | 1.4407 / 7 / 0 | 1.2363 / 7 / 0 | 1.8236 / 3 / 0 |
| 3 | all | long | 1.1637 / 8 / 0 | 1.4984 / 6 / 0 | 7.5777 / 0 / 0 |
| 3 | all | changed | 0.9994 / 12 / 0 | 2.4028 / 6 / 0 | 6.5092 / 0 / 0 |
| 3 | all | steady | 1.7028 / 9 / 0 | 1.4868 / 10 / 0 | 34.4376 / 0 / 0 |
| 3 | pair | paid | 0.6897 / 7 / 0 | 0.6205 / 10 / 0 | 5.6050 / 1 / 0 |
| 3 | pair | short | 0.4595 / 3 / 0 | 0.6215 / 3 / 0 | 1.0923 / 1 / 0 |
| 3 | pair | long | 0.7974 / 2 / 0 | 0.5628 / 3 / 0 | 10.7545 / 0 / 0 |
| 3 | pair | changed | 0.8955 / 2 / 0 | 0.6829 / 4 / 0 | 14.9896 / 0 / 0 |
| 3 | pair | steady | 0.7493 / 4 / 0 | 0.6232 / 4 / 0 | 28.0131 / 0 / 0 |
| 3 | hidden | paid | 0.8398 / 8 / 0 | 2.3671 / 2 / 0 | 3.1097 / 2 / 0 |
| 3 | hidden | short | 1.1355 / 2 / 0 | 1.0051 / 2 / 0 | 0.9951 / 2 / 0 |
| 3 | hidden | long | 1.0393 / 2 / 0 | 2.7647 / 0 / 0 | 7.0380 / 0 / 0 |
| 3 | hidden | changed | 0.5020 / 4 / 0 | 4.7726 / 0 / 0 | 4.2937 / 0 / 0 |
| 3 | hidden | steady | 1.2638 / 1 / 0 | 0.9254 / 2 / 0 | 33.6835 / 0 / 0 |
| 3 | singular | paid | 0.8525 / 7 / 0 | 2.5962 / 0 / 0 | 3.5119 / 0 / 0 |
| 3 | singular | short | 2.0695 / 1 / 0 | 1.6014 / 0 / 0 | 1.7488 / 0 / 0 |
| 3 | singular | long | 0.7944 / 2 / 0 | 2.7032 / 0 / 0 | 6.5797 / 0 / 0 |
| 3 | singular | changed | 0.3769 / 4 / 0 | 4.0425 / 0 / 0 | 3.7642 / 0 / 0 |
| 3 | singular | steady | 1.6966 / 0 / 0 | 1.5190 / 0 / 0 | 52.7992 / 0 / 0 |
| 3 | linked | paid | 4.1039 / 0 / 0 | 3.9314 / 0 / 0 | 3.6155 / 0 / 0 |
| 3 | linked | short | 2.9442 / 0 / 0 | 2.8723 / 0 / 0 | 2.4572 / 0 / 0 |
| 3 | linked | long | 4.1204 / 0 / 0 | 3.9091 / 0 / 0 | 4.0297 / 0 / 0 |
| 3 | linked | changed | 5.6975 / 0 / 0 | 5.4117 / 0 / 0 | 4.7731 / 0 / 0 |
| 3 | linked | steady | 12.3625 / 0 / 0 | 12.1049 / 0 / 0 | 12.0513 / 0 / 0 |
| 3 | memory | paid | 1.1664 / 5 / 0 | 0.8035 / 7 / 0 | 8.1593 / 0 / 0 |
| 3 | memory | short | 1.9527 / 1 / 0 | 1.0049 / 2 / 0 | 4.3175 / 0 / 0 |
| 3 | memory | long | 0.7867 / 2 / 0 | 0.4594 / 3 / 0 | 12.4499 / 0 / 0 |
| 3 | memory | changed | 1.0329 / 2 / 0 | 1.1234 / 2 / 0 | 10.1053 / 0 / 0 |
| 3 | memory | steady | 0.7209 / 4 / 0 | 0.6851 / 4 / 0 | 80.6721 / 0 / 0 |

The file index equals four times the zero-based graph index plus zero for short, one for long or two for changed. See each ledger for losses against all references.

| Process | All paid losses against Phase |
| --- | --- |
| 1 | 0, 1, 2, 5, 6, 8, 10, 12, 13, 14, 17, 18, 22, 25, 26, 30, 33, 37, 38, 40, 41, 42, 44, 46, 64, 66, 74, 77, 78 |
| 2 | 0, 1, 4, 5, 8, 9, 10, 12, 13, 14, 17, 18, 21, 24, 26, 28, 29, 30, 34, 37, 40, 42, 44, 45, 46, 65, 66, 69, 72, 77 |
| 3 | 0, 2, 5, 8, 12, 13, 14, 17, 18, 20, 22, 26, 28, 29, 30, 34, 38, 40, 41, 42, 45, 46, 66, 72, 73, 74, 77 |

## Automatic choices

Each paid history contributes one four-letter trace per graph, checked across all six rounds.

| Process | Family | Trajectory | Sparse | Feedback | Orbit | Native | Anchor | Mosaic | Hierarchy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | pair | 0 | 0 | 6 | 42 | 0 | 0 | 0 | 0 |
| 1 | hidden | 44 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| 1 | singular | 44 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| 1 | linked | 0 | 48 | 0 | 0 | 0 | 0 | 0 | 0 |
| 1 | memory | 0 | 0 | 48 | 0 | 0 | 0 | 0 | 0 |
| 2 | pair | 0 | 0 | 6 | 42 | 0 | 0 | 0 | 0 |
| 2 | hidden | 44 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| 2 | singular | 44 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| 2 | linked | 0 | 48 | 0 | 0 | 0 | 0 | 0 | 0 |
| 2 | memory | 0 | 0 | 48 | 0 | 0 | 0 | 0 | 0 |
| 3 | pair | 0 | 0 | 6 | 42 | 0 | 0 | 0 | 0 |
| 3 | hidden | 44 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| 3 | singular | 44 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| 3 | linked | 0 | 48 | 0 | 0 | 0 | 0 | 0 | 0 |
| 3 | memory | 0 | 0 | 48 | 0 | 0 | 0 | 0 | 0 |
