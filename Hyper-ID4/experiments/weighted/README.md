# Hyper-ID4 Weighted

[Open Clockwork](app/Weighted.html) · [User guide](app/README.md) · [Compiler API](API.md) · [Derivation](Proof.md) · [Native deployment](native/README.md) · [Second payoff study](challenger/bench/README.md)

This branch adds a compiler for loops whose clock cost changes from one traversal to the next. It learns which input fields a path actually uses, which fields it overwrites, and the exact elapsed time and event counts. A later input that satisfies those requirements can reuse the result. Consecutive results combine into longer transitions. The host can request either a clock deadline or a number of completed returns.

The work starts at [frozen Projection](https://github.com/nampara-ai/chip/tree/d597db0c6c87b30021dfa3d7ac508ce97b24f84c). The local parent 7125023 and published parent share tree 9160f1709047f97454fc26a9ca8110c0be4e3978. All new files live inside this experiment. The existing Dispatch and Projection implementations remain available as independent baselines and selectable engines.

[![Clockwork showing a stop inside a variable-duration carry](app/Weighted.png)](app/Weighted.html)

## What changed

Suppose a program updates the first RAM digit every round. Every so often it also updates the second digit. A rule covering a stretch that touches just those two digits can apply again after the higher digits change. The compiler learns the required inputs by tracking reads before writes. It records all writes, including an assignment that happens to restore a field's old value. The rule includes the clock cost and the number of firings of each wire. A public hit ends the query.

Two consecutive rules compose by checking what the first supplies to the second and retaining the remaining input requirements. Equal-sized blocks combine recursively. At a deadline the engine takes any matching aligned block it can afford, then processes a shorter block or executes the remaining instructions. This works across different paths and asynchronous devices. The compiled rules know the instruction semantics, observation contract and previously seen input conditions. No benchmark names, expected periods, feedback constants, program addresses or oracle answers enter the execution engine.

The easiest way to inspect the behavior is [Clockwork](app/Weighted.html). Open it offline. The first display sits inside a twelve-clock carry. Move a single instruction forward to see the next RAM write. Switch to a completed-round target to inspect the cumulative cost. Edit the starting digits to exercise guard reuse. Auto and Auto 2 expose both versions of the estimator. The custom ROM panel uses a separate scalar checker with bounded query sizes.

## What the long runs establish

The [first protocol](Protocol.md) froze the compiler at acfe566 before the arithmetic, lab and timing draws. We committed the first results at 2a16190. The [second freeze](challenger/FROZEN.sha256) at 707998b covers a revised selector and its new paired timing protocol. The new sample came after that freeze. Both studies use local draws with known generator families. There was no external seed custody. Native verification and the additional nonlinear study are supplemental.

| Check | Result |
| --- | --- |
| [Fresh correctness sample](lab/README.md) | 3,024 matching calls across 80 boards and 156 distinct ROMs, with 1,952 split checks and 752 clock inversions |
| [Previous Projection sample](lab/projection.json) | 856 matching calls, including variable paths |
| [Opcode and fault controls](lab/README.md) | 348,512 one-clock outcomes, 11 of 11 deliberately faulty compiler versions caught |
| [Shuffled 64-bit RAM study](tests/results.json) | 712 exact checks, including all propagation depths, both directions, wrap, 32 first-event tests and 40 changes to the high digit |
| [Nonlinear stress study](nonlinear/README.md) | Five of six profiles reached both large targets. The dense event chain reached 2^24 rounds before its continuation gate closed |
| [Native verifier](native/README.md) | 1,628 primitive rules, 23,194 joins, 2,416 query comparisons and 96 rejected inconsistencies |
| [Revised policy regression](challenger/lab/README.md) | 4,736 matching calls on the two previously disclosed correctness samples |
| [Offline lab](app/README.md) | All five UI policies, every opcode, custom programs, partial deadlines, saturation and seven viewport widths |

Each of the eight long arithmetic cases stopped at exactly **281,474,976,710,656 shared clocks**. Depending on starting point and direction this meant between 50,868,971,694,691 and 51,489,325,008,048 complete updates plus zero through three residual clocks. All eight used 2^43-round rules. They executed 7,147 through 8,089 guest instructions individually, used zero Dispatch suffix instructions and detected zero whole-state periods. The independent BigInt model matched every PC, register, flag, RAM digit, wire count and mask. Its calculation includes the extra store when a stop lands immediately after the third instruction of the next update.

In the [separate timed run](tests/timing.json), first queries including plan creation took a median 41.24 ms over eight images. Five further inputs changed the most significant digit of each image. The 40 warm queries had a median of 190 µs. These are endpoint evaluations. The host skipped work covered by exact rules. The values measure latency for these programs, with one Node process and a prepared input per call. They say nothing about a physical oscillator rate.

The [additional test](nonlinear/README.md) replaces simple digits with different nonlinear 16-state permutations and gives some stages multiple opportunities to activate the next one. Each stage's map violates affine identities in both ordinary bit and modular coordinates. The local periods and odd continuation counts imply a 2^64-round RAM period. The engine compiled the programs from their bytes alone. The case with three continuation events at every stage grew to 940,537 rule constructions and applications at just 16,777,216 returns. Work expansion is the clearest limit found here.

## When compilation pays

[The first policy](bench/README.md) estimated the price of each engine using log regressions and the expected number of calls. Its initial pick matched the fastest static strategy on 53 of the first 100 schedules. It chose weighted execution on 41 cases where an older engine was cheaper. The [revision](challenger/README.md) fits a small tree to actual backend prices and defers the more expensive plans. It can change engines as the caller supplies new deadlines and the observed cost changes.

The [second comparison](challenger/bench/README.md) ran the two selectors together on **20 new programs with five schedules each**. Hindsight chooses the fastest complete median trajectory among Dispatch, matched Projection and forced Weighted. Actual elapsed time includes setup, first use, switching and subsequent calls. Each schedule has one vote. The five schedules for a program share its ROM.

| On the same second draw | First auto | Auto 2 | First auto with reuse count | Auto 2 with reuse count |
| --- | ---: | ---: | ---: | ---: |
| Fastest initial choice out of 100 | 51 | 75 | 48 | 80 |
| Excess weighted choices | 44 | 0 | 49 | 1 |
| Missed profitable weighted choices | 3 | 19 | 0 | 12 |
| Sum of median trajectory times | 189.59 ms | 160.82 ms | 234.76 ms | 156.74 ms |
| Total cost above hindsight | 24.1% | 5.2% | 55.9% | 4.1% |

Auto 2 beat the first selector on 63 of the 100 cases in each reuse regime. With unknown reuse it beat frozen Projection in 92 cases and Dispatch in 40. Against Dispatch the median paired speed ratio was 0.95× and the ratio of summed medians was 2.53×. A few large gains on arithmetic trajectories drove the total. The median paired speed ratio against Projection was 1.35×. Both revised policies still spent over ten percent above the fastest static strategy on 53 cases. The timing spread makes close calls uncertain. The second experiment changed the estimator and initialization together.

Across both timing campaigns all 68,688 timed answers matched. The ledger checks rejected 9,822 deliberately corrupted records. Raw measurements, warmups, fresh-process controls, generator seeds, exact signatures and per-case losses are in [study one](bench/records/) and [study two](challenger/bench/records/). These measurements are specific to the AMD EPYC 9V74 host, Node 24.24.0 and tested populations.

## A separate native experiment

[The C17 verifier and prefix engine](native/README.md) cover single-device, unobserved programs. Native scalar C and native indexed queries run separately with the same inputs. At roughly one million guest clocks per request, the direct scalar loop took 4.39 ms per request and the resident prepared index took 410 ns. Construction, serialization, loading, verification and a full endpoint query took 248 ms including two new processes. Median estimated repayment was about 59 qualifying queries. A replication gave 53. At four thousand clocks the first run estimated about 19,877 calls. Query locality and guard coverage matter. These are separate measurements from both the browser engine and the chip's existing native JIT.

## Reproduce

Use a Linux host with Node 24, Python 3.12, GCC 14, GNU Make and the earlier SDK dependencies. From Hyper-ID4/experiments/weighted, use the following commands.

```sh
make verify
make check
make replay
make parent
make race CPU=3
```

Verification checks manifests, regenerates both price models, verifies the application bundle, recomputes timing summaries and runs corruption controls. Check adds the semantic replays, oracle checks, nonlinear study, native release and sanitizer builds. Replay adds the offline Chromium test. Set HYPER_ID4_BROWSER to a local Chromium executable if needed. Parent runs Projection's replay and SDK verification. Race collects new timings under the build directory on an available logical CPU. It preserves the archived measurements. Timing thresholds never decide correctness. [The API](API.md) describes work counters, cut handling, hints, fallback and range limits. [The derivation](Proof.md) gives the mathematical obligations and boundaries.
