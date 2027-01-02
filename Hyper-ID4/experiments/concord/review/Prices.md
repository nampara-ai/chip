# Exact state query latency

The first process supplies the primary scores. All three use INTEL(R) XEON(R) PLATINUM 8573C, Node v24.24.0, CPU 3, OMP_NUM_THREADS=1 and seed `aa89d5ba288b1c631ad37e9632fc1c54`. Each row reports wall time in milliseconds. The paid endpoint starts before compilation and ends at the first automatic result for one quintillion ticks. The remaining columns show retained medians at one quintillion plus one, 10²⁴ plus 91 and 2³⁰⁷² plus 331. Each request begins from the same original state. All outputs include the entire state.

| Run | Family | N | Paid median | Paid max | ≥1 s | +1 | 10²⁴+91 | 3073 bits | First route |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | all | 106 | 19.5183 | 100.7362 | 0 | 3.8191 | 4.0803 | 6.2203 | 86 feedback, 20 trajectory |
| 1 | observers | 18 | 29.3436 | 79.5882 | 0 | 3.2580 | 2.2376 | 4.7606 | 18 feedback |
| 1 | clocks | 20 | 4.3372 | 17.5008 | 0 | 0.1650 | 0.1467 | 0.1378 | 20 trajectory |
| 1 | long | 8 | 24.1856 | 75.9814 | 0 | 12.6060 | 14.6314 | 25.3033 | 8 feedback |
| 1 | signal | 36 | 22.5133 | 100.7362 | 0 | 5.8820 | 7.2050 | 9.4079 | 36 feedback |
| 1 | grid | 24 | 11.5991 | 40.5827 | 0 | 2.9514 | 3.8619 | 3.8408 | 24 feedback |
| 2 | all | 106 | 17.9718 | 98.6547 | 0 | 4.0991 | 5.1095 | 6.0720 | 86 feedback, 20 trajectory |
| 2 | observers | 18 | 30.0977 | 82.9471 | 0 | 2.7446 | 2.7512 | 5.6752 | 18 feedback |
| 2 | clocks | 20 | 3.9788 | 14.7838 | 0 | 0.1537 | 0.1184 | 0.1479 | 20 trajectory |
| 2 | long | 8 | 23.4867 | 44.0703 | 0 | 9.9173 | 18.1139 | 23.8132 | 8 feedback |
| 2 | signal | 36 | 20.2791 | 98.6547 | 0 | 5.2966 | 6.8867 | 8.6521 | 36 feedback |
| 2 | grid | 24 | 12.9955 | 43.7504 | 0 | 3.9752 | 4.0827 | 3.8146 | 24 feedback |
| 3 | all | 106 | 17.4350 | 87.2663 | 0 | 3.4578 | 3.9435 | 5.3861 | 86 feedback, 20 trajectory |
| 3 | observers | 18 | 30.7050 | 84.9594 | 0 | 2.3828 | 2.4985 | 5.0402 | 18 feedback |
| 3 | clocks | 20 | 4.4263 | 17.1469 | 0 | 0.1845 | 0.1192 | 0.1183 | 20 trajectory |
| 3 | long | 8 | 19.7368 | 56.6732 | 0 | 11.5425 | 15.3151 | 23.9778 | 8 feedback |
| 3 | signal | 36 | 20.6656 | 87.2663 | 0 | 5.1478 | 6.8136 | 7.8497 | 36 feedback |
| 3 | grid | 24 | 11.4785 | 41.2633 | 0 | 3.0241 | 3.7139 | 4.3809 | 24 feedback |

## Slowest paid requests

| Run | Family | Index | Paid ms |
| --- | --- | --- | --- |
| 1 | signal | 17 | 100.7362 |
| 2 | signal | 19 | 98.6547 |
| 3 | signal | 17 | 87.2663 |

## Bounded diagnostic at 200003 ticks

The retained automatic call precedes the first explicit direct worker call on each plan. That call can include lazy parent setup. Sparse clocks can produce zero arrivals at this deadline. Both times are medians in milliseconds. Ratios are geometric means of paired native time divided by automatic time. Win, tie and loss counts refer to the automatic session.

| Run | Family | Automatic | Native | Ratio | Wins | Ties | Losses |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | all | 2.9205 | 10.6889 | 3.3635 | 64 | 0 | 42 |
| 1 | observers | 33.9915 | 15.6915 | 0.4307 | 0 | 0 | 18 |
| 1 | clocks | 3.1680 | 21.4087 | 6.0115 | 20 | 0 | 0 |
| 1 | long | 0.1110 | 1.8592 | 14.1359 | 8 | 0 | 0 |
| 1 | signal | 25.0042 | 9.0024 | 1.1822 | 12 | 0 | 24 |
| 1 | grid | 0.0317 | 0.8196 | 28.7982 | 24 | 0 | 0 |
| 2 | all | 3.2727 | 10.7251 | 3.5731 | 65 | 0 | 41 |
| 2 | observers | 30.1875 | 13.2420 | 0.4316 | 0 | 0 | 18 |
| 2 | clocks | 3.5779 | 22.1693 | 6.0235 | 20 | 0 | 0 |
| 2 | long | 0.2302 | 2.0825 | 10.6997 | 8 | 0 | 0 |
| 2 | signal | 24.9829 | 10.2413 | 1.3807 | 13 | 0 | 23 |
| 2 | grid | 0.0288 | 0.7981 | 32.5958 | 24 | 0 | 0 |
| 3 | all | 3.1452 | 10.8720 | 3.3819 | 64 | 0 | 42 |
| 3 | observers | 33.1434 | 13.1840 | 0.4440 | 0 | 0 | 18 |
| 3 | clocks | 3.4503 | 20.8780 | 5.6396 | 20 | 0 | 0 |
| 3 | long | 0.1504 | 1.8077 | 12.5146 | 8 | 0 | 0 |
| 3 | signal | 24.9333 | 11.2785 | 1.3126 | 13 | 0 | 23 |
| 3 | grid | 0.0316 | 0.8550 | 27.0712 | 23 | 0 | 1 |
