# Hyper-ID4 v3.7

v3.7 builds on [frozen v3.6](https://github.com/nampara-ai/chip/tree/8cc4a73431d510ac86a4a8d9ff13f079e522d036/Hyper-ID4). The [exact query guide](sdk/Exact.md) explains how to evaluate variable-cost linear recurrences, weighted controllers, event cascades, modular-stride accumulators, affine powers and packed counters. The native JIT remains the control. The development tree keeps the study in `experiments/v3.7/` and preserves the earlier `experiments/v3.6/` study alongside the historical v3.2 measurements in `results/`.

[Field guide](sdk/README.md) · [Programming](sdk/Programming.md) · [Engine](sdk/Engine.md) · [Parts](sdk/Parts.md) · [Catalog JSON](sdk/catalog.json) · [Release checks](sdk/Release.md)

Hyper-ID4 is a four-bit virtual processor. Supply a ROM of up to 256 bytes and a cycle budget. The result gives the program counter, four registers, four flags and sixteen RAM cells at exactly that stop. You can assemble a program, trace individual steps, compile it to native code, or compare its state with the bundled electrical reference.

Work directly in this directory or extract the v3.7 SDK. The kit includes the C17 processor, a static library build, the Python tools, six standalone ROMs, sixteen test images, the test suite and two offline HTML files. The build has no dependency on a sibling checkout.

## Run the first three cycles

Open [Hyper-ID4.html](Hyper-ID4.html) locally to inspect a ROM in a browser. Use Linux x86-64, GCC with OpenMP, GNU Make and Python 3.10 or newer for the native build. Keep Python assertions enabled. The JIT uses `gcc` on PATH and a writable `/tmp` where the system allows executable mappings.

```sh
make -j2
python3 -B -m sdk assemble examples/add.asm -o build/add.rom
python3 -B -m sdk trace build/add.rom --cycles 3
python3 -B -m sdk run build/add.rom --cycles 3 --verify
```

The program adds seven to seven. Expect PC 3, packed registers 126, flags 12 and RAM `0000000000000000`. The [programmer guide](sdk/Programming.md) explains how to change the program, branch, and recover assembly from any instruction byte. For a C application, run `make example` and open [embed.c](examples/embed.c).

## Inspect the machine

| Question | Command or reference |
|---|---|
| How is a byte decoded? | `python3 -B -m tools.atlas --opcode E4` |
| What changes on a step? | [Instruction card](sdk/README.md#instruction-card) · [Scalar evaluator](include/id4_state.h) |
| How does the compiler recognize a loop? | `python3 -B -m tools.atlas discover` · [Engine](sdk/Engine.md) |
| Which inputs does a cached transition use? | `python3 -B -m tools.atlas stcache_record_slice_trace` |
| How do I check a ROM? | `python3 -B -m tools.atlas --rom lfsr32` · [Workload oracles](benchmarks/workloads.py) |
| What was timed? | [Release measurements](sdk/Release.md#release-measurements) · [Paired LFSR32](results/release-comparison.json) · [Variable paths](results/release-variable.jsonl) · [Historical report](Hyper-ID4-v3.2-Benchmarks.html) |

## Run a no-skip benchmark

```sh
OMP_NUM_THREADS=1 build/hyper_cpu --rom roms/lfsr32.rom --cycles 5000000000 --jit-only --no-skip --repeat 6
OMP_NUM_THREADS=1 build/hyper_cpu --rom roms/lfsr32.rom --cycles 5000000000 --no-skip --repeat 6
```

Each process starts with a cold compilation. Five warm samples reuse the compiled module and restart the machine from reset. The five-billion-cycle result is PC 60, registers `0x4718`, flags 6 and RAM `00000000c8c4727a`. Check `skipped_cycles` and the three component counts. The bare native CLI enables verified jumps and cache reuse by default. The Python SDK defaults to strict execution.

The compiler fuses a balanced loop one iteration at a time. The 32-bit LFSR spends 59 guest instructions per round. Its rate measures simulated instructions per wall second on that program. The JIT also compiles bounded variable-length paths and debits the guest instructions executed on each trip. Run `make variable` for four separate no-skip workloads. The [measurement guide](sdk/Release.md) gives the control runs, limitations and complete period checks.

## Query a distant state

```sh
build/hyper_cpu --rom roms/ram64.rom --cycles 18446744073709551615 --exact
python3 -B -m sdk run roms/lfsr32.rom --cycles 1000000000000 --mode exact
```

For the RAM64 command, expect PC 3, registers `0x1000`, flags 1 and RAM `3000000000000000`. The evaluator accounts for 18,446,744,073,709,551,612 guest cycles analytically. Three instructions run directly. This interface returns the state at a requested instruction boundary. Unsupported paths execute natively and can take time proportional to the budget. Start with a modest budget and check the analytical count. Use a compiled module for repeated queries.

For an indexed example, see [variable-cost linear recurrences](sdk/Exact.md#variable-cost-linear-recurrences). Retain the module across calls to reuse its stream index. The first long query pays for construction. Report `l4_stream_bytes` and `l4_stream_build_ns` once per module.

Run `python3 -B -m tools.atlas --workload hist32` for a profile from the sixteen-image test collection. The workload collection is part of the laboratory. The compiler receives raw bytes. For each exact query, `skipped_cycles` includes any weighted edge updates. Use `l4_edge_cycles` to identify that subset and `l4_jit_cycles` to count directly executed instructions. Both `eff_ghz` and `speedup_vs_3ghz` stay zero in exact mode.

## Check or redistribute the kit

```sh
make sdk-check
make sdk-test
make sdk-package
python3 -B -m tools.sdk --verify build/Hyper-ID4-SDK.zip
```

Use `make sdk-full` for the extended stress suite, native code audit, independent electrical traces, full-period runs and sanitizer checks. The [release guide](sdk/Release.md) lists additional tools, the package inventory and the regeneration order.

[MIT license](LICENSE)
