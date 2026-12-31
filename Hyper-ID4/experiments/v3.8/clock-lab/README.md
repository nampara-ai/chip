# Hyper-ID4 · Exact return prices without an orbit sweep

This is an independent, post hoc mathematical experiment against [the v3.7 tree](https://github.com/nampara-ai/chip/tree/fb72cf6ec830f4bfdc2bc706c31976e054eec779/Hyper-ID4). It leaves the compiler frozen. The release tree hash is 00982d9b34493de173fcd6ff661df7758dd25091. The original compiler freeze recorded in the manifest is 40bc7cc2ee42a656d1884f6aa08fc7cf0f9b83fb. Use the complete source tree, including experiments. The standalone SDK alone omits the historical checkers. Keep assertions enabled for C and Python.

## Reproduce

For a new checkout, run these commands in the extracted lab folder when the adjacent chip directory is free.

```sh
git clone --branch hyper-id4-v3.7 --single-branch https://github.com/nampara-ai/chip.git ../chip
git -C ../chip checkout --detach fb72cf6ec830f4bfdc2bc706c31976e054eec779
test "$(git -C ../chip rev-parse 'HEAD^{tree}')" = 00982d9b34493de173fcd6ff661df7758dd25091
```

The scripts take the Hyper-ID4 directory and a private scratch path. The examples assume a checkout adjacent to this extracted folder. Change H and CPU for your machine. Use a Linux x86-64 host, little-endian word order for the reference, GCC with OpenMP and ASan/UBSan, CPython 3.12 and GNU Make. Runtime compilation needs GCC in PATH and executable temporary storage. The optional two-component study has its own dependencies and commands in [correlation/README.md](correlation/README.md).

```sh
set -eu
H=$(realpath ../chip/Hyper-ID4)
D=$(mktemp -d)
export OMP_NUM_THREADS=1
CPU=3
sha256sum --quiet -c SHA256SUMS
python3 -B miniature.py > "$D/miniature.json"
cmp "$D/miniature.json" records/miniature.json
for kind in coarse eight
do
    if [ "$kind" = coarse ]; then export PANELS=1; else export PANELS=8; fi
    python3 -B check.py "$H" "$D"
    python3 -B other.py "$H" "$D"
    python3 -B probes.py "$H" "$D"
    for file in ripple32 classify32 scan32 transfer probes
    do
        cmp "$D/$file.json" "records/$kind/$file.json"
    done
    python3 -B analyze.py "records/$kind/timing.json"
done
python3 -B sanitize.py "$H" "$D"
```

The first call to check.py builds a 27,275,120-byte reverse reference by a full traversal. This is an expense of checking the experiment. The proposed builder in blocks.c reads the forward representation from the frozen compiler and has no access to the reference. The test runner checks every segment charge via adjacent prefix totals and every boundary word via the independent reverse clock. It also checks partial clocks, held RAM and flags, interior budgets and the unsigned maximum. All endpoint tuples include the PC, registers, flags, RAM, total complete returns and the time for those returns. The latter two count the mathematical decomposition, including a return that the prototype executes again during materialization. They are unsuitable for reporting executed guest throughput.

Run the optional measurement on a quiet machine after the reverse reference exists. Each process uses CPU affinity and the same CLOCK_MONOTONIC time base as the frozen index builder. The final argument is the logical CPU. All timing records use nanoseconds. analyze.py reports build milliseconds and warm microseconds per invocation.

```sh
for panels in 8 1
do
    PANELS=$panels python3 -B bench.py "$H" "$D" "$CPU"
    cp "$D/timing.json" "$D/trial-$panels.json"
    python3 -B analyze.py "$D/trial-$panels.json"
done
```

## Reading the evidence

* [blocks.c](blocks.c) accepts bytes and examines up to 256 setup instructions, trying the first visit at each PC. The frozen flow and stream checks certify each accepted first-return graph. The lab tries only even projected widths with nonzero seeds, uses the first certificate and stores one model at a time. This is a research harness for the supplied cases. It has no product dispatch, no public threading contract and no general fallback. Prototype timing excludes certificate extraction and compilation on both sides.
* [check.py](check.py) supplies names and bytes solely to the tests. [other.py](other.py) retains all 62 prior test fixtures including rejections. For each admitted ROM, it compares 450 stops against the frozen C ISA. These 450 include all stops through 256 and samples up to 1,000,003. Six programs also have 24 archived independent long-stop comparisons. This corpus has been seen before. Its results provide transfer evidence and diagnostic guidance.
* [probes.py](probes.py) tests 32 extra starting positions per target, edited RAM, register and flag inputs with valid header conditions, and 64 positive budgets per start. Each new projected seed uses a fresh build. The single-call API in this lab is designed for reset. The test-only alternate initializer supports these positive budgets. This check uses metadata from the independent reference to construct the starting state.
* [probes.c](probes.c) injects five independent table or materialization faults. The first moves one boundary by a clock, preserving the total. Next come a corrupted starting word, a damaged 64-return transition, omitted retained history and an incorrect total. The first 43 reset queries on Scan32 missed the fourth fault. A targeted follow-up sets the incoming flags to 15 and the high RAM bits to ones, then tests 128 exact boundaries. Both results are retained. Fault sensitivity is specific to the corruption and stimuli.
* [miniature.py](miniature.py) checks the low-rank identity for all 512 binary 3-by-3 matrices, 8 seeds, 5 block lengths and all 16 positive one-or-two-clock price tables on the low two coordinates. It uses exact integer sums. The toy implementation includes singular maps, transients and the zero seed.
* [bench.py](bench.py) alternates build order and warm batch order. Each of seven trials starts with a fresh JIT module. The baseline uses its own construction counter inside first execution. The prototype timer covers construction including allocation and group tables. Clock brackets are checked separately. One warmup and one measured batch per trial each contain 1,024 reset calls. All returned state arrays are compared against the reference before accepting a sample. Fixed random inputs include one billion, one trillion and the unsigned maximum. Both layouts use an identical vector. The single-state first calls check index activation and correctness. The host and compiler are recorded. Raw samples and hashes are in records. Replays test internal consistency. Independent timings will vary.
* The file records/pilot.txt preserves five completed pairs from an aborted pilot which mixed CLOCK_MONOTONIC and CLOCK_MONOTONIC_RAW intervals. A check on activation size or time containment then failed. The failing row was not captured, so the precise cause remains undetermined. The aligned run of the first one-panel implementation is records/initial-layout.json, with its C source alongside. The two final studies both use the same parameterized source, timed separately. Original trial results are excluded from final medians.
* [sanitize.py](sanitize.py) builds both lab configurations with AddressSanitizer and UndefinedBehaviorSanitizer, including the reference. LeakSanitizer could not inspect threads on this host. The reported runs disable leak detection. Set CHECK_LEAKS=1 on a supporting host. This check bypasses the JIT execution timing controls. [correlation](correlation/README.md) covers a separate method and uses the blind generator equations for forward pricing. Those results cannot establish discovery from machine code.
