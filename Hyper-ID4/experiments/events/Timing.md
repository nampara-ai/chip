# First-event latency on one host

The time to construct a fresh plan plus the first call exceeded the warm scalar median on all sixteen catalog cases. With reusable plans, the event engine won eight of sixteen median wall-time comparisons against the register-level monitor and eight of sixteen by thread CPU time. The additional long store and quiet-deadline trials stay outside that denominator. Results depend on the query, plan reuse, compiler and host scheduling.

## How to read the measurements

All tests ran on an AMD EPYC 9V74 virtual host with GCC 14.2, one OpenMP thread and affinity to logical CPU three. Scheduling noise was large. Elapsed host time includes preemption. Per-thread CPU time in the two supplemental trials helps separate scheduling effects. All ratios compare the medians of batch averages. Batches repeat the same query, so a warm cache, branch prediction and plan reuse all matter. Short first calls can be noisy. No pass threshold depends on speed.

The [primary run](results/timing.json) follows the [predeclared design](Protocol.md). The sixteen catalog cases watch the opcode and all 92 bits of the post-state sampled at clock 1,000,003. The query starts at reset and asks for the earliest occurrence. Five programs reach that state earlier. Each workload has its own first-stop budget, so summing their times would favor particular guest trajectories. The two store trials watch writes to digit six starting at zero and at all ones respectively. The borrow trial reaches the deadline quietly. The last case uses the [independently derived 64-way tie](Distant.md).

The scalar monitor checks one watch after every instruction. A supplemental C monitor within the primary run generates labels for the ROM and takes the watch as a runtime input. Both solve the same first-event task. The event planner builds once per case. A fresh plan's first call and five warm batches follow. The batch size is two milliseconds divided by first-call time plus one nanosecond, clamped to one through 8,192. The host alternates method order. Every measured output is checked outside its timing window. The two v3.8 endpoint controls receive the already discovered clock. The native control calls the generated function directly with no cycle skipping. The exact control can apply analytical endpoint shortcuts. These columns measure the cost of reaching a supplied time. A first-event search must additionally prove the absence of earlier hits.

Two stricter comparisons follow the primary timing run. The [first supplemental run](results/paired.json) generates the ROM and its actual watch together. It removes comparisons at unrelated opcodes and calls the scalar step with a constant instruction. The [second supplemental run](results/registers.json) uses the actual v3.8 register-level operation emitter to generate C for the same instructions. It compiles the watch into the generated program, keeps unpacked register values in local variables, and checks time after each instruction. This is an experimental event-aware baseline. The v3.8 public JIT has no event API. It can use additional region optimizations for endpoints where the intermediate watch is absent.

Each supplemental pair warms both methods, doubles the sample size until reaching two milliseconds of thread CPU time or 65,536 calls, and alternates order across seven recorded batches. The runs check every state, elapsed count and hit mask against the primary results. The generator derives the target by executing the image to the sample clock. The timed monitor receives the deadline. The expected first hit is used outside the timed loop for validation. Timing excludes the separate verification and monitor construction. Building the harnesses includes the benchmark driver and multiple programs together. The raw JSON records each total build time. No per-image cold time was inferred for these AOT monitors. All three runs used the same frozen events.c. The primary run records event plan preparation and first invocation separately.

The two large store cases measure two selected long horizons. For a fixed maximum power the method may still repeatedly apply its largest summary. Costs can grow linearly with the requested horizon. A high certified fraction can coincide with a loss on host time. The arithmetic oracle checks first arrival on the last legal clock. Timing this witness excludes native and scalar execution, which would require an impractical replay. Converting its elapsed guest clocks to a processor frequency would be misleading.

## Register-level control

All times are warm microseconds per query, rounded. The ratio divides the register monitor median by the event median in wall time. A value above one favors the event engine. A row with a small number of accepted blocks can cover a large guest interval. The blocks and clock columns come from the primary ledger.

| Program | Clocks | Blocks | Ordinary clocks | Monitor wall | Event wall | Ratio | Monitor CPU | Event CPU |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| lfsr32 | 1,000,003 | 1,061 | 12 | 3,153.863 | 1,170.991 | 2.693 | 1,271.214 | 963.845 |
| ram64 | 1,000,003 | 12 | 3 | 1,921.569 | 8.413 | 228.397 | 918.691 | 8.205 |
| ripple32 | 1,000,003 | 3,271 | 69 | 1,964.303 | 8,836.235 | 0.222 | 863.912 | 4,839.218 |
| scan32 | 1,000,003 | 1,505 | 52 | 1,936.456 | 3,194.930 | 0.606 | 935.921 | 1,172.456 |
| shift8 | 1,156 | 4 | 18 | 1.022 | 8.028 | 0.127 | 0.821 | 3.748 |
| timer | 1,000,003 | 12 | 8 | 556.366 | 16.247 | 34.244 | 555.815 | 16.235 |
| classify32 | 1,000,003 | 937 | 72 | 880.812 | 3,184.474 | 0.277 | 880.386 | 3,182.420 |
| hist32 | 1,000,003 | 7,165 | 74 | 612.314 | 29,383.396 | 0.021 | 611.979 | 29,380.384 |
| slew | 130 | 5 | 8 | 0.096 | 3.341 | 0.029 | 0.096 | 3.339 |
| counter12 | 355 | 3 | 5 | 0.327 | 3.779 | 0.086 | 0.327 | 3.778 |
| fork16 | 1,426 | 158 | 7 | 1.491 | 179.250 | 0.008 | 1.490 | 179.191 |
| c12_down | 4,099 | 10 | 5 | 4.333 | 4.224 | 1.026 | 4.331 | 4.223 |
| counter32 | 1,000,003 | 12 | 3 | 747.642 | 5.632 | 132.756 | 747.053 | 5.630 |
| mix32 | 1,000,003 | 8 | 13 | 668.324 | 5.334 | 125.303 | 668.090 | 5.333 |
| borrow64 | 1,000,003 | 8 | 8 | 679.544 | 10.592 | 64.156 | 678.916 | 10.588 |
| borrow44 | 1,000,003 | 7 | 8 | 701.377 | 6.795 | 103.225 | 700.924 | 6.793 |
| ram64 store | 89,478,479 | 24 | 29 | 59,339.073 | 15.537 | 3,819.328 | 59,324.388 | 15.532 |
| borrow64 quiet | 100,000,000 | 15 | 4 | 73,800.630 | 8.705 | 8,478.229 | 73,796.800 | 8.701 |

## Primary timing and endpoint controls

Plan construction is in milliseconds. All other timing columns are in microseconds. Event first is a single invocation after construction. The remaining times are warm medians. Native and exact controls both receive the stopping clock. The final column reports retained plan size in binary kibibytes. See the raw records for endpoint compilation costs, dynamic-watch monitoring, individual batches and outliers.

| Program | Plan ms | Event first | Event warm | Scalar monitor | Native endpoint | Exact endpoint | Plan KiB |
|---|---:|---:|---:|---:|---:|---:|---:|
| lfsr32 | 242.260 | 4,782.444 | 668.600 | 8,000.665 | 16.501 | 0.078 | 50.1 |
| ram64 | 240.282 | 13.610 | 6.713 | 7,803.248 | 110.852 | 0.025 | 276.1 |
| ripple32 | 142.679 | 3,668.426 | 8,828.328 | 8,491.378 | 126.102 | 2.307 | 95.3 |
| scan32 | 232.133 | 910.337 | 955.750 | 8,285.823 | 61.432 | 2.772 | 74.6 |
| shift8 | 44.303 | 16.054 | 2.524 | 4.152 | 0.137 | 0.034 | 63.4 |
| timer | 3,427.221 | 73.571 | 17.715 | 8,360.799 | 313.274 | 1.296 | 1870.2 |
| classify32 | 501.811 | 7,207.625 | 7,513.748 | 8,239.266 | 205.083 | 1.978 | 551.2 |
| hist32 | 123.814 | 81,296.726 | 58,409.964 | 7,572.215 | 72.086 | 291.255 | 140.6 |
| slew | 542.265 | 37.627 | 3.093 | 0.811 | 0.052 | 0.052 | 116.2 |
| counter12 | 8.583 | 5.318 | 3.667 | 2.028 | 0.169 | 0.132 | 57.9 |
| fork16 | 985.444 | 392.224 | 287.701 | 17.347 | 0.387 | 0.928 | 354.1 |
| c12_down | 42.830 | 13.801 | 4.221 | 23.703 | 7.207 | 0.209 | 59.1 |
| counter32 | 93.786 | 19.450 | 3.932 | 7,245.723 | 110.307 | 0.025 | 103.7 |
| mix32 | 17.640 | 7.231 | 13.987 | 8,995.331 | 94.579 | 0.538 | 116.2 |
| borrow64 | 131.044 | 46.120 | 11.712 | 13,217.337 | 398.210 | 0.047 | 276.3 |
| borrow44 | 46.201 | 14.151 | 7.590 | 9,063.963 | 537.407 | 0.046 | 165.5 |
| ram64 store | 93.374 | 24.897 | 15.163 | 859,900.968 | 38,171.931 | 0.079 | 118.0 |
| borrow64 quiet | 84.112 | 22.995 | 6.009 | 1,028,030.072 | 22,810.063 | 0.033 | 119.2 |
| ram64 final | 111.957 | 68.994 | 67.518 | omitted | omitted | 0.115 | 232.9 |

## Implications for the next compiler

With the scalar-step specialization the event engine won twelve warm wall comparisons out of sixteen. With the register-level monitor it won eight. The latter result is the more demanding baseline. The countdown comparison was close, about 2.6 percent, so the recorded count should travel with the raw samples. The warm winner can depend on the host and the observation condition. Fork16 returned early and the event engine still used 158 summarized blocks. Its median was about 120 times the register-level monitor's. Hist32 needed 7,165 blocks and paid about 48 times the monitor latency. An adaptive implementation should account for work per guest clock and anticipated plan reuse before it pays the full construction cost.

On the RAM64 digit-six trial, the plan certified 89,478,450 clocks in 24 blocks and checked 29 instructions individually. Its 15.5 microsecond warm median compares with 59.3 milliseconds in the register-level monitor. The primary run measured 93.4 milliseconds to construct the event plan. On the Borrow64 quiet trial, the corresponding warm medians were 8.7 microseconds and 73.8 milliseconds, with a separate primary preparation cost of 84.1 milliseconds. Mixing preparation and warmed measurements from different passes offers a rough planning estimate. A service with infrequent new watches needs direct cold-start measurements on its own host.

The maximum-clock RAM64 tie used 61 blocks and 82 ordinary steps. The primary study measured 112 milliseconds to prepare that plan, about 67.5 microseconds for a warm first-event query, and 0.115 microseconds for a warm v3.8 exact endpoint given the answer clock. These are three different jobs. The known-clock control can use the existing specialized modular arithmetic. The new query engine proves which clock to supply, and its overhead depends on how the monitor and state transition compose.
