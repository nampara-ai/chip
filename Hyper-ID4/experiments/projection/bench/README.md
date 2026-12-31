# Projection cost and reuse

[Protocol](Protocol.md) · [Driver](race.js) · [Seed](SEED) · [Main ledger](main.json) · [Short ledger](short.json) · [Long ledger](long.json) · [Replay](replay.jsonl)

**At 100,000 quiet beats per request, the new automatic compiler beat the prior Dispatch compiler on 7 of 64 first requests, 64 of 64 warm batches and 46 of 64 complete six-request trajectories.** The median paired advantage over prior Dispatch was 16.12× for warm calls and 1.42× for the complete trajectory. Specialized railway solvers retained a large advantage when construction was included.

We froze the compiler, protocol and timing driver at c715b93, then drew 64 fresh configurations of the Cedar Basin application. Every method also processed the unchanged default layout as a separate control. Each configuration used six different starting queue vectors. The first request paid for a new plan and any lazy compilation. Five further requests changed queues and cooldowns while keeping the firmware, routing, dwell and open settings fixed. Every call returned all device states, every wire count, elapsed time and public masks. An independent reference used absolute departure times and advanced every beat.

Node.js 24.24.0 ran on logical CPU 3 of a shared AMD EPYC 9V74 Linux x64 host. Each study used a separate process, one warmup and six measured, order-balanced rounds. The measurements cover simulation calls with prepared inputs. Rendering, file access and oracle checks fall outside the timer. Wall times include runtime pauses and collection during each timed span. A fresh plan in an existing process can benefit from runtime compilation caches. Fresh-process controls appear separately below.

## Primary results

The [main summary](main-summary.json) reports wall times in nanoseconds. Each table entry below is the median of 64 per-layout medians. For each measured trajectory, cold includes setup plus first execution, warm is the mean over the next five calls, and the last column charges all six calls and construction. Medians from separate columns need not add up. Paired ratios use the 64 individual time ratios calculated before aggregation.

| Method | Build, µs | First execution, µs | Cold, ms | Warm per call, µs | Six calls, ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Direct station arithmetic | 0.6 | 16,292.5 | 16.293 | 15,940.8 | 96.813 |
| Hand-derived whole-layout repetition | 2.5 | 30.1 | 0.033 | 23.9 | 0.167 |
| Hand-derived component repetition | 21.3 | 26.7 | 0.048 | 22.1 | 0.173 |
| Prior Dispatch automatic | 236.2 | 680.7 | 0.952 | 730.3 | 4.505 |
| Projection automatic | 333.5 | 2,232.0 | 2.603 | 55.4 | 3.024 |
| Forced projection | 344.8 | 2,297.0 | 2.620 | 48.2 | 3.093 |

The new automatic method's warm layout medians spanned 19.6 through 439.3 microseconds. Prior Dispatch spanned 211.8 through 8,572.9 microseconds. The whole-layout hand control spanned 9.3 through 342.3 microseconds. Automatic projection won 12 warm comparisons against that control and 10 against the hand component control. Both hand methods won all 64 complete trajectory comparisons against automatic projection.

At this horizon automatic and forced projection used the same variants, including all 2,340 measured requests per policy across the default and fresh layouts. Each used component kernels 1,224 times and whole-network kernels 1,116 times. Their time differences illustrate runtime variation. Across fresh layout trials, the median first query represented 14,040 device-instructions in generated blocks and 21,585,960 via repeated intervals. Those work measures describe coverage of virtual instructions. They are distinct from counts of operations on the host.

## Short requests and the cost of promotion

The [short study](short-summary.json) repeats the same six inputs per configuration at 10,000 beats each. Automatic mode starts with the previous scheduler. Explicit reuse supplies the expected number of calls to the automatic policy. The warm metric includes any compiler effort that the policy delays until the second or a later call. Merged forces a single generated whole-network kernel.

| Method | Cold, ms | Warm per call, µs | Six calls, ms |
| --- | ---: | ---: | ---: |
| Hand-derived whole-layout repetition | 0.023 | 16.2 | 0.110 |
| Prior Dispatch automatic | 0.639 | 547.9 | 3.669 |
| Projection automatic | 0.716 | 511.3 | 3.678 |
| Projection automatic, six uses declared | 0.772 | 440.6 | 3.357 |
| Forced projection | 1.980 | 19.7 | 2.144 |
| Merged projection | 1.992 | 25.2 | 2.284 |

The reuse hint increased generated calls from 1,289 to 1,725 of 2,340 across the 65 configurations and six measured rounds. It won 36 of the 64 fresh complete trajectories against automatic selection without a hint. The default trajectory took 4.525 ms with the hint and 1.587 ms without it. Forced projection beat automatic selection in 52 of the 64 complete trajectories, with a median paired advantage of 1.67×. Forced projection also won 50 complete comparisons against prior Dispatch and 29 warm comparisons against the whole-layout hand solver. The timing record supports further work on estimating the payoff of delaying promotion.

## How quickly did the initial cost pay back?

![Exploratory plot of the time ratio as requests accumulate](prefix.svg)

This chart is an exploratory calculation made after the measurements. For every layout, sum setup and the first k execution times in each trial, then take the trial median for each method. Divide the prior Dispatch median by the candidate median. Finally take the median ratio across the 64 fresh layouts. At 100,000 beats automatic projection won 7, 19, 24, 33, 39 and 46 paired comparisons as k rose from one to six. At four calls the median ratio was 1.008. The change of winner is workload-dependent, and the margin around four calls is small. Each point uses a prefix of the same six-call trajectories. Regenerate the chart with `python3 -B prefix.py > chart.svg` using the [analysis script](prefix.py).

## Sixty-four requests on the default layout

The [long study](long-summary.json) ran sixty-four distinct queue vectors through each new plan. Every request covered 100,000 beats. All rows include the same six measured rounds in a separate process. The final column gives the observed range of total times for those rounds, including outliers.

| Method | Final 32 mean per call, µs, median across rounds | All 64 including setup, ms | Range, ms |
| --- | ---: | ---: | ---: |
| Hand-derived whole-layout repetition | 65.61 | 3.808 | 0.68 to 14.34 |
| Prior Dispatch automatic | 396.01 | 25.329 | 14.27 to 70.36 |
| Projection automatic | 5.40 | 5.474 | 2.49 to 21.03 |
| Projection automatic, 64 uses declared | 76.93 | 7.659 | 2.24 to 14.58 |
| Forced projection | 6.92 | 4.395 | 2.15 to 7.69 |
| Merged projection | 47.88 | 6.595 | 3.53 to 14.07 |

The three component-based projection rows executed identical coverage on all 384 measured requests per method. Their final-32 timings differ substantially. The automatic row's final-32 means ranged from 4.86 to 10.97 microseconds per call. The hinted row ranged from 4.57 to 294.31 microseconds. This single-layout control documents large variation on this host. It offers limited evidence about a sustained latency floor or differences between policies executing the same work.

## Isolated process controls

On the default layout at 100,000 beats, each first query ran in a new Node process for six measured samples per method. Median wall time for a fresh automatic projection plan through first answer was 26.546 ms, ranging from 20.00 to 29.06 ms. Prior Dispatch took 19.355 ms and direct station arithmetic took 17.779 ms. Their corresponding complete six-call medians were 27.847, 27.105 and 75.512 ms. The first timing begins after module loading and input preparation. These measurements capture first invocation in a process and exclude process startup. Both the main and short summaries include all isolated-method medians. The raw archives retain individual samples.

## Checks

Across the three studies, all 35,880 timed answers matched the independent model, including warmups and isolated processes. The archive checker rejected 816 deliberate record mutations. A separate replay exercised 5,064 calls over every method and input. The verifier checks seed-derived answer signatures, row order, legal modes, interval sums, work totals and summary consistency. The local record provides no independent attestation of timing or randomness.

Run `make verify` to reproduce the summaries and `make test` to check live answers. Use `make race CPU=3` on a host with CPU 3 available for new measurements in the product build directory. The [protocol](Protocol.md) defines the ledger schema, method order and timing boundaries.
