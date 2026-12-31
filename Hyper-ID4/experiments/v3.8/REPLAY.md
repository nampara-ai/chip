# Replay the v3.8 study

These commands use the complete repository. The standalone SDK contains the processor and its regression suite. Historical experiments have additional source and oracle dependencies. The pre-integration [clock lab](clock-lab/README.md) runs against v3.7.

Use Linux x86-64 with AVX-512 for the SIMD suite, GCC, OpenMP, binutils, GNU Make, git, Python 3.12, Node.js and executable temporary storage. Keep assertions enabled. Start in Hyper-ID4. The historical reverse checker uses a little-endian host. The same guide works on a fresh copy of the v3.8 branch checked out alongside a separate v3.7 checkout. Create the control with the following command when the target path is free.

```sh
set -eu
export OMP_NUM_THREADS=1
d=$(mktemp -d)
e=experiments/v3.8
git clone --branch hyper-id4-v3.7 --single-branch https://github.com/nampara-ai/chip.git "$d/control"
git -C "$d/control" checkout --detach fb72cf6ec830f4bfdc2bc706c31976e054eec779
base="$d/control/Hyper-ID4"
test "$(git -C "$base" rev-parse 'HEAD^{tree}')" = 00982d9b34493de173fcd6ff661df7758dd25091
sha256sum --quiet -c "$e/FROZEN.sha256"
make -s all
make -s sdk-verify
make -s sdk-full
```

The optional headless layout test requires the Python Playwright package and HYPER_ID4_BROWSER pointing to a working Chromium executable. The standard JavaScript tests use Node.js.

## Independent state and corruption checks

Recreating the reverse reference traverses the entire nonzero 32-bit orbit once. Its marks file has a pinned checksum. The checkers can share that validated file between invocations.

```sh
python3 -B "$e/proof.py" "$d" > "$d/proof.jsonl"
python3 -B "$e/demand.py" "$d" > "$d/demand.jsonl"
python3 -B "$e/fallback.py" > "$d/fallback.txt"
for f in proof.jsonl demand.jsonl fallback.txt
do
    cmp "$d/$f" "$e/results/$f"
done
```

See the [component checks](components/README.md) and [control-flow checks](discovery/README.md) for matrix enumeration, historical transfer, arbitrary stops and sanitizer commands. The allocation test builds the host and generated libraries with address and undefined-behavior sanitizers. Its second configuration replaces the generated allocation calls with a counted refusal. Leak checking is disabled.

## Blind replay

The [protocol](blind/Protocol.md) defines the draw and two builds. The seed is public. Reusing it exercises reproducibility. An independent future blind test requires another freeze and a new seed.

```sh
python3 -B "$e/blind/campaign.py" "$(cat "$e/SEED")" "$d/blind"
for f in cases.json draw.json release.jsonl audit.jsonl summary.json
do
    cmp "$d/blind/$f" "$e/blind/results/$f"
done
python3 -B "$e/defaults.py" "$base" > "$d/defaults.jsonl"
python3 -B "$e/inspect_plans.py" > "$d/headers.jsonl"
python3 -B "$e/affine_stops.py" > "$d/affine_stops.jsonl"
for f in defaults.jsonl headers.jsonl affine_stops.jsonl
do
    cmp "$d/$f" "$e/results/$f"
done
```

The last three checks are supplemental. The first tests both compilers on fresh modules with one unhinted request at 1,000,000,007 clocks and compares all state fields with the frozen witnesses. The second inspects the generator's designated header after the run. The production planner finds its own candidates from ROM bytes. The third verifies additional fixed-cost queries that the predeclared index-only rule left unexecuted. Its counts stay separate from the campaign.

## Measurement and review

Choose an available logical CPU from `taskset -pc $$`. Run with other tests idle. The C caller measures elapsed monotonic nanoseconds. The outer Python caller brackets the inner interval. The driver sets affinity before compilation.

```sh
cpu=3
python3 -B "$e/race.py" "$base" "$d" "$cpu" > "$d/race.jsonl"
python3 -B "$e/race.py" "$d/race.jsonl"
python3 -B "$e/validate.py" "$d"
sha256sum --quiet -c "$e/FROZEN.sha256"
```

The first report consumes the newly generated measurements. The independent validator reads the committed run. It reconstructs the request vector, recomputes expected states through the v3.6 and v3.7 references and tests its own response to deliberate record errors. Use the following to validate the new run as well.

```sh
PYTHONPATH="$e" python3 -B - "$d" <<'PY'
from validate import *
work=sys.argv[1]
records=rows(Path(work)/'race.jsonl')
values=validate(records,work)
mutations(records,work)
summarize(values)
PY
```

The study records compilation, first call, payload construction and warm calls separately. Construction occurs inside the first qualifying call. Adding the two times together double-counts that work. Host timing variation is expected. State, billing, complete draws and reporting units are correctness criteria.

## Supplemental timing pass

The spread in the initial measurements prompted a second, separately labeled comparison. Run after the main collection on the same logical CPU. The order checker expects each version first four times in eight pairs.

```sh
python3 -B "$e/interleave.py" "$base" "$d" "$cpu" > "$d/interleave.jsonl"
python3 -B "$e/interleave.py"
python3 -B "$e/tables.py"
```

The last two commands read committed timing data and produce Markdown. The timing pass preloads both modules and runs one warmup on each. Each indexed batch repeats the original 2,048 budgets eight times. The wall time covers the callback loop. The thread clock surrounds that interval and its foreign-function call, so it includes a small amount of harness work. Outputs are checked after both sides of each pair. Use wall time for real-time claims.
