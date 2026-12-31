# Context selection and exact query timing

[Protocol](Protocol.md) · [Seed](SEED) · [Complete ledger](ledger.json) · [Distributions](summary.json) · [Semantic replay](replay.json)

We verified the compiler freeze `e1df8ad` and parent Feedback evidence before drawing a seed. The study includes 24 fresh ROMs and two known control ROMs. The held-out images come from six declared families. All 5,264 responses across 1,190 plan runs, including warmups, matched the references. The scorer rejected all 91 injected ledger changes. An untimed run reproduced the architectural answers and checked work records for all 608 requests across 138 distinct plans.

Measurements used AMD EPYC 9V74 80-Core Processor, Linux 6.18.64, Node v24.24.0 on logical CPU 3 and `OMP_NUM_THREADS=1`. All tables report wall time for exact evaluations in a running Node process. The measurements include plan construction, compiler expense, fallbacks and residual execution. The [protocol](Protocol.md) details the reference arithmetic, shared scalar dependencies and timing boundaries. These timings measure query latency. Native instruction throughput requires a separate experiment.

## Short traces

The primary comparison consists of 24 held-out traces. A plan receives one tiny request, three medium requests, eight reuse requests or six mixed requests. Automatic selection matched the faster fixed policy on 17 traces, chose the slower one on 3 and used both paths on 4. There were 5 switches between dense and attempted compilation within these traces. The median automatic time relative to the faster fixed policy was 1.28×. The largest factor was 3.44× on triple 6 reuse.

The sums of per-trace medians were 53.12 ms for automatic, 47.66 ms for dense, 214.00 ms for forced compilation, and 217.17 ms for frozen Feedback. A hindsight choice between dense and forced compile once per plan gives 37.50 ms. Automatic selection took 11.5% longer than dense and 41.7% longer than the hindsight choice. Feedback's sum was 4.09× the automatic sum. Trials ran in rotated and shuffled blocks. Each total is a median of eight measured runs per policy. Relative median absolute deviation of automatic totals appears in parentheses.

Each row identifies the family, digit count and schedule. Hint gives the declared reuse count with zero for unknown. The route shows every automatic decision in order. D means dense, C means compiled, F means a compile attempt delegated to an earlier engine. Compiled totals also include any such fallbacks. A/H divides automatic by the faster forced median. Prior/A is the median of the Feedback-to-automatic ratios formed within paired blocks. Ratios above one in Prior/A favor the new automatic selector.

| Trace | Hint | Route | Auto µs | Dense µs | Compiled µs | Feedback µs | H | A/H | Prior/A |
| --- | ---: | --- | ---: | ---: | ---: | ---: | --- | ---: | ---: |
| chain 6 mixed | 0 | `DDDDDD` | 1,976.23 (19.5%) | 2,336.53 | 4,835.88 | 16,353.63 | dense | 0.85× | 8.66× |
| chain 8 tiny | 1 | `D` | 130.61 (18.1%) | 94.59 | 1,113.01 | 763.77 | dense | 1.38× | 5.73× |
| chain 12 reuse | 0 | `DDDDCCCC` | 5,929.85 (37.3%) | 4,340.36 | 2,251.51 | 6,845.69 | compiled | 2.63× | 1.04× |
| chain 16 medium | 3 | `DDD` | 3,943.02 (15.5%) | 4,461.70 | 13,821.76 | 9,263.81 | dense | 0.88× | 2.13× |
| rank 6 mixed | 6 | `DCCCCC` | 449.34 (16.9%) | 1,737.53 | 480.47 | 2,684.57 | compiled | 0.94× | 5.64× |
| rank 8 reuse | 0 | `DDDCCCCC` | 1,125.16 (7.7%) | 3,926.27 | 807.72 | 1,436.35 | compiled | 1.39× | 1.38× |
| rank 12 medium | 3 | `CCC` | 609.89 (2.0%) | 1,733.13 | 677.63 | 2,508.79 | compiled | 0.90× | 3.48× |
| rank 16 tiny | 0 | `D` | 182.93 (26.2%) | 119.21 | 942.69 | 3,343.22 | dense | 1.53× | 18.60× |
| pairs 6 medium | 0 | `DDD` | 1,962.20 (7.4%) | 1,938.90 | 1,560.85 | 1,349.32 | compiled | 1.26× | 0.63× |
| pairs 8 reuse | 8 | `FFFFFFFF` | 1,989.10 (10.9%) | 3,679.88 | 1,949.53 | 1,899.33 | compiled | 1.02× | 0.79× |
| pairs 12 tiny | 0 | `D` | 246.91 (55.9%) | 122.16 | 2,386.89 | 3,051.07 | dense | 2.02× | 14.45× |
| pairs 16 mixed | 6 | `DDDFDD` | 4,461.82 (19.1%) | 2,282.97 | 6,919.06 | 9,708.72 | dense | 1.95× | 2.38× |
| triple 6 reuse | 8 | `FFFFFFFF` | 12,033.75 (18.7%) | 3,496.01 | 14,393.78 | 13,319.55 | dense | 3.44× | 0.88× |
| triple 9 mixed | 0 | `DDDDDD` | 2,093.65 (11.6%) | 1,848.40 | 44,375.38 | 48,752.22 | dense | 1.13× | 22.16× |
| triple 12 tiny | 1 | `D` | 172.70 (18.1%) | 140.92 | 33,833.45 | 36,761.01 | dense | 1.23× | 172.78× |
| triple 15 medium | 0 | `DDD` | 3,943.85 (17.1%) | 3,964.93 | 44,156.72 | 37,268.70 | dense | 0.99× | 9.91× |
| visible 6 tiny | 0 | `D` | 131.89 (13.5%) | 76.56 | 1,449.87 | 548.85 | dense | 1.72× | 4.74× |
| visible 8 medium | 3 | `DDD` | 137.01 (18.0%) | 98.71 | 1,134.33 | 775.61 | dense | 1.39× | 4.32× |
| visible 12 reuse | 0 | `DDDDDDDD` | 255.58 (40.7%) | 146.44 | 2,942.40 | 976.40 | dense | 1.75× | 3.84× |
| visible 16 mixed | 6 | `DDDDDD` | 228.82 (12.5%) | 176.45 | 16,340.06 | 1,578.17 | dense | 1.30× | 7.19× |
| refusal 6 medium | 3 | `DDD` | 3,620.61 (20.6%) | 2,900.90 | 3,408.53 | 4,413.14 | dense | 1.25× | 1.30× |
| refusal 8 tiny | 0 | `D` | 127.26 (19.6%) | 80.39 | 514.82 | 719.91 | dense | 1.58× | 4.82× |
| refusal 12 reuse | 8 | `DDDDDDDD` | 4,777.00 (6.5%) | 4,854.68 | 4,318.02 | 3,793.67 | compiled | 1.11× | 0.76× |
| refusal 16 mixed | 0 | `DDDDDD` | 2,594.67 (11.0%) | 3,103.78 | 9,382.71 | 9,059.24 | dense | 0.84× | 3.58× |
| fixed rank 8 tiny | 0 | `D` | 125.20 (17.0%) | 85.88 | 335.82 | 1,455.94 | dense | 1.46× | 10.05× |
| fixed rank 8 reuse | 0 | `DCCCCCCC` | 1,042.53 (14.6%) | 4,256.24 | 415.05 | 1,716.47 | compiled | 2.51× | 1.64× |
| fixed rank 16 tiny | 0 | `D` | 197.85 (18.0%) | 138.97 | 2,879.83 | 3,737.32 | dense | 1.42× | 19.09× |
| fixed rank 16 reuse | 0 | `DDCCCCCC` | 3,654.09 (39.4%) | 4,873.06 | 1,648.73 | 3,617.71 | compiled | 2.22× | 1.10× |

### Route diagnostics

The final four rows are known controls. The following breakdown uses the held-out short traces. Per-family ratios use sums of medians, so an expensive trace can dominate a family. Comparing individual medians gives automatic a lower time than Feedback on 21 of 24 traces. Comparing paired ratios gives it a lower time on 20. Triple 6 reuse is the discrepancy. Its paired Feedback/automatic ratio was 0.88×.

| Family | Dense calls | Compiled calls | Delegated calls | ΣA / ΣH | Auto median below Feedback |
| --- | ---: | ---: | ---: | ---: | ---: |
| chain | 14 | 4 | 0 | 1.31× | 4 / 4 |
| rank | 5 | 13 | 0 | 1.14× | 4 / 4 |
| pairs | 9 | 0 | 9 | 1.46× | 2 / 4 |
| triple | 10 | 0 | 8 | 1.93× | 4 / 4 |
| visible | 18 | 0 | 0 | 1.51× | 4 / 4 |
| refusal | 18 | 0 | 0 | 1.07× | 3 / 4 |

Public stops occurred on 18 of 18 visible requests and consumed 1,302 of their 230,485 requested clocks. Hinted traces had median A/H 1.24× and 8 of 12 aligned. Traces with unknown reuse had median A/H 1.46× and 9 of 12 aligned. The two sets contain different workloads. Estimating the effect of a hint would require paired versions of each workload.

### What drove the misses

These diagnostics use the archived observations and untimed replay after collection. The three pure-policy misses were pairs 6 medium, triple 6 reuse and refusal 12 reuse. On the first and last, the selector stayed dense and spent 1.26× and 1.11× the faster forced time. The mixed chain 12 reuse trace paid for four dense requests and then built on request five, reaching 2.63× the forced-compile time.

Triple 6 reuse cost 8.54 ms extra relative to dense. That one difference exceeds the aggregate 5.46 ms excess. The first automatic request took a median 9.95 ms, including the delegated groups build, and the second took 102.50 µs. The dense median total was 3.50 ms for all eight requests.

The [price model](../web/policy.js) explains the initial decision. Recompute its five features using the ROM, mask 255, wires and first state of `draw.triple.0.reuse`. Sort the [training vectors](../web/prices.js) by squared Euclidean distance. Their nearest zero-based row indices are 32, 26 and 27. The [training grid](../train/fit.js) identifies these as a six-digit triple and two pair programs. Row 32 has an identical feature vector and estimated startup cost of 883,469 dense clocks. The pair estimates are 86,750 and 50,219. The selector takes the median, 86,750, with a per-call cost estimate of 1,281. The first deadline is 15,060, so the eight-use estimate is 8 × (15,060 − 1,281) = 110,232. This clears the startup estimate, triggers construction, hits the handoff limit and delegates to Feedback groups. A future evaluation could test a cost model that keeps different dependency group sizes separate. This campaign used the frozen model throughout.

## Long traces

Each row starts with a fresh plan and includes four calls. They request 2⁴⁸ clocks, 2⁴⁰ returns, 2⁴⁸ clocks with the top digit edited and 2⁴⁰ returns. The last chain query changes the increment. All four calls use the new methods in automatic and forced-compiled policies. Feedback uses its renewal method for the rank cases. It declined the chain certificate during reference construction. The long schedule omits Feedback on those cases. We report six measured blocks with each policy order balanced. Final stores count actual top-digit visits on the first request.

| Program | Auto µs | Forced µs | Feedback µs | Paired Feedback / auto | Final stores |
| --- | ---: | ---: | ---: | ---: | ---: |
| chain 6 | 6,744.69 (50.6%) | 9,356.16 (59.7%) | n/a | n/a | 236,855,439 |
| chain 8 | 6,168.85 (37.1%) | 3,904.60 (58.2%) | n/a | n/a | 425,099 |
| chain 12 | 4,603.01 (15.2%) | 11,002.70 (51.9%) | n/a | n/a | 10 |
| chain 16 | 47,637.14 (39.3%) | 34,297.65 (50.9%) | n/a | n/a | 1 |
| fixed rank 8 | 580.58 (20.9%) | 461.49 (16.2%) | 2,263.62 (25.3%) | 4.30× | 162,151 |
| fixed rank 16 | 1,235.82 (10.6%) | 2,029.27 (41.6%) | 3,658.34 (29.4%) | 3.09× | 1 |
| rank 6 | 824.54 (56.0%) | 552.15 (50.5%) | 1,538.89 (17.3%) | 1.98× | 41,510,916 |
| rank 8 | 426.48 (9.3%) | 452.36 (11.2%) | 1,762.33 (30.4%) | 3.28× | 162,151 |
| rank 12 | 844.33 (11.4%) | 762.74 (14.2%) | 3,095.92 (35.5%) | 3.41× | 3 |
| rank 16 | 1,595.13 (30.8%) | 1,864.47 (22.9%) | 6,352.01 (44.6%) | 2.81× | 1 |

### Clock and return costs

Fresh includes plan construction and the first clock request. The second query asks for returns with the initial state. The third query asks for clocks using the resident plan after a high-digit edit. Each column reports its own median. Ratios here are supplementary within-block comparisons of Feedback and automatic for calls one and three.

| Program | Auto fresh µs | Auto second µs | Auto third µs | Feedback fresh µs | Feedback third µs | Fresh ratio | Third ratio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| chain 6 | 5,069.59 (54.2%) | 25.81 (26.3%) | 72.37 | n/a | n/a | n/a | n/a |
| chain 8 | 4,720.01 (50.8%) | 34.30 (50.5%) | 64.24 | n/a | n/a | n/a | n/a |
| chain 12 | 2,093.49 (14.8%) | 24.18 (9.3%) | 142.16 | n/a | n/a | n/a | n/a |
| chain 16 | 10,939.05 (34.1%) | 32.68 (15.0%) | 181.55 | n/a | n/a | n/a | n/a |
| fixed rank 8 | 525.51 (19.6%) | 20.34 (16.4%) | 25.29 | 2,129.08 (32.1%) | 122.43 | 4.46× | 5.07× |
| fixed rank 16 | 1,167.85 (6.8%) | 16.94 (7.8%) | 44.17 | 2,946.36 (23.1%) | 321.75 | 2.76× | 4.35× |
| rank 6 | 783.77 (58.2%) | 15.17 (24.3%) | 17.10 | 1,083.73 (38.0%) | 45.73 | 0.99× | 2.48× |
| rank 8 | 376.31 (10.7%) | 15.13 (4.5%) | 24.83 | 1,525.05 (31.9%) | 94.01 | 3.43× | 3.78× |
| rank 12 | 786.66 (11.6%) | 14.53 (2.2%) | 34.34 | 2,372.51 (27.6%) | 83.91 | 2.67× | 2.29× |
| rank 16 | 1,445.49 (28.2%) | 20.30 (29.0%) | 59.74 | 6,138.53 (34.6%) | 142.22 | 2.59× | 2.14× |

The four newly drawn rank programs had median paired total ratios from 1.98× to 3.41×. The first rank 6 request had a paired ratio of 0.99× with a 58.2% relative median absolute deviation for automatic latency. Its third request had a paired ratio of 2.48×. The 16-digit unsynchronized chain took 47.64 ms per complete trace. Its fourth request changed R1, triggering a different specialization, and cost a median 37.69 ms. The 16-digit initial clock request visited the final stage once. The six-digit chain exercised its final stage 236,855,439 times.

## Reproduction

Run `make check` here to verify the freeze, regenerate expected stimuli, audit every timestamp sequence, inject faults and replay semantic cases. Run `make race CPU=3` with an available logical CPU to collect a separate sample under the build directory. The protocol retains every observation. The raw timestamp series includes runtime compilation, scheduling and garbage collection noise. Small differences between medians have limited evidential strength in a single host session.
