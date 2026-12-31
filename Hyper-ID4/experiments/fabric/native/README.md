# Native event execution and symbolic promotion

[Interface](../engine.h) · [Engine](engine.c) · [Code generator](emit.py) · [Measurement protocol](Protocol.md)

## Calling the engine

Compile `engine.c` and `../../hierarchy/runtime.c` as separate C17 translation units. Initialize a ROM and use `engine_new` to create a private execution context. It copies the entire 256-byte padded ROM. `engine_query` takes the engine, ordered watches, watch count, initial state, unsigned clock deadline, positive expected uses including this call and an output pointer. The watch semantics are those of the [first-event engine](../../events/README.md). A false return indicates invalid arguments. An empty watch list requests the full deadline. Results carry the state, elapsed clocks, all simultaneous hit bits, number of ordinary instructions including native execution, certified clocks and number of blocks. Each query returns the entire prefix through the first hit or deadline. Callers control host latency by setting the deadline.

A live engine needs exclusive access. `engine_stats` distinguishes native instructions, scalar instructions and certified clocks. Cumulative work counters wrap modulo two to the sixty-fourth power. A single query contributes at most its deadline to one counter. This makes before and after unsigned differences exact even across wrap. The byte count includes the engine and retained symbolic allocations. Code, allocator overhead and compiler scratch space that has been released are excluded. The build counter tracks symbolic graph attempts. Use `engine_free` to release the engine.

## Policies

* ENGINE_SCALAR calls the scalar ISA step and checks the entire list.
* ENGINE_NATIVE uses register execution. Each decoded instruction carries its operand indices and successor addresses. Four host locals hold unpacked guest registers. One observation is checked directly. For several, a table indexed by the opcode identifies candidate hit bits. An optional generated bundle supplies native straight-line blocks and branches for matching requests.
* ENGINE_EXACT invokes the [frozen COMPOSE engine](../../hierarchy/README.md) and its scalar fallback. Initial allocation failure falls back to ordinary execution.
* ENGINE_AUTO starts on the register path. At a deadline of at least 65,536, consider promotion when recent demand reaches 16,777,216 clocks, or 67,108,864 with a matching generated routine. Demand sums previous elapsed clocks for the current ordered observation list with deadline times the positive uses forecast, saturating at the unsigned maximum. Changing a binding resets its demand. These are global heuristic thresholds. They give no guarantee of profitability.

On a cold promotion, execute a 4,096-clock native probe and return immediately at a hit. The remaining interval goes to the exact engine with an initial action allowance of 8,192. One scalar step or one certified block costs one action. If the allowance ends early with positive certified coverage, complete the tail through that engine. With zero coverage, continue natively. A failed allocation can leave the job on the native path. The action limit bounds initial evaluation work in that phase. Graph construction and later completion can take considerably longer.

## Generated code

The optional [emitter](emit.py) accepts deployment inputs in the format specified in [Protocol.md](Protocol.md). It reuses the v3.8 opcode emitter and existing event compiler to emit a header. Each generated routine expects a positive deadline and an initial program counter of zero. The engine compares all image bytes and the complete ordered observation with the generated binding. It also checks the entry PC at each invocation. A changed observation, arbitrary entry PC, unlisted program or list with multiple watches keeps the predecoded path available. Code is generated ahead of time, and runtime inputs never trigger an external compiler.

From this directory, generate a header and compile the engine object with an available include directory.

```sh
python3 -B emit.py requests.json /tmp/aot.h
gcc -std=c17 -O3 -DID4_AOT -I/tmp -c engine.c -o /tmp/id4-engine.o
```

The usual unbundled build needs neither the header nor generation. The optional generator needs GCC with OpenMP and the existing v3.8 source tree. Each routine is deployment-specific and its text footprint and build cost grow with the catalog.

## Why all paths share one boundary contract

The native transition unpacks the same four nibbles as the architectural model. Addition and complemented addition retain a fifth result bit for carry and the sign test for overflow. Bitwise operations and loads preserve the specified carry and overflow bits. Shifts replace carry with the outgoing bit. Each result affecting flags computes zero and sign from its low four bits. Relative jumps sign-extend the low nibble and truncate the destination to eight bits. The generated path substitutes fixed opcodes and known legal successor addresses into the same instruction semantics. The [one-step comparison](test_engine.c) enumerates all encodings, flag patterns and nominal pairs for the predecoded path.

For watch index i, fix the opcode bits selected by its mask. Enumerating every submask of the eight remaining positions sets candidate bit i at exactly the opcodes on which the first condition holds. Each visited bit then checks all selected state bits on the post-instruction state. Iterating all candidate bits before returning preserves ties. Rebinding compares each value and mask explicitly, preserving the caller's order. The emitted single-watch routine substitutes that predicate at every admissible instruction.

Every phase either exhausts its assigned interval or returns the earliest hit, except for a bounded symbolic prefix which may pause early on a quiet boundary. A next phase starts exactly at the state returned by the preceding phase. The [quiet-prefix proof](../../hierarchy/Proof.md) ensures all previous boundaries have been accounted for when execution resumes. Subtracting the charged clocks from the remaining deadline prevents clock overflow. Appending the results therefore preserves the first clock, all hits and every state field under any selector choice.

## Reproduction

From this directory run the following with an allowed logical CPU. Output paths may be changed as needed. Generate the timing report from a fresh invocation to measure the full compile cost.

```sh
gcc -std=c17 -O3 -Wall -Wextra -Wpedantic -Werror test_engine.c engine.c ../../hierarchy/runtime.c -o /tmp/native-check
/tmp/native-check "$(cat SEED)"
gcc -std=c17 -O1 -Wall -Wextra -Wpedantic -Werror -no-pie -fno-omit-frame-pointer -fsanitize=address,undefined -fno-sanitize-recover=all test_engine.c engine.c ../../hierarchy/runtime.c -o /tmp/native-audit
ASAN_OPTIONS=detect_leaks=0 /tmp/native-audit "$(cat SEED)"
OMP_NUM_THREADS=1 taskset -c 3 python3 -B bench.py > /tmp/native-result.json
python3 -B bench.py /tmp/native-result.json
```

## First draw and measurements

The [seed](SEED) is the first sixteen hexadecimal digits of the parent experiment's post-freeze seed. The [record](test.txt) reproduced in both optimization and sanitizer builds. Its 1,060,867 comparisons include 1,048,576 opcode cases, 6,144 varied requests under each of two policies and three promotion checks. The changed-watch reference executed 2,114,443 guest instructions and recorded 1,536 ties. The scalar ISA and this check share the same architectural reference. The separate wiring study compares complete outcomes against the Python implementation. The generated routine controls include 2,304 randomized entry and observation trials, some exercising ordinary fallback, and eighteen stale-hash changes. The [measurement archive](results.json) contains 540 batches covering 616,715 timed answers, including repeated calls. The verifier rejected all thirteen deliberately edited fields in the control record.

The pinned run used logical CPU three on an AMD EPYC 9V74 with GCC 14.2. Generating the register monitors took 4.546 seconds, including compilation of the opcode emitter. Compiling and linking the complete comparison harness took another 4.657 seconds. Its executable occupied 162,752 bytes. Those costs are outside the following table. General-purpose deployment needs the normal C build. Deployment with specialized code also pays for code generation each time its image and observation catalog changes.

Each row reports total wall milliseconds across the first request including dynamic construction, plus five further batches. Call counts match across methods within each row. The last two rows use six calls each. Direct and Bundle have the same generated code available. Adaptive and Register accept arbitrary images through the predecoded engine. Prior is the older hierarchy AUTO implementation. See the [protocol](Protocol.md) for the exact design.

| Request | Direct | Register | Adaptive | Bundle | Prior |
|---|---:|---:|---:|---:|---:|
| lfsr32 | 12.107 | 58.262 | 74.136 | 11.991 | 76.991 |
| ram64 | 7.025 | 44.502 | 43.562 | 7.173 | 50.980 |
| ripple32 | 8.116 | 63.722 | 61.026 | 9.130 | 129.992 |
| scan32 | 10.925 | 52.232 | 49.421 | 11.980 | 54.082 |
| shift8 | 5.014 | 40.326 | 51.556 | 7.518 | 42.846 |
| timer | 5.657 | 51.583 | 57.721 | 18.446 | 169.710 |
| classify32 | 18.009 | 137.206 | 60.329 | 11.997 | 121.617 |
| hist32 | 10.318 | 52.020 | 52.063 | 9.349 | 178.152 |
| slew | 9.038 | 66.018 | 57.863 | 14.071 | 59.390 |
| counter12 | 8.224 | 41.069 | 41.426 | 7.776 | 41.778 |
| fork16 | 10.246 | 38.339 | 38.193 | 10.509 | 47.648 |
| c12_down | 13.285 | 54.992 | 47.618 | 11.543 | 20.274 |
| counter32 | 8.312 | 51.017 | 50.707 | 7.674 | 20.332 |
| mix32 | 7.775 | 42.445 | 42.297 | 7.030 | 20.341 |
| borrow64 | 6.155 | 40.885 | 44.368 | 7.405 | 43.806 |
| borrow44 | 7.285 | 42.466 | 44.699 | 7.587 | 19.569 |
| ram64/store | 360.291 | 1951.285 | 14.754 | 18.527 | 14.456 |
| borrow64/quiet | 558.112 | 2411.113 | 18.930 | 30.336 | 35.846 |

On the sixteen fixed catalog workloads the unbundled Adaptive engine improved first-call wall time in fifteen cases and total wall time in ten relative to Prior. The geometric mean of the sixteen Prior divided by Adaptive totals was 1.05. All sixteen took the register path without graph construction. The six cumulative losses were Shift8, C12 Down, Counter32, Mix32, Borrow64 and Borrow44. The last four of these benefited from the prior runtime's earlier promotion. Prior also won nine warm medians against Adaptive. Each new engine held 6,520 bytes on these sixteen workloads.

Bundle improved total time on all sixteen relative to Prior, with a geometric mean ratio of 5.46. Direct invocation of the already generated routines remained faster in aggregate. Bundle won seven of those sixteen totals with a Direct divided by Bundle geometric mean of 0.904. Both configurations invoke the same generated native bodies on these rows. Differences include runtime dispatch, validation and host timing variation.

The two longer six-call sequences paid for one symbolic build each in Adaptive and Bundle. Generic Adaptive completed the store and quiet sequences in 14.754 and 18.930 milliseconds, respectively. Direct took 24.42 and 29.48 times that wall time. The corresponding CPU time ratios were 21.67 and 23.67. The new adaptive engines each held 10,646,952 bytes at completion. Prior certified the same number of clocks on both long sequences. All three adaptive methods retained the same symbolic execution machinery.

These measurements come from one run on a shared host. Several batches show substantial variability. For example, Adaptive and Register follow the same instruction path on the Classify32 request, where Register used over twice as much total wall time. The measured geometric ratios and individual ranks describe that run. The study establishes the ability to switch between exact and native evaluation, with significant remaining work on the decision to promote and the cost of building specialized code.
