# Independent period check

This post-trial audit compares the binary proof against the literal interpreter’s first recurrence at regular samples. Exclude the increasing totals from the recurrence key and retain all clock, digit and selector state. Each local clock has a proven lead h and period L. Finite guarantees eventual repetition by h + 4aL, with return interval 16rL. An empty schedule with identity derivative can use L. Take the maximum lead and least common multiple of the intervals across nodes. Starting with the first tie, round the lead up to the next sample. Align the common return interval to the sampling clock by least common multiple. The literal lead must lie within the resulting bound and the first literal period must divide the return interval in samples. Both checks cover each start and its single-bit edit. The table shows a and r for the receiver. The other columns count samples.

| ID | a | r | Lead bound | Period multiple | Lead | Period | Edited lead | Edited period |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 3 | 3 | 13 | 48 | 8 | 6 | 8 | 6 |
| 1 | 5 | 7 | 21 | 112 | 16 | 56 | 16 | 56 |
| 2 | 10 | 15 | 40 | 240 | 37 | 30 | 36 | 60 |
| 3 | 10 | 31 | 41 | 496 | 32 | 248 | 34 | 248 |
| 4 | 7 | 63 | 28 | 1008 | 28 | 504 | 28 | 504 |
| 5 | 12 | 3 | 49 | 48 | 44 | 24 | 44 | 24 |
| 6 | 2 | 7 | 16 | 224 | 4 | 56 | 4 | 56 |
| 7 | 2 | 15 | 16 | 480 | 16 | 120 | 16 | 120 |
| 8 | 4 | 31 | 33 | 992 | 28 | 248 | 27 | 248 |
| 9 | 1 | 63 | 9 | 2016 | 3 | 504 | 3 | 504 |
| 10 | 4 | 3 | 33 | 96 | 28 | 24 | 28 | 24 |
| 11 | 6 | 7 | 48 | 224 | 44 | 56 | 44 | 56 |
| 12 | 3 | 15 | 49 | 960 | 36 | 120 | 36 | 120 |
| 13 | 2 | 31 | 33 | 1984 | 22 | 248 | 22 | 248 |
| 14 | 2 | 63 | 32 | 4032 | 27 | 252 | 27 | 252 |
| 15 | 2 | 3 | 33 | 192 | 17 | 12 | 15 | 12 |
| 16 | 2 | 7 | 33 | 448 | 12 | 56 | 12 | 56 |
| 17 | 3 | 15 | 49 | 960 | 37 | 120 | 38 | 120 |
| 18 | 2 | 31 | 40 | 2480 | 25 | 1240 | 25 | 1240 |
| 19 | 2 | 63 | 40 | 5040 | 36 | 1260 | 36 | 1260 |
| 20 | 2 | 3 | 41 | 240 | 36 | 30 | 36 | 30 |
| 21 | 2 | 7 | 41 | 560 | 29 | 280 | 29 | 280 |
| 22 | 2 | 3 | 41 | 240 | 14 | 120 | 14 | 120 |
| 23 | 1 | 31 | 20 | 2480 | 13 | 1240 | 13 | 1240 |
