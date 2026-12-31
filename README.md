# chip

**Hyper-ID4 v3.7** · [Implementation](Hyper-ID4/layer4/) · [Proofs, measurements and replay](Hyper-ID4/experiments/v3.7/) · [Frozen v3.6](https://github.com/nampara-ai/chip/tree/8cc4a73431d510ac86a4a8d9ff13f079e522d036/Hyper-ID4) · [Frozen v3.5](https://github.com/nampara-ai/chip/tree/cd58ffbe3cddf1823806f69948eed3bc0cc471c9/Hyper-ID4) · [Frozen v3.3](https://github.com/nampara-ai/chip/tree/ad2af97f830b40411d1b01784ee03451d6c10c92/Hyper-ID4) · [Published v3.2](https://github.com/nampara-ai/chip/tree/56cd0d320c10e3e0d09d50045c81a37996e36516/Hyper-ID4)

This branch adds an indexed exact evaluator for variable-cost linear recurrences. Its compiler derives the recurrence, path costs and history conditions from the ROM. A 32-bit index requires an initial sweep and 8 MiB per loaded module. The [v3.7 study](Hyper-ID4/experiments/v3.7/README.md) covers startup, warm queries, native controls and held-out programs. Read the [query guide](Hyper-ID4/sdk/Exact.md) for state, clock and replay guarantees. Use `--jit-only --no-skip` for native execution and `--exact` for a state query. The latter can evaluate a large number of iterations at once. Report query latency separately from native throughput.

Two four-bit processors share one instruction set. Each directory contains a complete build, SDK, component catalog, examples and checks. A ROM you write for one runs on both.

| | [ID4-3G](ID4-3G/) | [Hyper-ID4 v3.7](Hyper-ID4/) |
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
