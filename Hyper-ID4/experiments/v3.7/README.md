# Hyper-ID4 v3.7 · Variable-clock exact queries

[Proof](Proof.md) · [Frozen protocol](Protocol.md) · [Timing report](race_results/timing.txt) · [Timing methods](race.md) · [Correctness ledger](results/ledger.txt) · [Replay](REPLAY.md) · [SDK](../../sdk/Exact.md)

**All 16 published programs returned the expected architectural state and earned analytical credit at one billion clocks.** The new evaluator handled Ripple32, Classify32 and Scan32. All three share a 32-bit recurrence. Their costs and retained outputs differ. The independent broad blind set yielded zero new stream plans. The strongest evidence for transfer comes from other feedback maps, widths and RAM layouts in the two constrained suites below.

The [v3.6 parent](https://github.com/nampara-ai/chip/tree/8cc4a73431d510ac86a4a8d9ff13f079e522d036) remains frozen. Commit `40bc7cc2ee42a656d1884f6aa08fc7cf0f9b83fb` records the compiler, freeze tool and protocol. [Source and local binary hashes](FROZEN.json) precede the [random draws](seeds.json). These records allow byte comparison and regeneration. They rely on the recorded experiment chronology. They carry no independent timestamp or external attestation.

## What the compiler proved

The [planner](../../layer4/stream.h) starts with the Boolean wiring of a first return. It closes the inputs of all price expressions under the state update. A qualifying projection advances by an invertible homogeneous binary matrix. A period witness proves that every nonzero projected word occurs exactly once. The zero word gets a separate path. Every possible assignment to the price inputs has a positive checked cost. The planner also proves how to restore individual conditionally retained bits. [Generated code](../../layer4/stream_emit.h) counts 64 returns together, builds an index on demand, finds the last affordable return, recovers historical outputs and reserves one complete ordinary return plus the partial tail.

The [derivation](Proof.md) establishes a sufficient rule for the digital ISA under the flow builder's contract. It covers arbitrary start words and clock budgets on admitted regions. It assumes a deterministic ROM, valid fields, stable entry guards and no external observation during the call. Split a call at every external event. The argument leaves implementation correctness, host compilation, the wiring translation and the physical world as separate obligations.

The compiler derives bit positions, transitions, price predicates, period witnesses, guards and history conditions from instructions. Its only inputs for planning are the ROM and machine semantics. The laboratory holds the known programs and the independent formulas used to check them. Width and complexity caps, index spacing and the activation threshold are explicit engineering policies.

## Native execution

The host exposed an AMD EPYC 9V74. Timings used logical CPU 3, one OpenMP thread, Linux x86-64, GCC 14.2.0 and CLOCK_MONOTONIC_RAW. The v3.6 and v3.7 native paths produced identical generated source, machine text and shared objects for all 16 programs. Each pass used a warmup and six alternating pairs. The geometric mean of program medians was 10.148 and 10.035 billion guest clocks per second for v3.6, and 10.182 and 10.086 for v3.7. The slowest v3.7 native median was 3.279 in the first pass and 3.161 in the second, both on c12_down. Every native call had analytical skipping disabled. The observed differences are consistent with timing variation.

Exact queries on the earlier thirteen programs also showed differences. In the billion-ceiling band Slew took 26% and 15% longer on v3.7 across the two passes. Borrow44 took about 17% longer in each. Fork16 took 29% and 24% less time. No uniform performance improvement is inferred. The [full results](race_results/summary.json) retain every program and repeat.

## Exact queries

The following figures use one billion clocks exactly. Individual query columns show medians of six alternating pairs per pass with already loaded modules. Ratios divide median latencies. They measure state lookup for a given budget.

| Program | v3.6 fallback, ms | v3.7 indexed, µs | Ratio | Analytically charged clocks | Edge subset | Ordinary clocks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Ripple32 | 40.03 / 38.32 | 19.25 / 19.15 | 2,079× / 2,001× | 999,999,858 | 439,158 | 142 |
| Classify32 | 127.95 / 129.11 | 19.26 / 19.29 | 6,644× / 6,692× | 999,999,897 | 431,503 | 103 |
| Scan32 | 44.80 / 44.59 | 13.68 / 13.76 | 3,276× / 3,240× | 999,999,834 | 228,086 | 166 |

Individual calls varied substantially. A Ripple32 sample in the second pass took 286 µs. A separate series measured **sustained reset queries** on five distributions. Each 1,024-call batch starts with the ceiling and contains 1,023 seeded budgets drawn from its upper half. The warm medians below summarize eleven batch means. They include harness cost. The matching control across programs had a median around 2.73 ns per call.

| Program | 1 billion ceiling, µs per query | Unsigned 64-bit maximum ceiling, µs per query |
| --- | ---: | ---: |
| Ripple32 | 1.036 / 0.941 | 0.994 / 0.973 |
| Classify32 | 0.645 / 0.549 | 0.597 / 0.551 |
| Scan32 | 1.139 / 1.044 | 1.119 / 1.049 |

The batches are measurements of averages. The maximum-ceiling distribution includes 18,446,744,073,709,551,615 exactly. Only the fixed one-billion comparison ran the v3.6 fallbacks for these three late stops. The experiment makes no speed claim for running v3.6 through the larger ceilings.

A [supplemental call order check](results/spacing.txt) held the budget fixed at one billion. After one full v3.6 fallback the first v3.7 call took 20.15, 19.42 and 14.19 µs in table order. The next v3.7 call took 2.14, 1.29 and 1.34 µs. A following batch of 1,024 identical requests averaged 1.37, 0.57 and 0.78 µs per request at the median. These observations demonstrate sensitivity to the measurement schedule. They leave cache state, scheduler effects and other causes unresolved.

## Startup and the decision to build

Each stream module reserves 8 MiB of zero-initialized index storage at width 32. After first use the measured resident increase was 8 MiB per module. The checkpoint sweep covers the full projected orbit. The startup work grows exponentially in width. The constructor also initializes up to 24 KiB of working tables. There is no cross-module sharing of the indexes.

| Program | v3.6 fresh process, ms | v3.7 fresh process, ms | v3.7 compile, ms | Index build, ms | Estimated calls to recover cost against v3.6 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ripple32 | 412 | 1,476 | 698 | 722 | 28 / 29 |
| Classify32 | 485 | 868 | 656 | 202 | 4 / 4 |
| Scan32 | 402 | 1,495 | 606 | 886 | 26 / 26 |

Three process starts per entry, medians by column. Compilation and indexing are included in process time. Reuse counts are model estimates using the paired single-call medians at the fixed budget. They assume the same loaded module serves subsequent requests. For a one-shot CLI request at one billion clocks v3.6 finished sooner in every case.

The [split experiment](results/split_review.txt) sent 16 consecutive calls of 62,500,000 clocks through one loaded v3.7 image, starting once at reset. Every header budget stayed below the 67,108,864-clock index trigger. Total median times were **1.994 ms, 1.094 ms and 2.589 ms** for the same billion clocks. These include the Python binding calls and exclude initial compilation. The run priced 999,997,560, 999,997,896 and 999,997,320 clocks directly in packed groups or individual edges. Every intermediate state and its accounting were checked. This path has linear cost in traversed rounds. It has no published index and incurs no orbit sweep.

The threshold is a poor policy for many one-shot queries on this host. A promising follow-up would compare predicted direct cost, remaining construction work and an explicit reuse preference. Direct packed counting and a persistent indexed workload deserve separate controls. The present compiler retains the frozen threshold.

## What transferred

Correctness and discovery use separate counts. At 1,000,003 clocks the release, audit and sanitizer runs returned identical per-program results. The table counts a stream plan only when a corresponding program earned analytical credit.

| Group | Images | Any analytical credit | New stream credit |
| --- | ---: | ---: | ---: |
| Published | 16 | 16 | 3 |
| Earlier fixtures | 108 | 77 | 0 |
| Broad blind | 28 | 2 | 0 |
| Targeted full-period variants | 10 | 8 | 8 |
| Targeted negative controls | 12 | 0 | 0 |
| Supplemental full-period set | 12 | 6 | 4 |

**Broad blind trial.** An independent generator author used the ISA and the fresh blind seed. All [28 programs](Unseen.md) remain in the data. A [separate period test](results/blind_periods.txt) found 25 shorter linear orbits, two nonlinear programs and one full-period 29-bit core. Its lagged price depended on retained information. The compiler closed over 33 bits and stopped at the width check. A controller and a fixed affine solver covered the two hits. This set supplies no positive evidence for the new pass.

**Implementation-aware variants.** [The generator](variants.py) varies feedback, RAM order, initial value, layout, widths from 16 to 32 in steps of four, and conditional writes. An out-of-range branch was corrected in the assembler before producing the test set. The two rejected full-period variants lacked an accepted two-literal overwrite witness. The twelve controls introduced coupling, a constant bias, toggling history or a reducible update. All fell back. For the eight positives, [a separate clock integral](long_check.py) uses a base cost plus observed carry bits. Across a nonzero orbit each bit is set exactly half the size of the full cube. It checks the inverse relation and costs over the surrounding 512 returns in each direction and verifies that every writable RAM cell was refreshed before the assessed window. All 8,200 consecutive stops around high lap boundaries matched. This oracle shares the generator's period helper and uses a separate scalar CPU.

**Supplemental trial.** After seeing the blind result we requested [12 independent full-period programs](Domain.md). The generator used a derived sub-seed. This answers a narrower question. Four earned stream credit, two used existing controllers and every forward wrap through address 255 missed discovery. A [diagnostic](eligibility.py) on copied sources supplied the intended loop entry directly. All 12 passed the certificate there. The frozen front end selects backward branch targets and missed those six wrap entries. The production score remains six. The independent verifier integrated complete orbits and checked 24 long stops for the six accelerated cases. These results motivate discovery by graph structure and support for additional orbit classes.

## Evidence and boundaries

* [Differential arena](results/ledger.txt) across 186 unique images per configuration, with 4,582,668 direct and 4,582,668 split comparisons counting native and exact together. Both paths often use the same starting state and endpoint. Release, audit and ASan/UBSan repeat the same cases. The reference executed 1,039,265,048 scalar instructions per configuration. The arena also checked 6,656 small-orbit stops and 3,924 distant suffix and composition relations. Composition is a consistency check.
* [Independent reverse traversal](oracle.md) of 4,294,967,295 nonzero projected words with a different checkpoint spacing and cost formulas. Each configuration covered 163,915 module invocations, including 17,187 partition checks and 54,465 scalar calibrations. Maximum observed backward history distances were 32, 96 and 29. All three exercised 8,191 phase probes. A preliminary guard expectation in the checker missed a register repaired on the first Scan return. The corrected test validates the repair and later credit.
* Nine deliberately damaged compiler variants and three damaged reference variants failed the intended checks. Replay rejected 40 altered main timing records and nine altered split records. These tests establish sensitivity to specified faults. The [main timing replay](race.md) also regenerated the predictions from a fresh reverse orbit.
* The [circuit comparison](results/circuit.jsonl) covers 1,434 instruction boundaries in the matched transistor model. The new traces contribute 120 each and zero analytically charged stops because the trigger is higher. The 156 credited circuit stops all belong to previous programs. Long-distance evidence comes from digital models. Physical silicon and intermediate analog behavior remain outside this claim.
* [Regression logs](results/tests/) include the original complete LFSR32 trajectory, generated-code checks, sanitizers, electrical anchors and extracted SDK tests. Leak detection was disabled in the new sanitizer runs. The optional Playwright browser test was skipped because the Chromium launcher had no executable behind it. Node.js checks of the workbench passed.
