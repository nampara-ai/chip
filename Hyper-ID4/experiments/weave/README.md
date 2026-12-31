# Hyper-ID4 Weave

[Run Pulse Scope](app/Weave.html) · [Controls](app/README.md) · [SDK](API.md) · [Mathematics](Proof.md) · [Timing](bench/README.md) · [Fresh programs](lab/README.md)

Weave keeps a bounded graph of starting states. A new execution can borrow a future from an earlier execution, including one that already borrows from another. The engine can find the common state between stored interaction points. The interactive instrument supplies live inputs and checks the results by executing every reported clock on a second, scalar processor.

## An example

In one [new ROM](lab/README.md), a run at clock 76 reached exactly the state of a different input at clock 114. Confluence would recognize the match at the next recorded interaction, at clocks 1,388 and 1,426. Weave recognizes the earlier common state. Each caller keeps its own elapsed clocks and transfer counts.

The mathematical step is to align executions by the number of independent returns left before their next interaction. If two complete states agree, their next states and remaining distances must also agree. Therefore the aligned equality test is monotone when searching backward from the pre-interaction state. Binary search can locate the first shared return. The [proof](Proof.md) covers the conditions, history corrections, clock inversion and graph lifetimes.

The [closed-form check](tests/README.md) constructs a 16-stage program where the first common return lies 18,014,398,509,481,984 rounds from the start. The engine found it in 57 full-state comparisons. The anchor method recognizes it 288,230,376,151,711,805 guest clocks later. Each comparison has a host cost, and the number of guest clocks between the two discoveries measures a position in the simulation.

## What paid for itself

The [pinned benchmark](bench/README.md) used 40 episodes with 18 interventions apiece. Each frame consumed the previous actual endpoint or a deliberately saved input. The inherited Confluence engine and three new configurations ran in balanced order with fresh plans. The following values are sums of episode medians on one AMD EPYC 9V74 logical CPU, in milliseconds. Per-track medians include setup, input processing and all 18 responses.

| Episode | Confluence | Weave | Observation |
| --- | ---: | ---: | --- |
| One return between inputs | 4.915 | 5.074 | No opportunity to link |
| Long intervals with mixed edits | 6.226 | 6.158 | Similar time on this host |
| Changing persistent data | 13.505 | 15.459 | 14.5% slower |
| Revisiting six saved inputs | 13.277 | 7.776 | 1.71× faster |
| Revisiting convergent inputs | 6.340 | 5.623 | 1.13× faster |
| All 40 episodes | 44.263 | 40.090 | 1.10× faster, 25 paired wins |

The six-input rewind contributed 1,608 of 1,689 saved extensions. Excluding that track after inspecting the data gives 30.986 ms for Confluence and 32.314 ms for Weave. With the same multistart capacity and interior matching disabled, the full panel took 40.757 ms. Interior matching saved one extra extension and supplied 6,108 more guest clocks through links. Its 15 paired wins out of 40 provide little evidence of a general speed benefit. On the separate single-return control, direct scalar execution was fastest. Automatic selection chose dense execution for all 144 distinct calls.

The default Weave graph allows eight roots and 4,096 occupied slots per specialization. It retained a median 14.59 MB of JavaScript heap across the forty completed plans, compared with 11.84 MB for Confluence. The smaller configuration retained 12.10 MB. The bounds concern graph records. Heap measurements include runtime effects and exclude peak scratch space. Workload timings measure exact digital endpoint evaluation. They provide no native clock-frequency or analog-fidelity estimate.

## Interactive demonstration

Open [Weave.html](app/Weave.html) locally. Change drive level, waveform or returns per sample. Shift the divider phase, pause, inspect a sample, then replay the recorded inputs against a cold plan. Every interval begins at a complete return, and the number of guest clocks varies with the signal. The chart draws actual ROM output. The opening run supplies 149,035 of 151,225 guest clocks through shared routes. That is 98.6% simulated clock coverage. The display reports engine and scalar-check times separately.

The [model tests](app/verify.js) drive 8,192 interventions, then replay from reset. Across 4,583,815 clocks, the model checks pulses, RAM, flags, registers and routing. The short-period divider is a demonstration of exact interaction. The larger benchmarking panels address cost and generalization separately.

## Freeze and verification

The unchanged [parent on GitHub](https://github.com/nampara-ai/chip/tree/9280233fa5e615550fa8737c4d8ef0b4065ea0bb) has tree `8b09099d85c2860782e1178f372275115e316c68`. Local freeze `5479c09e0c904f9a1941f057c8e84b71fe274958` fixed the [engine](web/weave.js), [proof](Proof.md), test programs, generators and scoring scripts in [FROZEN.sha256](FROZEN.sha256). The [protocol](Protocol.md) separates known timings, the new draw and supplemental checks.

* The first [held-out draw](lab/README.md) generated 32 images distinct from one another and 244 earlier ROMs. The generator families were known during development. Across 192 plans, all 19,776 replies passed. The 64 full plans found 320 interior links and 64 anchor links. A further 64 inputs remained isolated by design. Half the configurations published tied events.
* The [independent C17 check](native/README.md) reconstructs the actual states and join positions from scalar histories and evaluates each request with separate wide arithmetic. The C scalar walks executed 3,560,142 ticks per build.
* The [development controls](tests/README.md) exercise 63-link chains, slot pressure, hostile changes to returned objects, enormous clock offsets and deliberate source errors. The [recorded benchmark](bench/ledger.json) and auxiliary live control check 31,104 timed responses including warmups.

The graph admits matches only against sealed paths at eligible complete returns. Unrecorded partial instructions, already truncated spans and evicted or still-open routes can escape matching. Inputs that alter a program or its wiring require a new plan. The SDK describes fallback and refusal when discovery or storage reaches a limit.

## Reproduce

Run here with Node 24, Python 3, GNU Make, coreutils, GCC with ASan and UBSan, and Python Playwright with Chromium. Set HYPER_ID4_BROWSER to select another Chromium executable.

| Command | Scope |
| --- | --- |
| make verify | Validate parent, freeze, and [evidence](EVIDENCE.sha256) digests |
| make check | Run tests, fresh-seed replay, C audit, SDK example, measured-work verification and deterministic app rebuild |
| make replay | Also drive the browser offline at seven viewport widths and check deliberate failures |
| make parent | Replay frozen Confluence |
| make race | Collect separate timing and memory samples under the build directory. Use CPU to select a permitted logical CPU. |

No wall-time threshold determines correctness. The next practical question is how to predict reuse before spending memory on a new path, including when to leave short, continually changing workloads on the scalar engine.
