# Five-run sensitivity check

[Protocol](Protocol.md) · [Recompute](report.py) · [All ratios](summary.json) · [First trial](../results.json) · [Second](run2.json) · [Third](run3.json) · [Fourth](run4.json) · [Fifth](run5.json)

The original run had substantial variation even on identical code paths. Four supplemental full runs preserved the original compiler, checks and order. The sample includes every run. All 3,083,575 timed answers in 2,700 batches passed. Every non-time column matched across processes, including work attributed to each execution path. This confirms consistent selection on these inputs.

For each workload and method take the median of the five **total** wall times including first use and every warm call. Divide the baseline median by the candidate median. Values above one favor the candidate. The geometric mean uses the sixteen fixed catalog workloads. The final column is the range obtained by computing the geometric mean separately within each of the five runs. These estimators can differ.

| Baseline | Candidate | Candidate wins | Wall geometric mean | Thread CPU geometric mean | Per-run wall range |
|---|---|---:|---:|---:|---:|
| Previous AUTO | Current general AUTO | 10 of 16 | 1.140 | 1.136 | 0.988 to 1.189 |
| Previous AUTO | AUTO with bundle | 16 of 16 | 6.150 | 6.151 | 5.311 to 6.569 |
| Direct generated routine | AUTO with bundle | 6 of 16 | 0.990 | 0.988 | 0.904 to 1.019 |
| Direct generated routine | Current general AUTO | 0 of 16 | 0.183 | 0.182 | 0.166 to 0.200 |
| Predecoded native | Current general AUTO | 10 of 16 | 1.012 | 1.004 | 0.981 to 1.031 |

Current general AUTO chose native execution on every fixed catalog query. Its near tie with the predecoded implementation is a useful noise control. The previous AUTO won ten of the sixteen comparisons of warm per-call medians against current general AUTO. It pays earlier construction costs on cases that can benefit from repeated use. The current policy can delay profitable promotion.

The bundled runtime and direct generated control invoke the same native bodies on these fixed inputs. The bundle requires exact image and watch matching. Generating those bodies and compiling the entire shared harness took 9.20 to 11.70 seconds per process, median 10.21 seconds. These costs sit outside the query brackets. The per-program production cost of deploying a bundle remains unmeasured.

## Long cases

These results use six queries per process and are separate from the sixteen-way geometric means. Times in milliseconds include dynamic planning and calls. Displayed ratios use unrounded values.

| Case | Direct median | Previous AUTO median | General AUTO median | General AUTO range | Direct / general AUTO |
|---|---:|---:|---:|---:|---:|
| RAM64 store | 360.3 | 39.4 | 45.8 | 14.8 to 179.5 | 7.875 |
| Borrow64 quiet | 402.4 | 45.2 | 109.4 | 18.9 to 737.8 | 3.676 |

All three adaptive variants used the same symbolic coverage on these two workloads. The previous AUTO had the lowest median of the three on both. The second general AUTO Borrow64 run took 737.8 milliseconds, of which 734.7 came from the first call. Its measured thread CPU time was 636.4 milliseconds. The low and high samples both remain in the archive. The measurements alone cannot identify the source of this variation. A reliable production latency estimate needs controlled hosts, separate profiling of construction and more independent samples.

Run `python3 -B report.py` in this directory to validate all five archives and emit the combined JSON. See [primary measurements](../README.md) for first-run results and the exact comparison design.
