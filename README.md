# chip

**Concord research branch** · [Results](Hyper-ID4/experiments/concord/Results.md) · [SDK](Hyper-ID4/experiments/concord/) · [Lift](Hyper-ID4/experiments/concord/lift/) · [Cancellation proof](Hyper-ID4/experiments/concord/sdk/Signal.md) · [Phase comparison](Hyper-ID4/experiments/concord/review/Timing.md) · [Full-state latency](Hyper-ID4/experiments/concord/review/Prices.md)

Concord advances Mosaic machines with interacting clocks. The compiler finds small sets of state that govern nonlinear writes, preserves their order and cancels duplicate effects where those sets overlap. Lift adds a proven upper bound on nonlinear lap periods and compiles phase-dependent affine transformations. The release includes both compiler freezes, independent references, blind trials, refusals and raw single-CPU measurements.

**Invariant research branch** · [Results and replay](Hyper-ID4/experiments/invariant/Results.md) · [SDK](Hyper-ID4/experiments/invariant/) · [Persistence proof](Hyper-ID4/experiments/invariant/sdk/Observer.md) · [Weighted clocks](Hyper-ID4/experiments/invariant/sdk/Floors.md) · [Simultaneous writes](Hyper-ID4/experiments/invariant/batch/) · [Timing](Hyper-ID4/experiments/invariant/review/Timing.md)

Invariant calculates persistent receiver coordinates across independent clocks, reconstructs the remaining payload from a bounded suffix and chooses between scheduling methods. Batch checks exact replacements for simultaneous actions on a single digit. Both releases include full-state comparisons, frozen protocols and raw measurements of exact requests at one quintillion ticks.

**Residue research branch** · [Results and replay](Hyper-ID4/experiments/residue/Results.md) · [SDK](Hyper-ID4/experiments/residue/) · [Suffix proof](Hyper-ID4/experiments/residue/sdk/Series.md) · [Phase study](Hyper-ID4/experiments/residue/phase/)

Residue builds on frozen Spectrum. It proves when a short suffix recovers the entire payload, offers exact low-bit observations separately and prices changing input conditions. Phase tests reusable coordinate laws across changes of pulse phase on a separately frozen draw.

**Spectrum research branch** · [Results and replay](Hyper-ID4/experiments/spectrum/Results.md) · [SDK](Hyper-ID4/experiments/spectrum/) · [Coordinates](Hyper-ID4/experiments/spectrum/sdk/Basis.md) · [Feedback](Hyper-ID4/experiments/spectrum/sdk/Interactions.md) · [Timing](Hyper-ID4/experiments/spectrum/review/Timing.md) · [Memory bound](Hyper-ID4/experiments/spectrum/review/Memory.md)

Spectrum builds on frozen Axis. It discovers smaller receiver coordinates, follows drifting clocks in changing bases, bounds nonlinear interactions and prices discovery separately from execution. The release includes held-out workloads, independent transfer checks and a separate finite-memory experiment.

**Axis research branch** · [Results and replay](Hyper-ID4/experiments/axis/Results.md) · [SDK](Hyper-ID4/experiments/axis/) · [Coordinate discovery](Hyper-ID4/experiments/axis/sdk/Coordinates.md) · [Ordered calendars](Hyper-ID4/experiments/axis/sdk/Calendar.md) · [Online selection](Hyper-ID4/experiments/axis/sdk/Policy.md)

Axis builds on frozen Lattice. It discovers invariant coordinates that can change with receiver phase, composes overlapping input histories, and learns from the measured cost of earlier queries. The release includes a separate moving-port experiment, paid and steady timings, and a study of when the selector begins to build the law.

**Lattice research branch** · [Results and replay](Hyper-ID4/experiments/lattice/Results.md) · [SDK](Hyper-ID4/experiments/lattice/) · [Receiver clocks](Hyper-ID4/experiments/lattice/sdk/Clocks.md) · [Nonlinear compilation and rank theorem](Hyper-ID4/experiments/lattice/sdk/Split.md) · [Selector](Hyper-ID4/experiments/lattice/sdk/Policy.md)

Lattice builds on frozen Helix. It schedules each receiver independently, compiles nonlinear payloads through repeating scalar observations and bounds transients by binary rank. The release includes held-out networks, an independent reset experiment and measurements with changing inputs and disabled endpoint reuse.

**Helix research branch** · [Results and replay](Hyper-ID4/experiments/helix/Results.md) · [SDK](Hyper-ID4/experiments/helix/) · [Transient proof](Hyper-ID4/experiments/helix/sdk/Anchor.md) · [Feedback proof](Hyper-ID4/experiments/helix/sdk/Feedback.md) · [Mesh analysis](Hyper-ID4/experiments/helix/review/Phases.md)

Helix builds on frozen Strata. It bounds the start of a repeating state, prices the remaining execution at each deadline and compiles nonlinear payload updates on recurring feedback schedules. The release includes raw timings, an independent relay experiment and the exact reason one mesh exceeded the search budget.

**Strata research branch** · [Results and replay](Hyper-ID4/experiments/strata/Results.md) · [SDK](Hyper-ID4/experiments/strata/) · [Composition proof](Hyper-ID4/experiments/strata/sdk/Hierarchy.md) · [Interactive workbench](Hyper-ID4/experiments/strata/sdk/Workbench.md)

Strata builds on frozen Mosaic. It schedules simultaneous events in C++, selects an execution method per request and compiles networks in layers. Each checked layer can export the exact times and counts of its pulses to the next one. The evidence includes paired measurements, deep cascades and a separately designed test of converging pulse streams.

**Mosaic research branch** · [Results and replay](Hyper-ID4/experiments/mosaic/Results.md) · [SDK](Hyper-ID4/experiments/mosaic/) · [Feedback proof](Hyper-ID4/experiments/mosaic/sdk/Composition.md) · [Interactive applications](Hyper-ID4/experiments/mosaic/sdk/Applications.md)

Mosaic composes timed machines and Cadence sorters with feedback. It checks event-rate, commutation and independence claims and can advance changing payloads over recurring control schedules. The release includes a factory and a demand-response simulation, two independent C++ performance controls and a separately designed transfer test.

**Cadence research branch** · [Results and replay](Hyper-ID4/experiments/cadence/Results.md) · [SDK](Hyper-ID4/experiments/cadence/) · [Scheduling proof](Hyper-ID4/experiments/cadence/sdk/Coordination.md) · [Multi-cell follow-up](Hyper-ID4/experiments/cadence/aligned/Protocol.md)

Cadence builds on frozen Foundry. It coordinates irregular arrival and service clocks, stops at the first observed event and accounts for the exact ID4 routine and instruction totals. The release includes separate comparisons against Chronicle and against the same native kernel with analytical projection disabled.

**Foundry research branch** · [Results](Hyper-ID4/experiments/foundry/Results.md) · [Native clock queries](Hyper-ID4/experiments/foundry/sdk/Native.md) · [ROM discovery](Hyper-ID4/experiments/foundry/sdk/Discovery.md) · [Offline factory](Hyper-ID4/experiments/foundry/sdk/Workbench.md)

[Foundry](Hyper-ID4/experiments/foundry/) adds a native exact-state evaluator, checks programs with two interacting control digits and compiles the parcel sorter’s decisions into inspectable ID4 routines. Its SDK includes the proof obligations and replay commands.

**Chronicle baseline** · [Results and replay](Hyper-ID4/experiments/chronicle/) · [Compiler SDK](Hyper-ID4/experiments/chronicle/sdk/Compiler.md) · [Factory simulator](Hyper-ID4/experiments/chronicle/sdk/Factory.md) · [Independent billion-clock control](Hyper-ID4/experiments/chronicle/stress/)

Chronicle builds on frozen Continuity with checked mathematical descriptions of ID4 programs, exact clock decoding, scheduled communication, branching history and an interactive parcel sorter. The existing chips remain in their original directories.

**Hyper-ID4 v3.8** · [Implementation](Hyper-ID4/layer4/) · [Proofs, measurements and replay](Hyper-ID4/experiments/v3.8/) · [Frozen v3.7](https://github.com/nampara-ai/chip/tree/fb72cf6ec830f4bfdc2bc706c31976e054eec779/Hyper-ID4) · [Frozen v3.6](https://github.com/nampara-ai/chip/tree/8cc4a73431d510ac86a4a8d9ff13f079e522d036/Hyper-ID4) · [Frozen v3.5](https://github.com/nampara-ai/chip/tree/cd58ffbe3cddf1823806f69948eed3bc0cc471c9/Hyper-ID4) · [Frozen v3.3](https://github.com/nampara-ai/chip/tree/ad2af97f830b40411d1b01784ee03451d6c10c92/Hyper-ID4) · [Published v3.2](https://github.com/nampara-ai/chip/tree/56cd0d320c10e3e0d09d50045c81a37996e36516/Hyper-ID4)

This branch derives variable clock costs from the ROM. Hyper-ID4 v3.8 groups periodic states into low-dimensional blocks, computes their charges with integer transforms and reuses the generated packed query engine. Its planner uses graph structure, estimated setup work and expected demand. See the [study](Hyper-ID4/experiments/v3.8/) and the [query guide](Hyper-ID4/sdk/Exact.md). Measure native execution with `--jit-only --no-skip` and exact-state latency with `--exact`.

Two four-bit processors share one instruction set. Each directory contains a complete build, SDK, component catalog, examples and checks. A ROM you write for one runs on both.

| | [ID4-3G](ID4-3G/) | [Hyper-ID4 v3.8](Hyper-ID4/) |
|---|---|---|
| What it models | 2,626 ideal MOSFETs and their connections | Program counter, registers, flags and RAM at instruction boundaries |
| What you can measure | Voltage, current, charge, energy and settling at a simulated 3 GHz | Guest cycles per second, verified execution, native compilation and state reuse |
| Open offline | [Virtual Chip 7](ID4-3G/Virtual-Chip-7.html) | [ROM workbench](Hyper-ID4/Hyper-ID4.html) |
| Start building | [Field guide](ID4-3G/sdk/README.md) · [SDK ZIP](ID4-3G/Virtual-Chip-7-SDK.zip) | [Field guide](Hyper-ID4/sdk/README.md) · [SDK ZIP](Hyper-ID4/Hyper-ID4-SDK.zip) |
| Find a component | [Parts](ID4-3G/sdk/Parts.md) · [JSON](ID4-3G/sdk/catalog.json) | [Parts](Hyper-ID4/sdk/Parts.md) · [JSON](Hyper-ID4/sdk/catalog.json) |

Download either HTML file and open it locally. Each instrument runs offline. The Hyper-ID4 browser workbench single-steps the instruction set. Use the native build for performance measurements.

## Run the same program on both chips

From the repository root on Linux with GCC, OpenMP, GNU Make and Python 3.11 or newer, build both processors and assemble a three-byte ROM.

```sh
make -C ID4-3G id4
make -C Hyper-ID4
(cd Hyper-ID4 && python3 -B -m sdk assemble examples/add.asm -o build/add.rom)
ID4-3G/build/cpu_mna --rom Hyper-ID4/build/add.rom --cycles 3 --summary-only
Hyper-ID4/build/hyper_cpu --rom Hyper-ID4/build/add.rom --cycles 3 --no-skip
```

The bytes `97 A4 11` load seven, copy it to R1 and add it to R0. After three cycles both chips reach PC 3, packed registers `0x007E`, flags `0xC` and zero RAM. Negative and signed overflow are set. The electrical solver also reports the behavior of the circuit during those instructions.

## Check a processor

Run `make -C ID4-3G sdk-check` or `make -C Hyper-ID4 sdk-check` for a catalog check. Both directories support `make sdk-test`, `make sdk-full` and `make sdk-package`. See each field guide for the dependencies and coverage of its longer checks.

[Repository license](LICENSE)
