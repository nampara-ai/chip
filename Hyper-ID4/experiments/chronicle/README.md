# Hyper-ID4 Chronicle

[Compiler SDK](sdk/Compiler.md) · [Proof and scope](sdk/Proof.md) · [Selector](sdk/Selection.md) · [Communication](sdk/Fabric.md) · [Factory guide](sdk/Factory.md) · [Trial protocol](Protocol.md) · [Long-orbit protocol](stress/README.md)

Chronicle builds on [frozen Continuity](https://github.com/nampara-ai/chip/commit/2bf25e3ecdb98e0362a253897615b6f37e3e38c6). It emits ordinary ID4 bytecode and a separate description of how a process changes state and spends clock ticks. A symbolic checker reconstructs that description from the executable. A verified plan can answer a clock, a return count or a first publication and materialize the exact 92-bit digital state. An unsupported board can use the inherited engines. A separate offline application exercises the same clock and history ideas on a working parcel sorter.

The [compiler and protocol freeze](https://github.com/nampara-ai/chip/commit/ed5ff61b25bf95669c2884b516ffa8bac26e7e6b) preceded the blind seed. The [initial data](https://github.com/nampara-ai/chip/commit/70ca3155a7bd85dbdbc75ea7f02d66cb7bb6d4e2) revealed short full-state periods in the three timed ROMs. A [second freeze](https://github.com/nampara-ai/chip/commit/bc188992914fe823f8485da7651f8f11c4be459f) added a long-orbit challenge and specialized C controls. The original compiler files and original draw are unchanged.

## Run the application

Open [app/index.html](app/index.html) locally or bundle the application into one offline HTML file. From this directory run

```sh
make app
```

Open `Hyper-ID4/build/chronicle/Chronicle-Factory.html` from the repository root. Click **Find next**, step back one tick, choose **Fork here**, close **Feed A** and advance one hour. The original branch ships 4,040 parcels and rejects 796. The alternate ships 2,848 and rejects zero. Withholding work changes the interpretation of the rejection metric. **Check replay** verifies the most recent interval from its checkpoint with an independently scheduled model. The simulator uses JavaScript processes, with exact telemetry, finite buffers, a shared packer and retained interventions. Its results concern the process model. The ID4 numbers below come from separate ROM runs.

## One billion clocks without a repeated state

The supplemental test used seed 4245231371. The first qualifying candidate was number 40. Screening selected for full period alone. The selected ROM updates fifteen interconnected payload digits under one controller. The CPU traverses a variable path of 248 or 253 clocks. One complete control lap takes 4,043 clocks. The scalar C oracle executed every tick through the first return to the full initial state at **1,059,815,848 clocks**. A repeated pair before this return would imply an earlier return by determinism. Thus the billion-clock deadline lies before any full-state repetition.

The oracle took 12.685 seconds to certify the period and capture the state at one billion. Every measured method returned that same PC, register word, flags and RAM. Chronicle applied eleven matrix-vector operations, built eighteen powers and executed 84 residual instructions. The checked path accounts for 999,999,916 ticks analytically. It uses the short controller cycle and the payload transformation, with no full-state period as an input.

| Method | Median at one billion ticks | Setup and scope |
|---|---:|---|
| Frozen native JIT | 28.904 ms | 34.60 billion guest clocks per second with exact mode disabled. One 1.362 s JIT build separately. |
| Optimized C source loop | 32.007 ms | Every complete traversal, plus residual instructions. Cost table setup 38.5 µs. |
| Chronicle with supplied law | 3.997 ms | New plan including independent verification and first answer from loaded data. |
| Chronicle inferring the law | 12.579 ms | New plan including discovery, verification and first answer. |
| Chronicle with retained powers | 22.044 µs | Repeat request on the verified plan. |
| Specialized C mathematical evaluator | 4.742 µs | Derives powers per query. Building the lap basis cost another 2.1 µs once. |
| Specialized C retaining powers | 2.018 µs | Power index cost another 64.6 µs once. |

The compiled C control knows the family's recurrence and assumes its validity. Chronicle verifies the ROM at runtime. Relative to the warm native JIT query the median new verified plan was 7.23 times faster. Cached specialized C answered 10.92 times faster than the median warm checked JS plan. The likely engineering opportunity is a native backend for verified payload maps. This cross-language experiment cannot isolate the causes of that gap.

These are twelve-run medians, with JS screening already complete and the host environment loaded. The verified plan plus first response ranged from 2.968 to 43.532 ms. Warm requests ranged from 14.702 µs to 2.111 ms. The native JIT ranged from 25.003 to 33.655 ms. Source lowering in a separate sample took 1.663 ms. Compiling the combined laboratory and C comparator took 4.026 s. The original Continuity automatic route returned the same state using its native worker in one 13.097 s observation including route selection. That single observation is diagnostic. [Raw samples, full source and terminal state](evidence/period.json)

## Original blind campaign

The compiler, generators, checker, application and protocol were committed before the operating-system draw of 892601128. These are fresh instances and withheld compositions of known families, with no third-party blinding. The claim concerns the tested fragment and these observations. Timing variation never fails a correctness check.

| Test | Result |
|---|---|
| 128 generated single-device programs | All verified and all independently rediscovered from the bytes. 30 initial states admitted a one-division cyclic clock decoder. 25 had a transient. |
| Return and deadline correctness | 2,048 source-vs-bytecode returns, 1,209 requested deadlines, 97 published replies, 125 splits and 125 edited continuations. |
| Distant states | 101 full states agreed with the independently implemented point-image oracle. The other 27 cases had a reachable earlier publication. |
| 128 communication draws | 8,112 scheduler checks, 2,816 wire comparisons, 1,408 board comparisons and 128 distant cases. |
| 32 connected process pairs | 41,655 direct ticks, 256 replies and 108 public or read barriers. |
| 80 random factories plus fixtures | 2,022 state comparisons, 2,000 splits, 1,920 interventions, 96 targeted epoch cases and 88 longer host checks. |

No mismatches occurred. Verification also included 362 rejected damaged descriptions or invalid board claims, eight altered timing records, 2,451,530 exhaustive small clock cases, and 8,192 persistent-history comparisons. A separate 64-byte ROM was checked over all 16 starting phases at all 1,024 deadlines in one controller lap. Its full-state period supplied an independent reference for 256 distant endpoints. [Blind records](evidence/blind.json) · [Browser checks](evidence/browser.json)

### ID4 performance and control weaknesses

The three blind timing ROMs returned to a previous full state after short transients. Dense enumeration found transient and period pairs of (87, 15,272), (87, 18,704) and (229, 1,199) ticks for the billion-clock starts. These are useful tests of method selection. Their periods make them weak evidence about general long-horizon execution. The supplemental result above addresses that risk with a separate selected challenge.

The table gives milliseconds, pooling three ROMs times eight trials per row. Each value is the median of setup plus the complete request group from loaded data. The C host is precompiled. The dedicated JIT column charges one module build per standalone group, shared across groups within an actual trial. The interaction groups divide 2,097,152 ticks among independently edited entry states. The final group has a single billion-tick request. The JS comparison uses the same ROM bytes. Stripped means the new selector without supplying or discovering the law.

| Requests | C loop | JIT incl. build | Frozen | Stripped | Inferred | Supplied |
|---|---:|---:|---:|---:|---:|---:|
| 1 | 0.044 | 530.198 | 37.781 | 34.920 | 4.901 | 2.078 |
| 8 | 0.046 | 530.233 | 35.127 | 38.606 | 5.495 | 2.346 |
| 24 | 0.051 | 530.202 | 51.984 | 52.629 | 5.109 | 2.396 |
| 128 | 0.080 | 530.221 | 98.177 | 98.210 | 6.373 | 3.546 |
| 512 | 0.161 | 530.269 | 212.803 | 206.921 | 10.749 | 7.132 |
| 1 at one billion | 15.231 | 547.693 | 34.201 | 33.593 | 4.364 | 2.119 |

All 16,176 requests per method completed. The supplied route won 144 of 144 paired groups against frozen Continuity and 132 of 144 against inference. C won every short-budget group against the checked plan. On the billion-tick requests, native JIT execution alone had a pooled 18.310 ms median. Source translation separately took 9.64 to 17.64 ms across the three samples. C laboratory compilation took 3.17 to 3.83 seconds. Peak RSS ranged from 297,036 to 327,576 KiB for the aggregate Node process and 14,644 to 17,120 KiB for the native harness. The largest observed retained power table in the supplied route used 5,120 bytes. RSS includes other allocations and these values cannot be assigned to one engine. [Raw trials and methods](evidence/race.json)

### Adaptive selector and factory

The known nested C workload reached its same first terminal instruction at tick 14,998,831,097 in 70 requests. The new selector reduced individual steps from 268,713 to 9,968. Across 24 ordered trials its paired median speedup over frozen automatic execution was 2.02 times. Nearby window queries gained 21.49 times. Edited states scored 1.06 times. The changing payload scored 0.68 times with only five wins, including the cost of an unsuccessful probe. [Selector ledger](evidence/selection.json)

Factory ratios divide event-scheduler elapsed time by Chronicle elapsed time within each pair. The table reports medians of those ratios, which can differ from ratios of the two marginal medians. The comparison includes construction and edits. Each panel has eight observed pairs. A ratio below one favors the conventional scheduler.

| Cells | Horizon | Requests | Paired ratio | Chronicle wins |
|---:|---|---:|---:|---:|
| 1 | Hour | 1 | 0.57 | 3 |
| 4 | Hour | 1 | 4.16 | 8 |
| 16 | Hour | 1 | 1.03 | 4 |
| 64 | Hour | 1 | 2.00 | 8 |
| 1 | Day | 1 | 65.15 | 8 |
| 4 | Hour | 8 | 0.66 | 2 |
| 4 | Hour | 24 | 1.02 | 4 |
| 4 | Hour | 128 | 0.92 | 2 |
| 4 | Hour | 512 | 1.01 | 5 |
| 4 | Hour, irregular | 8 | 0.96 | 3 |

The day-long single-cell case took a median 0.050 ms against 3.369 ms. A short horizon or frequent edits can leave insufficient reuse to recover the extra planning expense. The measurements are local to one AMD EPYC 9V74 host with Node 24.24.0, GCC 14.2.0, CPU 3 and one OpenMP thread. [Factory ledger](evidence/factory.json)

## Reproduction

Use Linux x86-64, Node 24, Python 3, GNU Make, GCC, binutils and taskset. From this directory run

```sh
make baseline
make replay
sha256sum -c stress/FROZEN.sha256
node stress/long.js check
```

The parent replay can take several minutes. Chronicle replay verifies both original manifests, runs development tests, builds the standalone app, runs the instrumented C harness, regenerates the blind correctness draw and validates the original timing ledgers. The supplemental check validates the archived score. To regenerate the independent full-period scan follow the [stress instructions](stress/README.md). For a browser smoke test with Python Playwright and a local Chromium executable, run

```sh
python3 -B app/smoke.py ../../build/chronicle/Chronicle-Factory.html /path/to/chromium
```

Run `make measure CPU=3` only in a disposable copy. It replaces the timing evidence. A fresh measurement is expected to differ from the archived files. See [Protocol.md](Protocol.md) for trial boundaries, costs and oracle dependencies.
