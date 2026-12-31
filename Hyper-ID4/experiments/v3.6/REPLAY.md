# Reproduce the experiment

Start in the Git directory `Hyper-ID4`. In the separate distribution, first unpack the embedded SDK alongside the experiments. The package includes the archived experiment dependencies and a Git bundle. Use the Git branch for fresh two-version measurements. Use a new scratch directory for every run. Keep the signedness of `uint64_t` budgets and all digits of the decimal JSON integers.

The recorded platform used Linux x86-64, one pinned logical CPU for timings, GCC 14.2.0 with OpenMP, GNU Make, binutils, CPython 3.12, libz3.so.4, ASan and UBSan. The extended hardware checks also use the bundled ID4-3G source. Node.js runs the offline workbench checks. Keep assertions enabled. An optional real browser check uses Playwright and an executable selected by HYPER_ID4_BROWSER. Runtime code generation requires GCC on PATH and temporary files that support executable mappings.

## Validate the evidence without rerunning benchmarks

```sh
set -eu
export OMP_NUM_THREADS=1
X=experiments/v3.6
D=$(mktemp -d)
(cd "$X" && sha256sum --quiet -c SHA256SUMS)
python3 -B "$X/freeze.py"
python3 -B "$X/receipts.py"
python3 -B "$X/coverage.py" "$X/results"
python3 -B "$X/review.py" "$X/results"
python3 -B "$X/review.py" "$X/results/confirm"
python3 -B "$X/transfer.py" --replay
python3 -B "$X/scorecard.py" "$X/results" "$D/study.html"
python3 -B -m benchmarks.compare --verify "$X/results/sdk-control.json"
```

The replay rebuilds an independent histogram reference by enumerating 2³² updates. The report reads all native and exact samples, validates the paired order, timer brackets, CPU, batch sizes, budget digests, expected outputs and accounting, then injects faulty records in memory. The timer and empty-call control have separate roles. The inner CLOCK_MONOTONIC_RAW interval must fit within the outer raw timestamps. A second clock checks ordering. The empty call measures the batch and initialization floor. No timing ratio determines pass or fail.

The replay checks the archived measurements for internal consistency. Deliberate coherent falsification of a complete dataset remains outside these tests. Independent reruns provide stronger evidence. On the original toolchain, `python3 -B "$X/freeze.py" --binary` also checks the exact host executable hash. A different CPU or toolchain may produce different object bytes. With the Git history available, add `--git` to receipts.py to recompute the parent file digests from the original tree.

## Build and run the validation suites

```sh
make -s -j2 all
make -s sdk-test
make -s stress
make -s anchors codegen orbit every-round sanitizers
export ASAN_OPTIONS=detect_leaks=0:halt_on_error=1
sh experiments/v3.5/recheck.sh
sh "$X/linear.sh"
python3 -B experiments/v3.5/proof.py
python3 -B "$X/inverse_proof.py"
python3 -B "$X/inverse.py"
python3 -B "$X/controller.py"
python3 -B "$X/stride.py"
python3 -B "$X/predictions.py"
python3 -B "$X/cascade_validation.py"
for i in 0 1 2; do sh "$X/carry.sh" --shard "$i" 3; done
```

The carry shards cover all 182 regular layouts. The [adapter](legacy.py) preserves the v3.5 source and changes two eligibility checks at runtime. The nonlinear witness must select a cascade and account for exactly 4,095 summarized rounds. The malformed packed variants still have to fail packed recognition. A separate assertion records which variants now have any analytical credit, including ordinary controller solutions. Every archived state, split, guard and large-budget assertion still runs. Each shard repeats the same instruction calibration. Count it once when describing distinct test coverage.

The numerical mutation drivers compile altered code in temporary directories. Review the actual wrong results and charged clocks in their logs. The controller harness checks every edge under an independently decoded ISA. Other proof scripts test signed overflow, dispatch, cost inversion, word reconstruction and the precision of 128-bit calculations. The three v3.5 named engines in archived comparison reports are historical context. The v3.6 comparison uses the immediate parent as its control.

## Holdouts

The seed file records a digest of the freeze manifest. Recreate the independent bytes in a scratch folder first. The two targeted generators record program order as well as values. All three sets remain separate from the compiler. The diagnostic explains missed opportunities using post-exposure probes.

```sh
cp "$X/blind.py" "$X/seeds.json" "$D/"
python3 -B "$D/blind.py"
cmp "$D/blind.json" "$X/blind.json"
python3 -B "$X/challenge.py" > "$D/challenge.json"
cmp "$D/challenge.json" "$X/challenge.json"
python3 -B "$X/stride_generate.py"
python3 -B "$X/stride_challenge.py"
python3 -B "$X/blind_review.py"
mkdir "$D/arena"
python3 -B "$X/arena.py" "$D/arena/blind.jsonl" release blind --workers 2
python3 -B "$X/arena.py" "$D/arena/challenge.jsonl" release challenge
python3 -B "$X/arena.py" "$D/arena/known-stride.jsonl" release known stride_roms --workers 3
python3 -B "$X/arena.py" "$D/arena/audit.jsonl" audit blind challenge stride_roms known --workers 2
python3 -B "$X/arena.py" "$D/arena/sanitize.jsonl" sanitize blind challenge stride_roms known --workers 3
python3 -B "$X/coverage.py" "$D/arena"
```

For every image each engine receives the same start and budget. Compare the complete state with a second instruction decoder using signed-range overflow tests. Compare again after partitioning the request into three pieces. Include zero-length calls, every PC crossed with every flag value, random RAM and registers, near-reachable state mutations, 4,097 consecutive reset stops, longer stops and a final budget of 1,000,003 clocks. Exact counters must reset each time. In the instrumented runs each call also balances plain instructions, fixed and dynamic compiled clocks, and exact credit. Edge clocks are a subset of the credit.

The test laboratory separately searches for a complete repeated architectural state within 131,072 clocks. A hash selects a candidate. All fields must match before reducing a budget by the measured period. On well-covered programs with such a reference, check 128 huge requests and their splits per image. On every well-covered image also check 36 distant stops by comparing a scalar suffix and an independent split position. These last identities test consistency. They can miss a shared error in two distant prefixes. The independent counter, stride and cascade oracles and full-state orbit reductions address different subsets of this risk.

## Repeat the measurements

Choose a permitted CPU and keep other compute tasks off the host until both timed phases finish. The original run used CPU 3. The scratch paths in these commands refer to a checkout with the parent commit present. The parent worktree can also be a clean unpacking of the matching release.

```sh
CPU=3
git worktree add --detach "$D/base" cd58ffbe3cddf1823806f69948eed3bc0cc471c9
OLD="$D/base/Hyper-ID4"
make -s -C "$OLD" build/hyper_cpu
mkdir "$D/measure"
python3 -B experiments/v3.5/reference.py "$OLD" > "$D/measure/scalar.jsonl"
python3 -B "$X/collect.py" "$OLD" "$D/modules" "$D/measure"
python3 -B "$X/circuit.py" "$D/modules" "$D/circuit" 3 --simulate > "$D/circuit.jsonl"
python3 -B "$X/transfer.py" --prepare --cpu "$CPU" --work "$D/transfer"
python3 -B "$X/race.py" "$D/modules" "$D/measure" --cpu "$CPU"
python3 -B "$X/transfer.py" --time --cpu "$CPU" --work "$D/transfer" --output "$D/measure/transfer.json"
mkdir "$D/measure/confirm"
cp "$D/measure/scalar.jsonl" "$D/measure/modules.jsonl" "$D/measure/confirm/"
python3 -B "$X/race.py" "$D/modules" "$D/measure/confirm" --cpu "$CPU"
python3 -B "$X/review.py" "$D/measure"
python3 -B "$X/review.py" "$D/measure/confirm"
python3 -B "$X/transfer.py" --replay --output "$D/measure/transfer.json"
```

The collector captures the production compiler's generated source and original shared object, extracts the text section, compiles a separate instrumented module and compares the result. The harness checks all four file hashes before timing, invokes the uninstrumented function directly from a C loop, records each result and compares the complete returned buffer. Exact counters are read in separate calibration calls. Collecting modules changes cold process timings, so the primary cold measurements use three fresh processes per program and mode without the capture wrapper. The older v3.1 comparison in `sdk-control.json` ran under concurrent correctness tests. It is a supplementary regression check. Generate a fresh one with `python3 -B -m benchmarks.compare --cpu "$CPU" --output "$D/control.json"`.

All reproduction commands assume a trusted local toolchain. The test suite uses temporary shared libraries from the same sources. The compiler record pins project inputs and reports build hashes. Neither a host compiler proof nor a trusted timestamping service is part of this study.
