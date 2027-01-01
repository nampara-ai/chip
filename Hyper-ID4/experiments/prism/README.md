# Hyper-ID4 Prism

[SDK](API.md) · [Proof](Proof.md) · [Compiler](web/prism.js) · [Unseen ROMs](lab/README.md) · [C audit](native/README.md) · [Timing](bench/README.md) · [Frozen Relay](https://github.com/nampara-ai/chip/tree/a902b4f3c902ef8551636a154ab8bc6934b5aab2/Hyper-ID4/experiments/relay)

Prism computes exact state at requested guest clocks or loop returns on qualifying single-device ID4 programs. The compiler derives its model from the ROM, wiring, observations, entry address and three register parameters. Tests and generators live outside the compiler. All five implementation modules are in [web](web/). The [frozen source](https://github.com/nampara-ai/chip/commit/8a83f34e03b9bdcfb156c06ec1f92d3016d84cdc) has tree e05c0856f7265ac2a4b6bd74e6208b1b85988367, matching local freeze fb95aef7bf0c76442a86d7cdbb39cf41e635b701. The GitHub parent is Relay. Changes for this experiment stay inside this directory.

## What can share a history?

1. **Overwritten inputs.** Recursively remove bits that cannot affect any charge, stop or future retained field. Replay a proven suffix to restore every discarded architectural bit. The tests include a shift through sixteen returns and deadlines inside the reconstruction interval.
2. **Predictably changing inputs.** Discover XOR shifts whose effects propagate through a linear map and preserve all costs and stop decisions. Prove invariance under future returns. Store one representative per class and recover the exact difference at the requested return. The fresh programs require simultaneous changes in two digits.
3. **Independent subsystems.** Prove that each transition is internal, costs and counts add, and stop predicates combine by OR. Index each component separately. Use a rational mean and bounded phase error to locate a clock deadline, then finish at the exact tick. Inseparable dependencies join the components.

The [scaling example](tests/scale.js) needs 1,854 local rows for eight counters whose joint RAM period is 8,239,355,544,127,721,383 returns or 523,336,002,111,816,323,454 guest ticks. An independent formula checks the count, deadlines and transfers. The largest number of cumulative-cost probes observed in its 378 queries was five. The product is a property of the constructed workload. The elapsed guest ticks describe the interval represented by an exact query. Processor frequency and physical transistor behavior are outside the experiment.

## What survived testing?

A single post-freeze seed produced 32 new structured images with 59,648 forced replies, 128 mixed-instruction loops with 6,144 replies and 32 expected refusals. Every checked reply matched. Optimized and sanitized C builds checked the structured campaign, 87,156 extra endpoints and 1,048,576 opcode evaluations. [The lab](lab/README.md) distinguishes the generators, reference methods, fault controls and limits of the sample.

The primary 40-episode benchmark took 63.252 ms for Prism and 80.046 ms for forced Relay by summed medians. Prism won 13 paired episodes. The aggregate benefit came from repeated queries on feedback programs. Relay won every first-answer comparison. On this schedule turning off symmetry gave the lowest host time in all three runs. A [separate example](bench/README.md) shows a long local orbit that requires symmetry to fit. Prism remains experimental. Its ordinary chooser inherits earlier cost estimates. Keep Relay available for short workloads.

## Replay from a checkout

Use Node 24, Python 3.10 or newer, GCC with ASan and UBSan, GNU Make, coreutils and Linux taskset. Run these commands from this directory. Generated intermediates go to the chip build tree.

| Command | Scope |
| --- | --- |
| make verify | Verify the parent chain, [freeze](FROZEN.sha256) and [evidence](EVIDENCE.sha256) |
| make tests | Exercise 164 finite maps, 103,376 algebra queries, 42,580 translation identities, 3,868 affine powers, 7,265 boundary queries, the scaling example and nine damaged compiler variants plus an unchanged control |
| make -j4 dev | Reproduce the all-zero development run with synthetic timestamps |
| make -j4 replay | Rebuild the first draw, C checks, deterministic tests and the primary timing score |
| make -j4 -f Makefile -f extra/Replay.mk extended | Also replay both subsequent panels, the SDK example and the extra capacity test |
| make full | Replay Prism and the parent Relay suite including individual tick checks |
| make race CPU=3 | Collect a new timing ledger in the build tree on an allowed CPU |

Run timing separately from the verification workload. Replay checks scores and semantic digests against recorded samples. Host time varies. The proof describes the algorithm, and the independent checks cover finite samples of the implementation.
