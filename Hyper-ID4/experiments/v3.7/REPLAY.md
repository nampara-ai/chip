# Reproduce the v3.7 study

Use the full Hyper-ID4 tree for the experiment. The standalone SDK includes the short tests and public API. Start in `Hyper-ID4/`. The host used Linux x86-64, CPython 3.12.16, GCC 14.2 with OpenMP and ASan/UBSan, GNU Make, GNU binutils, libdl and Node.js. Use a little-endian machine with an executable scratch folder. Keep Python and C assertions enabled. Host compiler output depends on toolchain, paths in diagnostic builds and CPU features. A machine with different native output can check the source seal and replay the published records.

## Verify the release

```sh
set -eu
export OMP_NUM_THREADS=1
X=experiments/v3.7
D=$(mktemp -d)
sha256sum --quiet -c "$X/SHA256SUMS"
python3 -B "$X/freeze.py"
make -s -j2 all
make -s sdk-verify
python3 -B "$X/ledger.py" > "$D/ledger.txt"
cmp "$D/ledger.txt" "$X/results/ledger.txt"
python3 -B "$X/scorecard.py" "$D/Hyper-ID4-v3.7.html"
```

The source seal checks the C build inputs, fixture, protocol and seal tool. The study manifest also covers laboratory scripts, measurements and documentation. The ledger checks the set of 186 unique padded images, release identities, mode consistency, debits, counts and evidence relationships. These are integrity checks. To execute the tests again use the commands below. To check the exact recorded build locally use `python3 -B "$X/freeze.py" --binary`. The branch already has a seal and seeds. Preserve them.

## Recompute the timing and reference checks

See [race.md](race.md) for the capture procedure, paired timing, new runs with a separate v3.6 worktree and measurement assumptions. Use an empty reference cache to rebuild the reverse orbit. This can take a minute or more.

```sh
python3 -B "$X/race_review.py" "$X/race_results" "$D/oracle" --official --save "$D/summary.json" > "$D/timing.txt"
cmp "$X/race_results/timing.txt" "$D/timing.txt"
cmp "$X/race_results/summary.json" "$D/summary.json"
python3 -B "$X/split_review.py" "$D/oracle" > "$D/split_review.txt"
cmp "$X/results/split_review.txt" "$D/split_review.txt"
python3 -B "$X/spacing.py" "$D/oracle" "$X/results/spacing.jsonl" > "$D/spacing.txt"
cmp "$X/results/spacing.txt" "$D/spacing.txt"
```

The official replay checks the recorded executable identities, regenerates the predicted endpoint buffers and accounting and runs 40 timing mutations. The split replay uses reverse orbit prices for all segment boundaries, including the first partial return of a resumed invocation. Nine further mutations target split timing, fields and accounting. The call-order study includes one warmup, eleven measured sequences and an empty batch per sequence. Its replay checks the schedule, prediction digest, debit and timing brackets. The live harness compared each returned buffer before writing the record.

## Rerun the study

```sh
make -s sdk-test
for target in stress codegen every-round orbit sanitizers anchors
do
    make -s "$target"
done
for mode in release audit sanitize
do
    python3 -B "$X/arena.py" "$D/regression-$mode.jsonl" "$mode" known blind challenge stride_roms
    python3 -B "$X/arena.py" "$D/fresh-$mode.jsonl" "$mode" unseen variants
    python3 -B "$X/arena.py" "$D/secondary-$mode.jsonl" "$mode" domain
    for subset in regression fresh secondary
    do
        cmp "$D/$subset-$mode.jsonl" "$X/results/$subset-$mode.jsonl"
    done
done
python3 -B "$X/long_check.py" > "$D/long_check.jsonl"
cmp "$D/long_check.jsonl" "$X/results/long_check.jsonl"
```

Use [the independent checker instructions](oracle.md#reproduction) to rebuild and rerun the three reverse reference modes and twelve injected faults. Sanitizer runs disable leak detection. Browser coverage requires Playwright and a working `HYPER_ID4_BROWSER` path for the optional test. The archived [standalone output](results/tests/standalone.txt) came from an extracted SDK. Its historical benchmark verification reads the saved v3.1 and v3.2 evidence.

After collecting v3.7 modules under `$D/modules` using [race.md](race.md), these commands compare four module variants to circuit and ISA boundaries. Use an empty output folder to generate new physical-model traces with `--simulate`. The older thirteen traces are read from the v3.6 tree. The following live split and call-order experiments use the original binary and timer digests and recorded logical CPU for comparability. Choose a quiet machine and execute them consecutively.

```sh
python3 -B "$X/circuit.py" "$D/modules" "$X/results/circuit" > "$D/circuit.jsonl"
cmp "$D/circuit.jsonl" "$X/results/circuit.jsonl"
mkdir "$D/new-traces"
python3 -B "$X/circuit.py" "$D/modules" "$D/new-traces" --simulate > "$D/new-circuit.jsonl"
python3 -B "$X/split.py" "$D/modules" "$D/oracle" 3 > "$D/new-split.jsonl"
python3 -B "$X/spacing.py" "$D/oracle" "$D/new-spacing.jsonl" "$D/modules" > "$D/new-spacing.txt"
```

Fresh durations vary. The split test resets once for each of twelve trials. Each trial runs sixteen consecutive equal chunks. The first trial is a warmup. The decoded output after every chunk is checked in a preliminary sequence. Timed trials validate the final state and require that the index stays unused. The spacing study was added after seeing the different individual and batch timings. Both supplemental scripts keep the main timing data intact.

## Regenerate programs in a disposable copy

The following commands keep the original tree intact. `domain_verify.py` requires the same release binary hash. The domain study was commissioned after seeing the broad blind outcome. The manual-head diagnostic copies the compiler sources to a temporary directory and instruments rejection sites. It does not grant production credit.

```sh
mkdir "$D/copy"
cp -a . "$D/copy/Hyper-ID4"
(
    cd "$D/copy/Hyper-ID4"
    mkdir "$D/saved"
    for fixture in unseen variants domain
    do
        mv "$X/$fixture.json" "$D/saved/"
        python3 -B "$X/$fixture.py"
        cmp "$X/$fixture.json" "$D/saved/$fixture.json"
    done
    python3 -B "$X/blind_audit.py" > "$D/blind_periods.txt"
    cmp "$D/blind_periods.txt" "$X/results/blind_periods.txt"
    python3 -B "$X/eligibility.py" > "$D/eligibility.jsonl"
    cmp "$D/eligibility.jsonl" "$X/results/eligibility.jsonl"
    mv "$X/results/domain_verify.jsonl" "$D/saved/"
    python3 -B "$X/domain_verify.py"
    cmp "$X/results/domain_verify.jsonl" "$D/saved/domain_verify.jsonl"
)
```

## Read the results

[Protocol](Protocol.md) fixes the primary comparison. [Proof.md](Proof.md) explains admissibility. [Unseen.md](Unseen.md) and [Domain.md](Domain.md) describe the independent generators. [README.md](README.md) reports misses, estimated reuse counts and the observed timing costs. The full release archive includes an offline copy of the scorecard. Its budget selector changes the query distribution. Its pass selector switches between two timing runs on one machine.
