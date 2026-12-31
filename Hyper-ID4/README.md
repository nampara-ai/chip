# Hyper-ID4 v3.3 compiler trial

The native compiler here is the frozen v3.3 experiment. The public interface, version marker and archived release measurements remain at v3.2. See [the compiler design](sdk/Engine.md#experimental-v33-paths), [the v3.3 benchmark report](https://github.com/nampara-ai/chip/tree/hyper-id4-v3.3/Hyper-ID4/experiments/v3.3) and [the standalone replay kit](https://github.com/nampara-ai/chip/raw/refs/heads/hyper-id4-v3.3/Hyper-ID4/experiments/Hyper-ID4-v3.3-Nested.zip). The replay kit takes the [original v3.2 SDK](https://github.com/nampara-ai/chip/raw/56cd0d320c10e3e0d09d50045c81a37996e36516/Hyper-ID4/Hyper-ID4-SDK.zip) as input.

[Field guide](sdk/README.md) · [Programming](sdk/Programming.md) · [Engine](sdk/Engine.md) · [Parts](sdk/Parts.md) · [Catalog JSON](sdk/catalog.json) · [Release checks](sdk/Release.md)

Hyper-ID4 is a four-bit virtual processor. Supply a ROM of up to 256 bytes and a cycle budget. The result gives the program counter, four registers, four flags and sixteen RAM cells at exactly that stop. You can assemble a program, trace individual steps, compile it to native code, or compare its state with the bundled electrical reference.

**[Download the trial SDK](https://github.com/nampara-ai/chip/raw/refs/heads/hyper-id4-v3.3/Hyper-ID4/Hyper-ID4-SDK.zip)** or work directly in this directory. The kit includes the C17 processor, a static library build, the Python tools, six ROMs, the test suite and two offline HTML files. The build has no dependency on a sibling checkout.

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

The compiler fuses a balanced loop one iteration at a time. The 32-bit LFSR spends 59 guest instructions per round. Its rate measures simulated instructions per wall second on that program. The trial also compiles bounded variable-length paths and debits the guest instructions executed on each trip. Run `make variable` for four separate no-skip workloads. The [measurement guide](sdk/Release.md) gives the control runs, limitations and complete period checks.

## Check or redistribute the kit

```sh
make sdk-check
make sdk-test
make sdk-package
python3 -B -m tools.sdk --verify build/Hyper-ID4-SDK.zip
```

Use `make sdk-full` for the extended stress suite, native code audit, independent electrical traces, full-period runs and sanitizer checks. The [release guide](sdk/Release.md) lists additional tools, the package inventory and the regeneration order.

[MIT license](LICENSE)
