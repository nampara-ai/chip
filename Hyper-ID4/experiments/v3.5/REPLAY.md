# Reproduce v3.5

Use the `Hyper-ID4` directory as the working directory. In the standalone package, extract `Hyper-ID4-SDK.zip` at the package root first. This puts the compiler and the experiment files in the same directory tree. To replay the inherited gauntlet, use the Git version or copy the two original harnesses from the frozen checkout as described below.

The recorded host ran Linux x86-64, GCC 14.2.0, glibc 2.41, binutils, OpenMP and Python 3.12.16. Keep Python assertions enabled. Use a writable temporary filesystem permitting executable mappings. The proof script uses the Z3 shared library through its C interface. Its recorded version is 4.13.3.0. The performance scripts use the Linux raw monotonic clock and the little-endian 16-byte State ABI of this machine. The SDK needs GCC at run time. Test a fresh setup with the following commands.

```sh
set -eu
export OMP_NUM_THREADS=1
E=experiments/v3.5
R="$E/results"
make -j2
make sdk-check
python3 -B -m unittest tests.test_exact
build/hyper_cpu --rom roms/ram64.rom --cycles 1000000000 --jit-only --no-skip
build/hyper_cpu --rom roms/ram64.rom --cycles 1000000000 --exact
```

## Verify the archived results

```sh
(cd "$E" && sha256sum --quiet -c SHA256SUMS)
python3 -B "$E/analyze.py" "$R/measure"
python3 -B "$E/analyze.py" "$R/confirm"
python3 -B "$E/combined.py" "$R/measure" "$R/confirm" > build/combined.txt
cmp "$R/combined.txt" build/combined.txt
python3 -B "$E/controls.py" "$R/measure"
python3 -B "$E/controls.py" "$R/confirm"
python3 -B -m benchmarks.compare --verify "$R/legacy.json"
python3 -B "$E/anchors.py" --replay "$R/anchors" > build/anchor-replay.jsonl
```

The archive manifest pins the inputs and outputs. The scripts additionally test record ordering and completeness, CPU placement, clock monotonicity, elapsed time, mode, cycle costs, full states, accounting and deterministic query digests. They regenerate oracle values and all summarized rates. Independently generating a new run addresses errors in the original collection environment. The raw clock and Python performance clock can share a physical clock source. The outer checks catch inconsistent readings. A coordinated change to both clocks requires an independent timing reference to detect.

## Correctness and numerical checks

```sh
make -j2 sdk-full
python3 -B "$E/proof.py" --emit build/obligations
python3 -B "$E/anchors.py" build/fresh-circuit > build/fresh-circuit.jsonl
```

Use a fresh output path for generated traces and queries. The full SDK target combines `sdk-test`, `stress`, `anchors`, `codegen`, `orbit`, `every-round` and `sanitizers`. The recorded run executed the first separately and the remaining six together. The optional browser test requires Playwright and a working Chromium executable specified by HYPER_ID4_BROWSER. The packaged test logs give the actual coverage.

[Checks.md](Checks.md) gives the exact carry harness build, audit wrapper, mutation controls and sharding instructions. [Linear.md](Linear.md) gives the affine harness, checks and mutation script. [Proof.md](Proof.md) details solver premises and limitations. [Anchors.md](Anchors.md) lists the simulated circuit inputs and replay procedure. To run the original v3.3 symbolic and gauntlet tests against both entry points, run `sh experiments/v3.5/recheck.sh`. The native source remains unchanged. The second variant changes the compile call to `jit_compile_exact`. Each variant has a release run and a host sanitizer run.

## Fresh benchmark

Set FROZEN to the Hyper-ID4 directory from [commit ad2af97](https://github.com/nampara-ai/chip/tree/ad2af97f830b40411d1b01784ee03451d6c10c92/Hyper-ID4). The source archive from the supplied v3.45 is optional for a two-version run. For the three-version campaign, point CONTROL at the supplied v3.45 directory containing its Makefile. The comparison reads the program bytes in [roms.json](roms.json). It runs the v3.3 scalar interpreter from reset for every program. For an independent build from a local repository containing the frozen commit, use a fresh Git worktree.

```sh
git worktree add --detach /tmp/id4-frozen ad2af97f830b40411d1b01784ee03451d6c10c92
FROZEN=/tmp/id4-frozen/Hyper-ID4
make -C "$FROZEN" build/hyper_cpu
if [ ! -f experiments/v3.3/gauntlet.c ]; then
    mkdir -p experiments/v3.3
    cp "$FROZEN/experiments/v3.3/gauntlet.c" "$FROZEN/experiments/v3.3/symbolic.c" experiments/v3.3/
fi
sh "$E/recheck.sh"
```

Choose a permitted logical CPU. Keep other substantial workloads idle for timing. The recorded campaign used CPU 3. The preparation stage instruments the compiler by wrapping GCC to copy each emitted source and shared object. The same source is recompiled with audit counters for a separate full-budget run. This copying affects preparation timings. Use the clean CLI runs in `cold.jsonl` for compilation and whole-process times. The two timed campaigns reuse exactly the same modules.

```sh
CPU=3
D=$(mktemp -d)
mkdir "$D/measure" "$D/confirm"
python3 -B "$E/reference.py" "$FROZEN" > "$D/measure/scalar.jsonl"
set -- "$D/modules" "$D/measure/modules.jsonl" "$FROZEN"
if [ -n "${CONTROL:-}" ]; then
    make -C "$CONTROL" build/hyper_cpu
    set -- "$@" --control "$CONTROL"
fi
python3 -B "$E/prepare.py" "$@"
cp "$D/measure/modules.jsonl" "$D/measure/scalar.jsonl" "$D/confirm/"
for campaign in measure confirm; do
    P="$D/$campaign"
    set -- "$D/modules" "$P" --cpu "$CPU"
    if [ "$campaign" = measure ]; then set -- "$@" --replicate-first; fi
    python3 -B "$E/measure.py" "$@"
    python3 -B "$E/cold.py" "$CPU" > "$P/cold.jsonl"
    python3 -B "$E/analyze.py" "$P"
    python3 -B "$E/controls.py" "$P"
done
python3 -B "$E/combined.py" "$D/measure" "$D/confirm"
python3 -B -m benchmarks.compare --cpu "$CPU" --output "$D/legacy.json"
```

The two-version run alternates the two orders three times per campaign. The three-version run visits all six permutations. The first timer has a Python outer performance clock and a C inner raw clock. The second adds two enclosing Python raw clock reads to check strict containment. `timer.c` times one native request or 1,024 exact requests. Python supplies the budgets, then inspects the full result buffer. Each exact batch is repeated eleven times after a warm-up. A separate function stores each budget in RAM to measure call and output overhead. Raw state hashes use little-endian RAM, registers, PC, flags and four zero padding bytes. Logged byte buffers belong to this platform. Architectural comparisons in the engine ignore padding.

`measure.py` and `analyze.py` use ROM names for selecting test inputs and the corresponding independent oracles. The optimizer receives an instruction image. Its eligibility and costs derive from the image and state guards. The split between the test fixtures and the production code is visible in [carry.h](../../layer4/carry.h), [linear_exact.h](../../layer4/linear_exact.h) and [the compiler](../../layer4/jit_compiler.c).
