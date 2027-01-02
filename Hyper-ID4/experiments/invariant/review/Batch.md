# Batch first queries

The fresh [transfer](../transfer/Protocol.md) draw uses `1b3695ed1695eb818953fac841de3075`. Three processes ran on INTEL(R) XEON(R) PLATINUM 8573C, logical CPU 3, Node v24.24.0, OMP_NUM_THREADS=1. Process one is primary.

Each time starts before compilation and ends after the automatic complete state at one quintillion ticks. Every measured input digest must match the corresponding untimed record. The same generator supplies fresh parameters. This [separate study](../batch/README.md) has no timed comparison to Phase or native.

| Process | Panel | Graphs | Median ms | Maximum ms | At least 1 s |
| --- | --- | --- | --- | --- | --- |
| 1 | oddXor | 8 | 105.4377 | 236.7899 | 0 |
| 1 | evenXor | 8 | 39.4011 | 73.5004 | 0 |
| 1 | pairedXor | 8 | 46.4219 | 90.4065 | 0 |
| 1 | all | 24 | 61.4224 | 236.7899 | 0 |
| 2 | oddXor | 8 | 85.8262 | 206.7171 | 0 |
| 2 | evenXor | 8 | 51.3846 | 115.3726 | 0 |
| 2 | pairedXor | 8 | 46.0735 | 114.9999 | 0 |
| 2 | all | 24 | 63.6534 | 206.7171 | 0 |
| 3 | oddXor | 8 | 97.2527 | 135.8324 | 0 |
| 3 | evenXor | 8 | 46.7320 | 145.5682 | 0 |
| 3 | pairedXor | 8 | 67.4092 | 94.5031 | 0 |
| 3 | all | 24 | 71.7164 | 145.5682 | 0 |
