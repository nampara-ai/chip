# Hyper-ID4 v3.7 · Release and measurement guide

[Field guide](README.md) · [Parts](Parts.md) · [Programming](Programming.md) · [Execution](Engine.md) · [Machine index](catalog.json) · [Exact queries](Exact.md)

The release unit is the complete `Hyper-ID4/` directory. It owns the runtime, the public C headers, the SDK, test programs, reference subset, workload images and v3.1 control. All paths below are relative to that directory. Generated binaries and fresh measurements live under `build/`.

## First checks

Use Linux x86-64, GCC and the matching OpenMP runtime, GNU Make, binutils, coreutils, a POSIX shell and Python 3.10 or newer. The Python tools use the standard library. Enable Python and C assertions. Leave `PYTHONOPTIMIZE` unset. The extended compiler checks need GCC's address and undefined behavior sanitizers. Install Node.js for the automated browser instruction tests. The browser interface itself is a local HTML file.

```sh
sha256sum -c --quiet SHA256SUMS
make -j2
make sdk-check
make sdk-test
make sdk-full
```

Use `make clean` before changing compilers, CPUs or build flags. The native compiler also invokes `gcc` at runtime and loads a temporary shared library. Use a trusted compiler on PATH. The default build uses host instructions. Rebuild on each target host.

| Command | Evidence |
|---|---|
| `make sdk-check` | Regenerated workbench, catalog, component links, instruction map, comment check and content manifest |
| `make sdk-fingerprints` | Recorded ROM bytes, states, cycle accounts, timing summaries and paired comparison |
| `make engine-test` | SIMD transitions, compiled ROMs, guards, partial loops, counter carries, affine regressions, cache recovery and invalid inputs |
| `make sdk-test` | The checks above, the embedding client, component fixtures, Python tools, package checks and offline workbench tests |
| `make stress` | Engine tests plus adversarial jumps, rollback, cache corruption, reuse with different ROMs, 128 seeded programs and verifier runs on one, two and four threads |
| `make anchors` | 2,626-device switch contract, short analog runs, reference ISA, application programs and energy calibration |
| `make codegen` | Emitted C, native and counted shared libraries, disassembly, long stops and eight related ROMs |
| `make orbit` | Continuous native execution through 4,294,967,295 LFSR rounds with 4,096 state comparisons |
| `make every-round` | A second traversal with a full state comparison at every round boundary |
| `make sanitizers` | Host compiler and verifier harnesses, native and portable verifier paths. Generated shared objects keep the ordinary release flags. The compiler harness disables leak detection |
| `make sdk-full` | SDK tests, stress, anchors, generated code, both period traversals and sanitizers |

The long checks can take several minutes. Run timed benchmarks separately on an idle host. A failed command should stop a release. Record the input ROM, starting state, exact stop count, compiler and flags before investigating. The [troubleshooting guide](README.md) and the [execution contracts](Engine.md) identify the responsible path.

## v3.7 measurements

Use `--jit-only --no-skip` for native rate. Use `--exact` for state latency. For the latter, report the budget distribution, analytical coverage, compilation time, query count and wall time per query. Keep this mode out of throughput comparisons. Use the frozen v3.6 branch as the control for the v3.7 development study. The v3.6 study used v3.5. Compare both builds on the same host with the same ROM bytes and startup states. For indexed evaluations report the construction and memory costs, first query and warm repeats separately. Keep unsupported cases in the report and state how much work used the index, individual edge updates and the native tail. The SDK includes the [short regression suite](../tests/test_exact.py) and a [cross-interface check](../tests/check_weighted.c) for the [sixteen published fixtures](../tests/weighted.json). Run `make all && python3 -B -m unittest tests.test_sdk.WeightedTests` for the latter. The [query guide](Exact.md) covers interpretation of clocks and edge work. The development experiment and raw research logs live in the repository separately from this standalone package.

## Measurements

The historical [offline report](../Hyper-ID4-v3.2-Benchmarks.html) and [raw paired records](../results/comparison.json) describe the original v3.2 measurements. On a Xeon Platinum 8573C, GCC 14.2.0, one thread on CPU 3, the warm native JIT median was **59.31 billion guest cycles per second** on LFSR32. The v3.1 control measured 1.064. Hyper with every jump disabled reached 59.60 on v3.2. Run-to-run variation covers the difference between the two v3.2 modes.

A guest cycle is one instruction in the architectural model. Wall throughput depends on the ROM and host. The instruction path can fuse intermediate operations and reconstruct the exact requested boundary. The independent solver in [reference/ID4-3G](../reference/ID4-3G/) samples voltages over its own simulated time. Frequency, current, energy and settling belong to that electrical model. An application that needs a value after every instruction can use the SDK trace API.

### Release measurements

The [release comparison](../results/release-comparison.json) and [variable-path samples](../results/release-variable.jsonl) use the v3.2 release source after the cache correction. Both runs used one thread pinned to CPU 3 on an AMD EPYC 9V74 with GCC 14.2.0. Each cell gives the median of five warm samples in billions of guest cycles per second. Each group also contains a cold sample in the raw records. All 74 timed samples across the two files passed full stop-state and cycle accounting checks with zero skipped cycles.

| Program | Budget per sample | Native JIT | Strict Hyper |
|---|---:|---:|---:|
| LFSR32, v3.1 control | 5,000,000,000 | 1.0069 | 1.1644 |
| LFSR32, v3.2 | 5,000,000,000 | 47.1959 | 53.0775 |
| Counter12, v3.2 | 1,000,000,000 | 1.5526 | 1.5115 |
| RAM64, v3.2 | 1,000,000,000 | 2.0000 | 1.9907 |
| Counter32, v3.2 | 1,000,000,000 | 1.7983 | 1.9860 |
| Mix32, v3.2 | 1,000,000,000 | 2.6970 | 2.7425 |

The two additional cold LFSR32 runs consumed 253,403,070,414 cycles each, including startup. For a future compiler comparison, rerun this release alongside the candidate on the same machine with identical affinity, sample counts and ROM bytes. The four carry programs exercise different branch depths. The LFSR exercises a fixed-cost round. Host scheduling and clock changes can affect even two runs of the same compiled loop.

```sh
python3 -B -m benchmarks.compare --cpu 3 --output build/release-comparison.json
python3 -B -m benchmarks.compare --verify build/release-comparison.json
python3 -B -m benchmarks.bench_realtime --suite variable --cpu 3 --cycles 1000000000 --warm 5 --output build/release-variable.jsonl
python3 -B -m tests.verify_results build/release-variable.jsonl
```

### Direct comparison

```sh
make compare
python3 -B -m benchmarks.compare --verify build/comparison.json
```

The runner uses one OpenMP thread. To pin it, replace `make compare` with `python3 -B -m benchmarks.compare --cpu 3` after building. Choose a CPU permitted by the host. The runner checks the control archive digest before extraction. It checks the shared ISA, the earlier declarations of the JIT interface, ROM bytes, independent LFSR state code, orbit test, predictor, verifier and cache header against that archive. It builds each version in a fresh directory. New records include the v3.7 candidate version and hashes for all 23 build and verification inputs. The verifier checks that all seven exact and stream counters are integer zeros on the v3.7 side. Earlier comparison records use the original 34-key schema. The verifier also accepts the archived v3.2 comparisons. The four five-billion-cycle groups run in this order.

1. v3.1 native JIT
2. v3.7 native JIT
3. v3.7 strict Hyper
4. v3.1 strict Hyper

Each group has one cold run and five warm runs. Every run starts at reset. Cold time includes code generation, compilation and loading. The median excludes the cold sample. A separate process clock includes invocation, input, all samples, output and teardown. Two more cold processes execute one full LFSR period plus the nine setup clocks from reset on v3.7.

For each record, check the requested budget, expected PC, registers, flags and every RAM bit. Require the requested execution mode, empty disk-cache state, zero cycle jumps, zero affine jumps and zero Layer 3 reuse. The total of scalar, committed verifier, native and skipped cycles must equal the requested budget. The host spends additional time on live checks. Those checks do not advance the program. The [negative tests](../tests/test_measurements.py) mutate the comparison, including substituting one skipped cycle for one native cycle while keeping the total balanced.

### Counting fused work

LFSR32 takes nine setup cycles and 59 cycles per round. At five billion cycles the native execution contains 84,745,762 whole rounds, nine setup instructions and 33 tail instructions. In the recorded strict Hyper run the verifier committed 4,131 cycles before handoff. The native code executed 84,745,692 full rounds plus 41 other instructions. Both finish at PC 60 with registers `0x4718`, flags 6 and RAM `0xC8C4727A`.

The direct comparison uses the normal compiler. [The code generation test](../tests/test_codegen.py) separately captures its generated source, calls the ordinary module and recompiles the same source with `ID4_AUDIT`. The latter counts complete rounds, their instruction costs and individual instructions. The test checks the period boundary and all 59 tail lengths after a long run. It exercises substitutions in the ROM, aliased addresses and entry-guard failures. Inspect the [recorded native loop](../results/codegen/native.asm), [counted loop](../results/codegen/counted.asm) and [emitted C](../results/codegen/emitted.c). New output lives in `build/codegen/`. Machine instructions and addresses depend on the compiler.

### Variable execution paths

```sh
make variable
python3 -B -m benchmarks.bench_realtime --suite variable --cycles 300000000 --warm 5 --output build/short.jsonl
python3 -B -m tests.verify_results build/short.jsonl
```

The first command runs the four carry workloads at five billion cycles per sample using only native JIT and strict Hyper. The second command provides a shorter equivalent test. The harness checks full state on every sample and rejects any skipped cycles. This is the control set for future variable-length execution work. Preserve v3.2 as a separate comparison build. Report both cold and warm numbers per workload, including regressions. Keep the LFSR and the two incorrect affine-jump examples in [test_all.py](../tests/test_all.py) as controls when changing the compiler.

### Supplementary suites

```sh
make quick
make bench
python3 -B -m benchmarks.bench_realtime --suite control --cycles 100000000 --warm 3 --output build/control.jsonl
python3 -B -m benchmarks.bench_realtime --suite carry --warm 1 --output build/carry.jsonl
python3 -B -m benchmarks.bench_realtime --workload mix32 --output build/mix.jsonl
python3 -B -m tests.verify_results build/bench.jsonl build/control.jsonl build/carry.jsonl build/mix.jsonl
```

`quick` and `bench` write `build/bench.jsonl`. Move it before repeating if you need both. The main suite keeps its original three workloads. The optional `--workload` selector also accepts the two new programs. Default Hyper can reuse states. Separate these samples from no-skip measurements. The carry suite crosses bit 32 of RAM64 from reset. The control suite includes the short-period Fibonacci test at a very large budget. It measures the benefit of finding and proving repeated states.

## Deriving the six ROM results

[workloads.py](../benchmarks/workloads.py) constructs the ROMs and supplies stop-state functions. [lfsr.py](../benchmarks/lfsr.py) supplies the register recurrence. A period describes the recurring part after startup. Initial values of scratch registers and flags can delay the first complete state recurrence. For the counters, find the greatest completed increment count whose cost fits the budget. Start at that count and resolve the unfinished iteration. All digits and addresses below begin at zero.

| ROM | Image | Guest cycles in one period | What changes |
|---|---:|---:|---|
| [counter12](../roms/counter12.rom) | 11 B | 12,816 | Three working registers, 4,096 counts |
| [counter32](../roms/counter32.rom) | 41 B | 22,906,492,224 | Eight low RAM nibbles |
| [mix32](../roms/mix32.rom) | 49 B | 57,266,230,592 | The same count plus a mixer in RAM[8] |
| [ram64](../roms/ram64.rom) | 81 B | 98,382,635,059,784,275,264 | All 16 RAM nibbles |
| [lfsr32](../roms/lfsr32.rom) | 86 B | 253,403,070,405 | A 32-bit shift register with feedback |
| [fib](../roms/fib.rom) | 8 B | 120 | Fibonacci modulo 16 |

**Register counter.** R3 holds one. R2, R1 and R0 hold the digits from high to low. The time through increment n is `3 + 3n + 2 floor(n/16) + floor(n/256)`. The first three cycles initialize the state. Each carry increases the path length. The regression suite also runs the old broken image. That image alternated between PC 3 and PC 5 starting at cycle 3,743.

**RAM counters.** For w = 8 or 16 nibbles, compute `2 + 5 sum(floor(n / 16^i), i=0..w-2) + 4 floor(n / 16^(w-1))`. Two setup instructions precede the counter. Each digit visit accounts for five instructions, with four at the highest digit. The return jumps bring the PC back to the header. After n increments the low w digits represent n modulo 16 to the power w. A full RAM64 period exceeds the CLI's unsigned 64-bit budget. Seeded tests check carries through every digit, including wrap.

**Mixer.** Before incrementing, apply `x = ((x << 1) XOR (n & 15)) & 15` to RAM[8], where n is the pre-increment count. Add eight instructions per iteration to the eight-digit formula. Only the four most recent low digits can affect x. Its recurring sequence repeats after 16 increments. The 32-bit count supplies the long period. The two 32-bit images match the supplied counter programs byte for byte. [The tests](../tests/test_counters.py) cover every carry depth, full wrap, transient states and long stops.

**Shift register.** The seed is 2. Each round shifts left once at 32 bits and applies XOR mask `0x00400007` if bit 31 was set. The period check confirms a return after P = 4,294,967,295 rounds and excludes each shorter candidate P divided by a prime divisor of P. The factors are 3, 5, 17, 257 and 65,537. The Python test oracle can advance by repeated squaring. The no-skip native control consumes each successive round. Multiply P by 59 and add nine for a run from reset through the first seed return.

**Fibonacci.** The pair repeats every 24 updates modulo 16. Five guest instructions per update yield 120 cycles. Use this positive control for whole-state certificates and persistence.

## Rebuilding the release

1. Edit source, examples and the relevant guide. Keep explanations in the SDK. Run `make roms` after intentional changes to a ROM generator. Check independent test vectors before replacing a published image.
2. Review [the maintained contracts](../tools/parts.py) and the explicit [inventory](../tools/inventory.txt). Only listed inputs ship. Keep the file sorted and free of duplicates. Review every addition, including generated inputs, and update the inventory fingerprint in [tools/sdk.py](../tools/sdk.py) deliberately when membership changes.
3. Run `make sdk-refresh`. It rebuilds the workbench, JSON index, catalog pages and SHA256SUMS. The index derives source locations and signatures from the actual files. Its `source_sha256` covers the inventory. The manifest also covers both generated catalog outputs. The manifest and package omit self-references.
4. Review the source and document diff. The public API fingerprint is checked in [test_catalog.py](../tests/test_catalog.py). It covers the public callable descriptions used for binding, type declarations, option names and instruction encodings. Source line movements do not change the public contract.
5. Run `make sdk-full`, then `make sdk-package`. The packager stages a sorted ZIP under `build/`, fixes entry times and permissions, and reads every member back before replacing its previous output. Verify with `python3 -B -m tools.sdk --verify build/Hyper-ID4-SDK.zip`. An unpacked SDK can rebuild itself.
6. Copy the verified ZIP to `Hyper-ID4-SDK.zip` at this directory's root for the repository distribution, then run `make sdk-verify`. In the repository root run `python3 -I -B .github/check_comments.py` with the entire change staged. Keep both processors' outputs in their respective directories.

### C cache correction

During SDK integration a four-step cross-ROM test exposed a dependency mismatch. Recording a slice for a conditional branch at PC 0 and then one for a NOP at the same address could hide a read of Z or C in the first image. Reusing the slice with that flag set could yield PC 4 instead of PC 5. The release checks the flag-read mask when inserting a slice and when looking it up. A mismatch now forces a miss. [The regression](../tests/test_slices.c) covers both flags, an unchanged NOP hit, the fallback result and successful reuse of a new matching branch trace.

The native CLI gives each run its own live cache. This correction applies to C clients that reuse one cache for several images. It leaves instruction semantics, the JIT, the cache file format and the public ABI unchanged.

### Provenance

The original v3.2 archive has SHA-256 `57879cabb1b3c9abd11b9be246d0bd509cd3342dcae329651adaa1324b64d175`. The original v3.1 archive has SHA-256 `b226087b60df399e46ede06f93ff98b081436f91ad52d33c911f813ff70f2e59`. The [included control](../baseline/Hyper-ID4-v3.1-source.zip) contains the v3.1 build inputs, the shared ROM, orbit test and reference recurrence, with source comments removed. Its digest is pinned in [compare.py](../benchmarks/compare.py). Before applying the C cache correction, both cleaned executables reproduced the corresponding pre-cleanup executable bytes under GCC 14.2.0 on the release host. The original paired record retains the original archive digest and has a separate fixed fingerprint. The two records prefixed `release-` capture the packaged version. Local measurements go to `build/`.

The bundled electrical reference contains the required subset of [ID4-3G at f6e7583](https://github.com/nampara-ai/chip/tree/f6e7583ab19254389d472dbe527a325b91bc5593/ID4-3G) with its own small build target. It runs independently of the version at the repository root. The matching archive had SHA-256 `e7e3e45494b5650a5c3ea8090831065c1025569579fe894bf0bb2edc82aa5f51`. The field guide specifies the boundaries of its ideal electrical model.
