# Reproducing the execution and query measurements

The experiment compares the published v3.6 release at `8cc4a73431d510ac86a4a8d9ff13f079e522d036` with the v3.7 compiler freeze. Every run starts at reset. The processor sees the archived byte images. Program names, expected plans, known periods and reference formulas reside in the laboratory. A discrepancy in state or accounting fails the experiment. Speed has no pass threshold.

## Recorded data

The directory `race_results` contains the host record, a machine-readable summary, a text report and gzip-compressed JSON lines. Retain 64-bit integers when reading these files.

* `captures` records all sixteen fresh v3.6 scalar endpoints, the production source, text section and shared object fingerprints, and separately compiled audit results for all 64 program/version/mode combinations. Module collection may run concurrently. Exclude all capture timings from performance analysis.
* `setup` records one call at one million clocks before building the stream index and a subsequent one-billion-clock call on the same loaded module. It includes process RSS sampled around each call from Linux smaps_rollup, exact charges, index bytes and the internal build timer. RSS changes can include unrelated touched pages. The ELF section sizes in the capture include any static index storage, with zero-initialized data in BSS. Avoid adding index bytes to the BSS total.
* `calibration` records digests of budget vectors, predicted full states, exact rounds, exact clocks, edge rounds and clocks, phase probes and history inspection counts. Every budget passes separate direct calls through both the production and instrumented modules. The audit separately charges ordinary instructions and both kinds of compiled return. Each call must spend precisely its requested budget. A zero-budget check follows every batch. All warm exact runs use prebuilt indexes.
* `native0` and `native1` hold two passes through the paired no-skip control. `exact0` and `exact1` record the independent query latency passes. `matched0` and `matched1` compare v3.6 ordinary fallback and v3.7 exact mode at identical one-billion-clock requests on the three new targets. Both passes use the same process, CPU, code and requests.
* `cold` holds three alternating fresh-process rounds per program, mode and version. Each starts a new CLI without capture wrappers. Time includes process launch and exit. Internal compile time includes module loading. Verification performs the standard entry checks. JIT time includes any lazy index construction during the requested call. Index build time is a subset of that call. File-system and CPU caches can remain warm.

## Measurements

A single logical CPU and OMP_NUM_THREADS=1 apply throughout timed execution. Production modules from `--jit-only --no-skip` execute five billion guest clocks on lfsr32 and one billion on each other ROM. Warm runs enter the generated function directly. Every call resets all fields. Each program gets a warmup followed by six measured version pairs with alternating order. The report gives medians in billions of guest clocks per wall second, and paired ratios with minimum and maximum observed values. The geometric mean uses sixteen per-program medians. Source, text, module and audit hashes must match between native versions on the same toolchain.

For exact mode each of five ceilings uses a deterministic batch of 1,024 budgets. The first reaches the ceiling. The remaining 1,023 are uniform integer draws over its upper half, seeded by the ceiling. Retain one warmup and eleven timed samples. Eligible versions alternate order. A matched empty function records the cost floor. The per-call numbers include the entire timed overhead. Each reported sample is a batch average, so the ranges describe run-to-run variation of averages. They supply no individual worst-case latency bound. The small ceiling on the three new programs takes the ordinary path. The million-clock pre-index query counts its forward scan as edge work. A warm query at the same budget can have substantially less edge work.

The v3.6 exact controls on these three programs have zero analytical credit. They run only at the fixed matched budget, avoiding impractical ordinary executions up to UINT64_MAX. The matched series uses single-call raw intervals. Short call measurements are more sensitive to clock overhead than the 1,024-call benchmark. An estimated break-even count adds the first process cost to repeat-call medians. For a measured cold difference D and positive repeat-call saving S, the estimated count is max(1, 1 + ceil(D/S)). These counts assume the same one-billion-clock request is served repeatedly within one process. They are model estimates.

## Verification

The C batch timer reads CLOCK_MONOTONIC_RAW around the resets and calls. Python samples the same clock outside both reads, records a separate monotonic interval and thread CPU time, and retains every raw measurement. Replay checks strict ordering, CPU placement, bracket containment, schedule, call counts and elapsed-time arithmetic. Every timed call writes all architectural fields into an output array. The entire array must equal the independently predicted states before a record is emitted. The record includes the observed buffer digest or the single output, and the final call's telemetry for real exact queries. The per-request telemetry check occurs outside the timing bracket during calibration.

The thirteen earlier workload predictions use the v3.6 reference and the v3.5 arithmetic and affine checkers. The three new predictions use oracle.py, which constructs its own reverse orbit with a different sampling stride. The cost of reconstruction is checked by walking the reference word backward until every conditional input refreshes. Every measured one-billion or five-billion endpoint also matches the fresh scalar control. The independent references and their assumptions have finite scope. Replay can detect common damaged records. Coordinated replacement of all source and evidence, correctness of the host compiler and physical hardware behavior remain outside its guarantees.

## Commands

Use Linux x86-64, Python 3.12, GCC with OpenMP and GNU binutils. Run these commands from Hyper-ID4 in a checkout with the v3.6 history available. The first group replays the saved record, regenerates all mathematical predictions and tests the checker against deliberate alterations. The output includes both warm passes. The independent reference orbit takes time to construct on first use. Use a new temporary directory to force reconstruction.

```sh
set -eu
export OMP_NUM_THREADS=1
X=experiments/v3.7
D=$(mktemp -d)
python3 -B "$X/race_review.py" "$X/race_results" "$D/oracle" --official --save "$D/summary.json" > "$D/timing.txt"
cmp "$X/race_results/timing.txt" "$D/timing.txt"
cmp "$X/race_results/summary.json" "$D/summary.json"
```

For a new physical run, choose an allowed logical CPU and leave the host free of competing compute jobs during race.py. A different host can generate different binary fingerprints. The `--official` flag requires the recorded release executable hashes and is omitted for fresh toolchains.

```sh
CPU=3
git worktree add --detach "$D/base" 8cc4a73431d510ac86a4a8d9ff13f079e522d036
OLD="$D/base/Hyper-ID4"
make -s -C "$OLD" build/hyper_cpu
make -s build/hyper_cpu
python3 -B "$X/race_collect.py" 3.6 "$OLD" "$D/modules" --workers 4
python3 -B "$X/race_collect.py" 3.7 . "$D/modules" --workers 4
python3 -B "$X/race.py" "$OLD" "$D/modules" "$D/oracle" "$D/fresh" --cpu "$CPU"
python3 -B "$X/race_review.py" "$D/fresh" "$D/oracle" --modules "$D/modules" --save "$D/fresh/summary.json" > "$D/fresh/timing.txt"
```
