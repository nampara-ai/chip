# Exploratory transfer benchmark

The compiler and the 48 [held-out programs](blind.json) were fixed before this benchmark was designed. We had already seen the recognition results. Treat this as a follow-up measurement on that same set. The independent evidence for first exposure is in the original [generation protocol](Blind.md). Related programs share generators. These data describe the corpus, with no population-level estimate.

## Reproduce

Work in `Hyper-ID4` with the frozen source described by [FROZEN.json](FROZEN.json), GCC, binutils, Linux and Python 3.10 or newer. Use any permitted core for preparation. Choose an idle permitted core for timing. Run preparation and timing on the same host. Run `make build/hyper_cpu` first. The source manifest is mandatory. Preparation records the actual executable digest and requires the same executable across the corpus. Supply `--binary` to require the original host build digest as well. Reanalysis and replay apply this optional comparison to the recorded digest. Reanalysis and scalar replay work independently of the cached shared objects.

```sh
python3 -B experiments/v3.6/transfer.py --prepare --cpu 7
python3 -B experiments/v3.6/transfer.py --time --cpu 3
python3 -B experiments/v3.6/transfer.py --analyze
python3 -B experiments/v3.6/transfer.py --replay --cpu 7
```

`--work PATH` selects the preparation cache for the first two commands. The default is `../../lab36/transfer` relative to the product directory. Choose a fresh cache for a new build. Completed rows can be reused after validating the saved identities. Timing writes `experiments/v3.6/results/transfer.json` using exclusive creation. Supply `--output PATH` to select another result for timing, reanalysis or replay. The analysis commands print per-image JSON lines to standard output and descriptive family summaries to standard error.

## Instruments

[transfer_capture.py](transfer_capture.py) uses the same module capture as the primary study. Every image runs through the CLI once with `--jit-only --no-skip` and once with `--exact` at ten million guest clocks from reset. The wrapper saves the actual generated C and loaded release object. It also compiles an instrumented copy with `ID4_AUDIT`. The cache includes source, code-section, release-object and audit-object hashes. Preparation checks the source manifest, executable consistency and the raw CLI record against the SDK contract. It retains the compilation, preflight and single-call clocks in the CLI record as contextual data.

[transfer_ref.c](transfer_ref.c) imports the separate unpacked v3.5 decoder. Its calibration checks 1,048,576 operand, instruction and flag cases against the host ISA and challenges equality with each architectural bit. [transfer_oracle.py](transfer_oracle.py) compiles this isolated driver with whole-program elimination of unused harness routines. For each program it walks 10,000,007 scalar instructions from reset and records PC, registers, flags and RAM at offsets −7, −1, 0, +1 and +7 from 10,000,000. Five stops share the intervening scalar history.

[transfer.py](transfer.py) compares the two release callbacks and both instrumented callbacks at every one of the 240 stops. Each `debits` row is ordered as ordinary instructions, fixed-region cycles, dynamic-region cycles, exact cycles, exact rounds, individual edge rounds and individual edge cycles. The first four entries must sum to the requested clocks. Native has zero exact credit. Each analytical count must have a consistent positive clock charge. Edge work is included in exact totals. Analytical counters in release and audit objects must agree and the center stop must match the CLI. These redundancy checks expose instrumentation and accounting discrepancies. They share the compiler's decision about which traversals receive analytical credit. The final states have an independent scalar reference.

## Timed calls

Each program receives one warm-up and five retained samples of native, exact and empty-call control. The order rotates by image and sample. Nominal request offsets in execution order are 0 for warm-up, then −7, +1, 0, −1 and +7. The timing callback begins at reset for each request. All programs stay in file order, including short cycles and failed recognition.

The native sample is one call. For the exact and empty-control samples we use 250 requests when ordinary work is at most 65,536 clocks at each of the five stops. This batching rule depends on the previously validated debit, with no host timing cutoff. A batch cycles through the sorted five stops fifty times beginning at that sample's nominal offset. Other programs use one call per sample. The empty callback copies the requested budget into the RAM field. It shares the timer, reset and output buffers. Empty controls are recorded separately, with no subtraction. Single-call controls can approach timer resolution.

The primary study's [C timer](../v3.5/timer.c) measures the loop with `CLOCK_MONOTONIC_RAW` and records CPU before and after. The Python caller brackets that interval with readings from the same clock. Digest and state comparisons happen outside it. Every timed output is compared byte-for-byte against the reference or the specified control. The last exact call's four counters must agree with preparation. Timings exclude compilation, object loading and the CLI preflight. Raw records preserve warm-ups, all samples, both clock brackets and callback counts.

Reanalysis requires the planned image order, both modes, the complete rotating schedule, positive nested intervals, CPU affinity, exact counters and state digests. Replay additionally rebuilds the independent scalar driver and checks every saved state. The reported native rate is the median of guest clocks divided by elapsed nanoseconds, in billions of guest clocks per second. The exact and control columns report median elapsed nanoseconds per query. Exact latency measures the requested endpoint under that policy, including any ordinary fallback. Native and exact results use separate units. No threshold determines success from timing.
