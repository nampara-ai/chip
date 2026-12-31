# Hyper-ID4 v3.3 compiler experiment

[Offline results](Benchmarks.html) · [Raw samples](results/comparison.jsonl) · [Counters](results/audit.json) · [Period budgets](results/periods.json)

This package applies to the [v3.2 SDK at 56cd0d3](https://github.com/nampara-ai/chip/raw/56cd0d320c10e3e0d09d50045c81a37996e36516/Hyper-ID4/Hyper-ID4-SDK.zip). The patch includes the earlier single-exit work. Use the original SDK archive as input. Keep the checkout on main intact. The experimental build retains the public ABI, version string, archived v3.2 benchmarks and six built-in ROMs. Its compiler source hashes in `diagnostic/final-sha256.txt` identify this exact trial. The eight new ROMs live in this test kit.

## Results

**Every variable-path program ran faster in both modes.** Across the 12 variable workloads the geometric mean of per-ROM warm speedups was 4.31× for native JIT and 4.44× for strict Hyper. Every one of the 240 warm trial samples on those programs cleared three billion guest cycles per second. The minimum was 3.672 on counter12. The seven-carry program improved from 1.443 to 24.308 in native JIT. The bounded inner loop improved from 1.359 to 18.143.

The two final holdouts give the strongest independent evidence. Native JIT on the timer improved from 1.847 to 11.082. The actuator improved from 2.414 to 6.066. The timing runs on every program used the same byte sequence for both builds.

**Compilation matters.** Across the 24 cold native samples on variable workloads the trial ranged from 1.705 to 2.903, including compilation. Median JIT compile time for those samples rose from 313 to 330 ms. Short, one-off runs have a different performance profile from long-running code.

**Fixed LFSR32.** In the main comparison the warm native median moved from 64.746 to 64.000. The first pass favored v3.2 and the second favored the trial. The compilers emitted identical C and native shared objects, including the machine code section. The [extended control](results/fixed.json) ran 48 native samples of 50 billion instructions, totaling another 2.4 trillion guest cycles with zero skips. The warm medians were 63.772 for v3.2 and 64.239 for the trial (+0.73%). The extended check used four alternating pairs, with five warm observations per process, and checked each state against the mathematical LFSR model. The fixed kernel has no demonstrated speedup.

Every rate below measures billions of guest instructions per wall-clock second on one Linux x86-64 VM. Each guest instruction costs one guest cycle. Host frequency, electrical simulation speed and performance on other machines are separate questions. The last column shows the full range across ten warm trial samples. Gain divides the two warm medians.

| ROM | Mode | Cold v3.2 | Cold trial | Warm v3.2 | Warm trial | Gain | Trial warm range |
|---|---|---:|---:|---:|---:|---:|---:|
| shift8 | jit | 1.595 | 2.824 | 2.946 | 9.549 | 3.24x | 9.283 to 9.926 |
| shift8 | strict | 1.811 | 2.954 | 2.839 | 9.386 | 3.31x | 7.894 to 10.262 |
| ripple32 | jit | 1.026 | 2.118 | 1.443 | 24.308 | 16.85x | 22.651 to 25.324 |
| ripple32 | strict | 0.917 | 2.168 | 1.506 | 24.023 | 15.95x | 21.181 to 25.610 |
| classify32 | jit | 0.915 | 1.857 | 1.391 | 7.499 | 5.39x | 6.893 to 8.100 |
| classify32 | strict | 0.933 | 1.823 | 1.338 | 7.654 | 5.72x | 7.124 to 8.160 |
| scan32 | jit | 0.889 | 1.882 | 1.359 | 18.143 | 13.35x | 13.721 to 20.196 |
| scan32 | strict | 0.943 | 2.121 | 1.387 | 21.478 | 15.49x | 16.107 to 22.643 |
| hist32 | jit | 1.174 | 1.831 | 2.097 | 7.467 | 3.56x | 7.121 to 8.566 |
| hist32 | strict | 1.166 | 1.773 | 2.035 | 7.840 | 3.85x | 6.561 to 8.130 |
| fork16 | jit | 1.895 | 2.267 | 2.861 | 4.874 | 1.70x | 4.363 to 5.108 |
| fork16 | strict | 1.812 | 2.242 | 2.731 | 4.755 | 1.74x | 4.129 to 5.139 |
| timer | jit | 1.091 | 2.093 | 1.847 | 11.082 | 6.00x | 10.547 to 11.551 |
| timer | strict | 1.133 | 2.184 | 1.801 | 10.633 | 5.90x | 8.499 to 11.604 |
| slew | jit | 1.571 | 2.349 | 2.414 | 6.066 | 2.51x | 5.851 to 6.428 |
| slew | strict | 1.540 | 2.338 | 2.323 | 5.723 | 2.46x | 5.082 to 6.212 |
| counter12 | jit | 1.217 | 2.288 | 1.550 | 4.516 | 2.91x | 3.672 to 4.675 |
| counter12 | strict | 1.196 | 2.428 | 1.397 | 4.371 | 3.13x | 3.860 to 4.756 |
| ram64 | jit | 1.253 | 1.891 | 2.279 | 6.596 | 2.89x | 5.726 to 6.838 |
| ram64 | strict | 1.196 | 1.958 | 2.280 | 6.410 | 2.81x | 6.001 to 6.610 |
| lfsr32 | jit | 11.250 | 12.256 | 64.746 | 64.000 | 0.99x | 51.055 to 66.360 |
| lfsr32 | strict | 11.910 | 10.614 | 64.509 | 64.357 | 1.00x | 58.536 to 70.693 |
| counter32 | jit | 1.363 | 2.353 | 2.273 | 8.138 | 3.58x | 7.611 to 8.512 |
| counter32 | strict | 1.364 | 2.619 | 2.241 | 8.317 | 3.71x | 6.515 to 8.663 |
| mix32 | jit | 1.540 | 2.573 | 2.866 | 10.974 | 3.83x | 9.762 to 11.541 |
| mix32 | strict | 1.487 | 2.508 | 2.812 | 11.047 | 3.93x | 9.611 to 11.668 |

## What changed

The JIT recognizes simple exits and bounded nested control flow in the ROM. It identifies where the arms meet, combines their outputs and computes the cost of the path taken. The compiler can expand an inner loop when the instruction semantics establish a finite bound. It emits word shifts, masks and population counts for suitable bit operations. Small constant tables encode logic within a single iteration. Each new round consumes the preceding state and its own instruction budget.

On arithmetic graphs that become acyclic after cutting the outer return, the compiler emits native integer operations and follows the actual branches. The main loop leaves enough budget for one final full pass. This lets GCC discard flag calculations that the next pass overwrites. The last full pass restores every live output, and ordinary instruction labels handle short tails and guard misses. The build retains the balanced path for fixed-length code.

Planning stops at 32 nested decisions, 1,024 visits during lowering, 2,048 Boolean slots or a maximum trip of 256 instructions. Unsupported graphs can still use the existing execution paths. Open `Hyper-ID4/sdk/Engine.md` after preparation for the design and `Hyper-ID4/sdk/Parts.md` for the regenerated catalog.

## Test design

- AMD EPYC 9V74 VM, Linux x86-64, GCC 14.2.0, logical CPU 3, one OpenMP thread. Timed processes ran sequentially. Each case ran in two orders. One order ran v3.2 first. The second order reversed the pair. CPU affinity controls placement. VM scheduling and clock variation still affect the results.
- Each invocation started at reset and produced one cold and five warm samples. Cold includes JIT compilation. Warm reuses the generated module and starts from reset. Rates use each sample's guest budget divided by its own wall time. The JSON includes process elapsed time separately. Two cold measurements per build and case give a rough estimate of startup cost.
- Native used `--jit-only --no-skip`. Strict Hyper used `--no-skip` with up to 4,352 verified prefix instructions and the remainder charged to native execution. No saved cache was loaded. Cycle, affine and cache skip fields were checked for every sample. The release SDK's own control suite also exercises skipping in separate tests.
- The fixed LFSR ran five billion instructions per sample. The other twelve programs ran one billion each. The two builds, two modes and two passes produced 624 timed samples totaling 816 billion committed guest cycles. The v3.2 scalar interpreter supplied 17 billion instructions of reference execution for the 13 expected end states. PC, registers, flags, RAM and cycle accounting matched every time.
- [Four development ROMs](workloads.md) cover feedback, seven carry decisions, nested classification and an inner loop. Three use the same 32-bit input sequence, so they provide correlated evidence. [Two earlier holdouts](blind.md) exercise addition with a histogram and a register-only fork. [Two fresh holdouts](reserve.md) exercise a decimal timer and an actuator. The five original SDK programs include a balanced feedback loop and four counters. The short-period controls are shift8, fork16, slew and counter12.
- [Eight period checks](results/periods.json) ran the candidate JIT from reset through startup plus one recurring period's cycle budget apiece, totaling 1,294,637,898,156 instructions. The tests compare endpoints. Initial scratch state and transients can prevent full reset-state recurrence. The three long feedback tests compute the last 256 rounds from a separately advanced input stream, checking both extremes of prior output memory. Histogram and timer have analytical endpoints. The short controls use the independent interpreter. The SDK also checks every successive round of the fixed LFSR.
- [Generated-code checks](results/audit.json) compare direct native and instrumented execution against the independent Python CPU. Eight programs, 256 starts each, budgets 0 through 288 and two builds of the generated module give 1,183,744 short comparisons and 36,864 additional split checks. Both modules also ran one billion cycles per program. For each instrumented call the sum of fixed region, dynamic region and plain instruction debits had to equal the requested budget.

## Development history

The first nested compiler passed state checks and performed poorly on the first two held-out programs. In a 100-million-cycle probe, histogram throughput went from 1.286 to 0.939 and fork16 from 1.944 to 0.186. Its bit-level treatment of arithmetic produced too much work. I added the native arithmetic path and moved those two cases into the development set. The later timer and slew programs were opened after freezing the revised compiler. The sample of fresh workloads remains small. The timer has eleven path lengths and a 20,801,897,771-cycle period. Slew repeats every 269 cycles after settling.

The diagnostic directory preserves the rejected compiler patch, both probes and source fingerprints. Its probe files list the v3.2 median and state first, then the experimental median and state. These probes used one cold and three warm runs. Each `*-sha256.txt` file records original build-time paths. To inspect that first compiler, use `prepare.py --first` in a separate fresh extraction. The primary evidence and benchmarks refer to the final patch.

## Reproduce

The [enclosing source tree](../../) already contains the trial compiler. The following steps create a separate pair of trees for comparing the frozen sources. Run them here or unpack the [original replay archive](../Hyper-ID4-v3.3-Nested.zip) outside a Git checkout. The in-repository helper limits Git discovery to the scratch directory so the patches also apply inside this checkout. Both copies reconstruct the same compiler.

Use Linux x86-64, GCC with OpenMP, Git, GNU Make, binutils and Python 3.10 or newer with assertions enabled. The JIT requires a writable temporary filesystem with executable mappings allowed. Run from this directory. The preparation script verifies the SDK archive, creates two private trees, applies the patch to one, rebuilds the catalog and checks both SDKs. It refuses to overwrite existing output trees.

```sh
sha256sum --quiet -c SHA256SUMS
python3 -B prepare.py /path/to/Hyper-ID4-SDK.zip
python3 -B check_evidence.py
```

The evidence check recomputes the comparison, validates the source fingerprints and recorded binary identities, and tests 1,248 deliberately damaged sample groups. This includes a balanced one-cycle skip, wrong final states, incorrect accounting, altered controls and missing samples. It checks consistency of saved data. Re-execute the workloads to generate new measurements.

```sh
PYTHONPATH=Hyper-ID4 python3 -B workloads.py
python3 -B blind.py Hyper-ID4
python3 -B reserve.py Hyper-ID4
make -j2 -C Hyper-ID4 sdk-full
python3 -B oracles.py baseline/Hyper-ID4 fresh-states.json --jobs 3
python3 -B audit.py Hyper-ID4 fresh-states.json fresh-counts.json
python3 -B periods.py Hyper-ID4 fresh-periods.json --jobs 3
python3 -B paired.py baseline/Hyper-ID4 Hyper-ID4 fresh-states.json fresh.jsonl --cpu 3
python3 -B paired.py baseline/Hyper-ID4 Hyper-ID4 fresh-states.json fresh.jsonl --verify
python3 -B fixed.py baseline/Hyper-ID4 Hyper-ID4 fresh-fixed.json --cpu 3
```

Choose an available CPU number for both timing commands. Use fresh filenames for new outputs. The SDK run passed the engine, catalog, physical reference, corruption, differential, sanitizer, and JavaScript checks. The optional Playwright viewport test was skipped because this host lacked a working Chromium executable. The HTML results viewer uses local CSS controls and reads no external resources.

## Independent compiler tests

The [24-ROM harness](gauntlet.md) checked 3,528,960 full states, including 209,408 split calls. The symbolic harness compiled 1,292 graphs and rejected seven. It compared 135,104 one-round outputs and path costs against scalar execution and made 16,896 native guard and fallback checks. Logs include optimized and sanitizer builds. The sanitizer flags cover the host C harness and compiler. The JIT builds its own native shared libraries with its regular flags.

```sh
flags="-std=c17 -O3 -march=native -Wall -Wextra -Wpedantic -Werror -IHyper-ID4"
gcc $flags gauntlet.c Hyper-ID4/layer4/jit_compiler.c -ldl -o gauntlet
gcc $flags symbolic.c -ldl -o symbolic
./gauntlet
./symbolic
san="-std=c17 -O1 -g -fno-omit-frame-pointer -fsanitize=address,undefined -fno-sanitize-recover=all -IHyper-ID4"
gcc $san gauntlet.c Hyper-ID4/layer4/jit_compiler.c -ldl -o gauntlet-san
gcc $san symbolic.c -ldl -o symbolic-san
ASAN_OPTIONS=detect_leaks=0:halt_on_error=1 ./gauntlet-san
ASAN_OPTIONS=detect_leaks=0:halt_on_error=1 ./symbolic-san
```
