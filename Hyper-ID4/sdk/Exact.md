# Hyper-ID4 v3.6 · Exact state queries

[Field guide](README.md) · [C and Python catalog](Parts.md) · [Engine](Engine.md) · [Measurement guide](Release.md)

Given an immutable image, a valid architectural state and an unsigned clock budget $u$, the query returns the state after $u$ guest instructions. The result includes the program counter, all sixteen RAM digits, all four registers and Z, C, N and V. An interruption inside a traversal must expose the actual instruction boundary. Every exact backend has an ordinary execution path for remaining work.

## First query

Use Linux x86-64 with GCC, GNU Make and Python 3.10 or newer. GCC must be available when running a compiled module for the first time. The host creates C source and a temporary shared object under `/tmp`, then loads it and removes those files. Build from the extracted `Hyper-ID4` directory.

```sh
make -j2 all
export OMP_NUM_THREADS=1
build/hyper_cpu --rom roms/mix32.rom --cycles 1000003 --exact --repeat 2
build/hyper_cpu --rom roms/mix32.rom --cycles 1000003 --jit-only --no-skip
python3 -B -m sdk run roms/mix32.rom --cycles 1000003 --mode exact --verify
```

Each CLI repeat starts at reset. Later repeats reuse the compiled module. The Python verifier independently executes every instruction, which makes its cost proportional to the requested budget. For very large queries first establish analytical coverage on a short run. A program that falls back to ordinary execution still incurs the full execution cost.

The CLI and Python accept $1$ through $2^{64}-1$. C accepts zero as well. Preserve integer precision in JSON readers. Keep RAM as the supplied sixteen hexadecimal characters until decoding it. For the first two commands compare `pc`, `registers`, `flags` and `ram`. Time the modes separately. Use `--exact` by itself as the execution policy. The CLI rejects combinations with native-only mode, the baseline, cache controls or jump switches.

## Reading the clock ledger

| Getter on `const Id4JitModule *` | JSON in `exact_state` | Interpretation |
|---|---|---|
| `jit_evaluated_cycles` | `skipped_cycles` | Total guest clocks covered by mathematical evaluation |
| `jit_evaluated_rounds` | `l4_exact_rounds` | Complete returns to a certified header covered by that evaluation |
| `jit_edge_rounds` | `l4_edge_rounds` | Evaluated returns processed individually at the two ends of a modular-stride query |
| `jit_edge_cycles` | `l4_edge_cycles` | Total guest cost of those edge returns |

All getters return `uint64_t`. Read them on the invoking thread after the call and before the next call on that module. Each call resets all four counters, including a zero-clock call. A native module, null argument or released module reports zero. The three new round and edge fields appear as integer zero in other CLI modes. Outside exact mode, `skipped_cycles` has the separate meaning defined in [cycle accounting](README.md#cycle-accounting).

For an exact query define $D$ as the evaluated clocks, $m$ as the evaluated rounds, $e$ as the edge rounds and $E$ as the edge clocks. The budget and consistency conditions are

$$
u=D+\mathrm{l4\_jit\_cycles}, \qquad
0\le e\le E\le D, \qquad
0\le m-e\le D-E.
$$

Each group has zero clocks precisely when its count is zero. The edge counts are **subsets**. Total guest clocks already include them. The two throughput fields are zero in exact mode. Report cold compilation, warm latency, evaluated coverage and edge work separately. `compile_s` includes module construction and loading on the first run. `jit_s` times the generated callback after the CLI's live equivalence tests. `wall_s` covers the enclosing engine run.

For example, at 1,000,003 clocks from reset, the published `hist32` image evaluates 14,329 rounds for 999,858 clocks. Of those, 6,137 edge rounds account for 427,720 clocks. The remaining 8,192 indexed rounds account for 572,138 clocks. Another 145 clocks execute in ordinary code. This example shows why the edge count matters when measuring indexed evaluation.

```python
import json
from pathlib import Path
from sdk import run

images = json.loads(Path("tests/weighted.json").read_text())
row = run(bytes.fromhex(images["hist32"]), 1_000_003, mode="exact", verify=True)
assert row["skipped_cycles"] + row["l4_jit_cycles"] == row["cycles"]
print(row["l4_exact_rounds"] - row["l4_edge_rounds"])
print(row["skipped_cycles"] - row["l4_edge_cycles"])
```

## C embedding and resumption

Include [hyper_id4.h](../include/hyper_id4.h). Initialize a fresh module and check compilation before using its callback. Keep the module alive until all calls and counter reads have finished. Use one state object per independent trajectory. A later callback resumes the supplied state, including an arbitrary interior PC.

```sh
make lib
cat > build/state-query.c <<'C'
#include "hyper_id4.h"
#include <inttypes.h>
#include <stdio.h>

int main(void) {
    uint8_t bytes[257];
    FILE *f = fopen("roms/counter12.rom", "rb");
    if (!f) return 1;
    size_t size = fread(bytes, 1, sizeof bytes, f);
    int failed = ferror(f);
    if (fclose(f) || failed || !size || size > 256) return 2;
    Id4Rom rom;
    id4_rom_init(&rom, bytes, size);
    Id4JitModule module = {0};
    if (!jit_compile_exact(&module, &rom)) return 3;
    Id4State one = id4_state_zero(), split = one;
    module.fn(&one, 1000003);
    printf("evaluated=%" PRIu64 " rounds=%" PRIu64
           " edge_cycles=%" PRIu64 " edge_rounds=%" PRIu64 "\n",
           jit_evaluated_cycles(&module), jit_evaluated_rounds(&module),
           jit_edge_cycles(&module), jit_edge_rounds(&module));
    module.fn(&split, 17);
    module.fn(&split, 1000003 - 17);
    jit_free(&module);
    return id4_state_eq(one, split) ? 0 : 4;
}
C
gcc -std=c17 -O3 -Iinclude build/state-query.c build/libhyper_id4.a -lm -fopenmp -ldl -o build/state-query
./build/state-query
```

The equality here follows from composition of the deterministic step function $F^{a+b}=F^b\circ F^a$. The accounting can change across a split because each call may execute a separate prefix and reconstruction suffix. To model an external event, stop at its clock, inspect or modify the architectural state and resume. A new ROM needs a new module. Intermediate bus observations, electrical waveforms and asynchronous inputs require their own observation boundaries or an instruction trace.

## What the compiler can prove

At a return header the compiler seeks a transition $T$ and positive guest cost $c$. Compose two summaries in execution order by

$$
(f,a)\ \text{then}\ (g,b)=(g\circ f, a+b\circ f).
$$

Function composition and addition give associativity by substitution. Iterating gives a cumulative cost $C_x(k)=\sum_{j=0}^{k-1}c(T^jx)$, strictly increasing in $k$. That makes the largest affordable complete traversal count unique. The evaluator may reserve some affordable work for reconstruction. The dispatcher checks the entry PC, budget, flag range and any proposed register constants. A failed guard leaves ordinary execution available.

Balanced regions have first choice. The weighted pass protects certified packed carry chains, then visits the other backward targets in address order. At each target it tries event cascades, modular strides and finite controllers in that order. At most one plan of each of those three kinds is emitted per module. The ordinary flow planner installs packed chains and suitable native paths. These limits bound preprocessing and may leave mathematically tractable programs unaccelerated. All choices depend on instructions and proved structure.

### Binary affine powers

The [affine compiler](../layer4/linear_exact.h) requires fixed traversal cost, invariant register guards and a closed set of at most 64 live inputs with next values of the form $Ax\oplus b$ over binary arithmetic. Squaring gives $(A^2,Ab\oplus b)$. Sixty-four powers cover the unsigned budget. Evaluation uses the bits of the chosen traversal count. A final ordinary traversal recovers scratch values and any nonlinear outputs before the partial tail.

### Packed carry and borrow

The [packed planner](../layer4/carry.h) checks 4 through 16 adjacent RAM digits, a unit source and all sixteen possible values per stage. The [cost formula](Engine.md#exact-state-queries) counts visits to each carry depth for arbitrary starting phases.

For prices $t_0\le\cdots\le t_{w-1}=T$ with $T\le16t_0$, the mean is $\mu=t_0+\sum_{i=1}^{w-1}(t_i-t_{i-1})/16^i$. Each stage's visit count deviates from its fractional mean by at most $1-16^{-i}$. Hence $|C(k)-k\mu|\le T-\mu$. Choose the high half of the product of the budget and $\lceil2^{64}/\mu\rceil$ as a trial count. Since the budget is below $2^{64}$, the trial differs from the real-valued quotient by less than one. Its cost differs from the budget by less than $T$. The correction examines the possible higher-digit event within the short adjustment window. A constant schedule uses division. Other schedules use binary search on the strictly increasing cumulative sum with widened arithmetic.

After adjusting the word, reverse the final unit step in a temporary to recover its previous digit and carry depth. The certified exit table reconstructs R0 and the flags. Neighboring RAM digits survive masked insertion.

### Independent event cascades

The [cascade planner](../layer4/cascade.h) identifies ordered stages with distinct digits. Each event transforms one local value $v$, consumes a positive local cost and either sends one event onward or ends the traversal. For each stage, certify all sixteen incoming values and restrict external operands to guarded invariants. The complete deterministic table has a transient and cycle totaling at most sixteen states from any given starting digit.

For $n$ arrivals, divide the post-transient count by the local period. Prefix sums plus complete periods give the final local value, total cost and number of emitted events. The latter is the next stage's input. Induction along the chain computes all digits and the whole cost, including a fixed prefix charged once per traversal. A binary search uses 128-bit accumulated costs. The compiler can accept mixed radices, noncontiguous RAM cells and some nonlinear local functions.

A straight-line auxiliary update must lose dependence on all unreconstructed values within the proof limit of 80 traversals. A bit mask tracks potential disagreement. Shifts discard bits and constant writes erase them. In the published `mix32` program four shifts discard the initial four-bit history. The evaluator keeps four complete rounds for ordinary replay and then executes the partial tail.

### Small weighted controllers

The [controller compiler](../layer4/controller.h) propagates unassigned incoming fields through the control graph until stable. Retain every field read before assignment and every assigned field that can survive some return unchanged. Remove checked read-only registers. Up to sixteen live bits are allowed. Enumerate every projected input, requiring a first return within 255 clocks. Equal projections and guards force equal operands at every first read, hence identical paths, charges and assigned values.

For $N=2^b$ projected states, the module builds weighted powers through $N$ returns. The $N$th successor lies on a cycle by finiteness and determinism. Its cycle length and weight allow full-lap division. Descending powers finish the affordable suffix. A reserve equal to the maximum traversal cost guarantees an ordinary full traversal to recover fields overwritten on every path. Never-assigned fields stay in the caller's state. Table payload reaches 7,208,960 bytes for $b=16$, plus the base edges and generated code. The constructor runs during loading.

### Modular word and additive observer

The [stride compiler](../layer4/stride.h) verifies each driver digit for all applicable carry and nibble inputs. The driver has at most eight nibbles and advances by a constant odd step $s$ modulo $2^w$. An odd step has a modular inverse, so every driver value has a unique phase. The observer may inspect up to three driver nibbles and update one additional RAM bin per path. For every observer key, all sixteen initial bin values must give the same clock charge and additive change modulo sixteen.

The index summarizes equal-sized phase blocks. A block stores a guest clock sum and sixteen independent modular bin deltas. The compiler chooses block geometry from the lowest sensitive observer bit, caps the block count at $2^{20}$ and rejects an estimated construction workload above $2^{26}$ event contributions. Each prefix occupies sixteen bytes. The module constructs prefixes by integrating differences between displaced event functions and charging carries separately.

A query aligns its starting phase by evaluating individual edge rounds, uses full-period division and binary search over positive-cost indexed blocks, then evaluates the ending edge. The start and end prefix differences plus whole-period contributions recover each bin independently. One full traversal bound is reserved to reconstruct scratch outputs. The edge counters expose the individually evaluated work even for a query too short to reach a complete indexed block.

## Reproduce the published fixture check

Run this from the product directory.

```sh
make all
python3 -B -m unittest tests.test_sdk.WeightedTests
python3 -B -m tools.atlas --workload hist32
python3 -B -m tools.atlas jit_edge_cycles
python3 -B -m tools.atlas --field l4_exact_rounds
```

The [Python driver](../tests/test_sdk.py) loads the [sixteen published images](../tests/weighted.json). It checks the fixture digest, the current JSON field set and independent instruction replay at 1,000,003 clocks. The [C client](../tests/check_weighted.c) checks native and exact endpoints against scalar execution, callback splits, counter isolation on a second thread, zero-length calls and module release. The Python driver compares its state and all four exact counts to the CLI record. Corrupted accounting examples must be rejected by the Python wrapper.

| Published image family | Selected method at reset |
|---|---|
| `lfsr32` | Binary affine powers |
| `ram64`, `counter32`, `borrow64`, `borrow44` | Packed carry or borrow |
| `counter12`, `c12_down`, `timer`, `mix32` | Independent event cascades |
| `shift8`, `slew`, `fork16` | Weighted finite controller |
| `hist32` | Modular stride with an additive observer |
| `ripple32`, `classify32`, `scan32` | Ordinary execution with zero analytical debit |

These observations apply to this fixture set and budget. Arbitrary programs can require ordinary execution. Instruction-by-instruction replay is available through `sdk.trace` and the [offline workbench](../Hyper-ID4.html).
