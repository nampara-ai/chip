# Hyper-ID4 v3.8 · Exact state queries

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
| `jit_edge_rounds` | `l4_edge_rounds` | Individually evaluated returns in a modular-stride or stream query |
| `jit_edge_cycles` | `l4_edge_cycles` | Total guest cost of those edge returns |
| `jit_stream_probes` | `l4_stream_probes` | Projected steps examined to locate the calling state in the index |
| `jit_stream_history` | `l4_stream_history` | Backward positions visited to restore historical state |
| `jit_stream_bytes` | `l4_stream_bytes` | Module's stream index allocation in bytes |
| `jit_stream_build_ns` | `l4_stream_build_ns` | Module's stream construction time in nanoseconds |

All getters return `uint64_t`. Read them on the invoking thread after the call and before the next call on that module. Each callback resets the first six counters for the invoking thread, including a zero-clock call. The final two values belong to the loaded module and survive a zero-clock call. A native module, null argument or released module reports zero. The round, edge and stream fields appear as integer zero in other CLI modes. Outside exact mode, `skipped_cycles` has the separate meaning defined in [cycle accounting](README.md#cycle-accounting).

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

The compiler groups the 256 PCs into strongly connected components using fallthrough and branch edges modulo 256. It tries balanced regions, packed chains, cascades, modular strides and small controllers. The next pass examines recurrent headers for constant-cost binary affine powers or variable clock certificates. Larger controllers and native flows remain available. At most one stream plan is emitted per module. Each fast entry checks its actual PC, remaining budget, flag range and register assumptions. Selection order can leave mathematically tractable programs unaccelerated.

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

### Variable-cost linear recurrences

A [stream certificate](../layer4/stream.h) proves that a RAM projection $x$ advances by a fixed binary matrix $A$ on every return. The number of guest clocks can vary with the input. A [generated stream evaluator](../layer4/stream_emit.h) counts complete traversals, restores historical bits and hands the remaining budget back for ordinary execution. The CLI receives the original bytes in either mode.

Try two independent reset calls in a single process on the same compiled module. Run from the product root after `make all`.

```sh
image=$(python3 -B -c 'import json; print(json.load(open("tests/weighted.json"))["scan32"])')
build/hyper_cpu --hex "$image" --cycles 10000000003 --exact --repeat 2
build/hyper_cpu --hex "$image" --cycles 10000000003 --jit-only --no-skip
```

Compare the PC, registers, flags and RAM across all three records. The first exact call pays for the stream index. The repeat retains the index and its recorded build time. The native command executes the guest budget with analytical evaluation disabled. `l4_stream_build_ns` reports an interval inside the cold invocation. Adding it to the elapsed time would count the build twice.

#### Admission

1. Collect the input dependencies of the first-return clock expression. It must depend on one through ten RAM bits after constant propagation. Enumerate every assignment and check that its price lies between one and the first-return bound.
2. Start the projection with these bits. Include the inputs of their next-value expressions until that set closes. Only linear XOR forms with zero constant term qualify. The resulting RAM mask must select 1 through 32 bits. Selected bits can occupy nonadjacent positions.
3. Check the return values of guarded registers. Outputs outside the projection may be unchanged, fully determined by the projection, or conditionally assigned from it. A conditional assignment can inspect its own previous bit and up to six projected inputs. For every key, evaluate this output with the old bit zero and one. Equal results specify an overwrite. The pair (0,1) preserves the bit. Toggling the old bit or reading a second mutable bit outside the projection rejects the certificate. Each genuine hold needs a sufficient overwrite condition on one or two projected bits. At most 64 held bits are admitted.
4. For a full-period stream at widths 13 through 32 require invertible $A$. Check a nonzero seed at $P=2^w-1$ updates and at $P/p$ for each distinct prime factor $p$ of $P$, where $w$ is the projected width. A return at $P$ and none at the proper candidates proves least period $P$. This covers every nonzero word in a single orbit. The origin selected during planning supplies an index coordinate. Incoming calls can start elsewhere on the orbit.

#### Why a single stream suffices

For a row $u$, form the matrix of observations $u,uA,\ldots,uA^{w-1}$. An invertible observation matrix recovers the projected word from $w$ consecutive bits. Its inverse also expresses every clock input as an XOR of observations. The compiler examines coordinate rows and selects a basis with a low total number of XOR terms across the price inputs. The next observation row $uA^w$ in this basis supplies the recurrence taps.

Let $E$ denote a shift by one position and let $p(E)b=0$ express the recurrence for the binary sequence $b$. For any power of two $L$, repeated squaring over the binary field gives $p(E)^L=p(E^L)$. Thus $L$ consecutive observations packed into a word obey the same recurrence at word spacing. The clock sum uses ordinary integer arithmetic. Bitwise parity is sufficient for the recurrence alone.

#### Demand and construction

Every direct group, indexed jump and final traversal represents exact integer clock charges. Time estimates choose a route. A wrong prediction changes host time and allocation. It cannot change the returned state.

Call `jit_expect_queries(&module, count)` after a successful exact compilation to forecast a positive number of comparable calls including this one. The hint is atomic and persistent. Invalid arguments or a native module return false. The CLI refreshes the hint for every repetition. Use one for an isolated call. The module adds eligible prior demand with saturation, so unexpected reuse can trigger construction. Concurrent callers may cause earlier publication. Each construction uses `pthread_once`. Any construction failure leaves the ordinary kernel available.

A full-period stream uses the native path below 4,096 clocks. At a zero projection it divides by the constant price while reserving the final traversal. Otherwise, before building it estimates direct work as remaining clocks divided by the integer part of the uniform mean return price. Jobs at or below the nominal checkpoint size use the direct path. Larger jobs request a build when the sum of prior demand and forecast work reaches the construction estimate. The comparison uses division to avoid overflow. The full-period code generator uses these work estimates in equivalent returns.

* For an even-width plan with half-width $d$, $M$ checkpoints and $s$ nonconstant parity terms, the score is $M(8d+48)+(2^d+1)(2d+4s)$. The weights approximate transform passes, reverse insertion and packed plane updates.
* The odd-width sweep score is half the size of the projected word space.
* The periodic component planner uses its chosen block score below and a minimum per-return cost to estimate demand. It can run the native kernel while demand is low.

These are engineering estimates. Hardware, storage, the incoming word and price distribution affect the crossover. Use `jit_stream_kind` and `jit_stream_bytes` to identify actual builds.

#### Subspace prices and clock inversion

For $w=2d$, split $2^w-1$ into $(2^d-1)$ blocks of $L=2^d+1$ returns. Write $B=A^L$. On the nonzero orbit, evaluation at the seed maps the algebra of polynomials in $A$ onto all words. A polynomial vanishing on the seed vanishes on every $A^j x$ by commutation. Thus evaluation is injective as well. The nonzero elements are all powers of $A$, hence invertible. The algebra is a field. The powers of $B$ have order $2^d-1$ as a group and together with zero exhaust the roots of $z^{2^d}=z$, a subfield. Applying these roots to the seed places every block start in a space of dimension $d$. Elimination verifies the rank and the reduction rule for advancing block coordinates.

Let $U$ contain the basis columns and $R$ select the $q$ observed inputs. For a price table $c$ form the integer Walsh coefficients $a_u=\sum_y c(y)(-1)^{u\cdot y}$. At offset $i$, add each nonconstant coefficient to histogram cell $(RA^iU)^T u$, including cell zero. Orthogonality of the binary sign functions gives the total cost for coordinates $h$ in an interval of $l$ offsets.

$$
C(h)=\frac{l a_0+\sum_j H_j(-1)^{j\cdot h}}{2^q}.
$$

The integer transform evaluates this expression for all coordinates together. The code checks positivity, exact divisibility, price limits, cycle closure, origin, distinct checkpoint words, signed corrections and total charge. For $q\le10$, $l\le2^{18}$ and prices up to 256, the absolute sum of histogram contributions and constant is at most $l 2^{2q} 256\le 2^{46}$. Signed 64-bit accumulators suffice.

Each block is divided into $b=2^{\max(0,d-13)}$ panels. Put $K=2^d/b$. Checkpoint $j$ starts at round $jK+\lfloor j/b\rfloor$. The last panel in each block is one return longer. At width 32, 524,280 points and 1,048,576 reverse slots occupy 8,388,544 bytes. Temporary transform storage costs 524,288 bytes. Odd-width full-period streams retain the 8,192-return sweep, with the repeated origin removed from the lap total. The nonzero lap charge must equal the cost across all words minus the zero-word price.

Each point stores a word and a signed correction from the floor of the nominal round count times the uniform mean. The query aligns an incoming nonzero word by exact reverse lookup or bounded forward probes. It divides the remaining budget into laps, adds the starting phase and selects a checkpoint. Both sides of an estimated interval are checked. Binary search resolves a miss. The code reserves one complete return for scratch outputs and prices remaining groups of 64 with the generated v3.7 kernel. Exact single-return prices resolve the final edge. The ordinary tail can stop at any instruction.

#### Independently periodic components

The [component planner](../layer4/components.h) finds the first dependence among $x,Ax,A^2x,\ldots$. Removing the power of the polynomial variable from the resulting relation gives the transient length. After the transient, factor the remaining polynomial into coprime primary powers. For each power form a projector congruent to one on that power and zero on all others. Applying the projectors to the steady word gives independent contributions that XOR back to the original. The compiler verifies each return, their sum and the least common period, including its prime-divisor exclusions.

For each admissible divisor $m$ of the period $P$, combine parts fixed by $A^m$ into a constant origin $y$. Compute the span of the remaining starts by elimination. The starts have the form $y+Uh$ over the binary field. The extra sign $(-1)^{u\cdot RA^iy}$ multiplies the histogram contribution above. The planner limits rank to 18 and each of $m$ and $n=P/m$ to 262,144. A single block is capped at 1,024 returns. The implementation chooses the smallest score $m(r+1)(s+1)+n(r+2)+r2^r$ for rank $r$ and $s$ nonconstant terms.

A query must reach a verified checkpoint within a bounded search before using the index. Unrelated starting words can fall back to native execution. A zero projection stays zero. Conditional historical writes need a witnessed sufficient overwrite cube on this specific periodic orbit. The planner reserves enough ordinary suffix work to guarantee every such write and one final traversal. This also permits singular transitions. The component suffix is charged to native work. Its history counter therefore differs from a backward search.

#### Recovery and observation

Incoming fields survive until an actual write replaces them. For each held output the evaluator examines preceding projected positions from newest to oldest within the evaluated segment. A first qualifying write fixes its value. A field without a qualifying write keeps its incoming value. Reverse lookup uses the certified inverse. An uninterrupted run and a split call can examine different numbers of historical positions while returning the same state. Use `l4_stream_history` to see how many positions were inspected.

The sufficient write predicate has degree at most two over the binary field. Its successive observations lie in the space spanned by one, the projected bits and their distinct pairwise products. This space has dimension at most $1+w+w(w-1)/2$. Substitution of a linear transition preserves it. By linear dependence the sequence obeys a recurrence of at most that order. An entire window of that many zeros would force all future values to be zero. The certified nonzero orbit visits a satisfying word, so at most 529 positions suffice at width 32. The evaluator can stop sooner at a write or at the start of the credited interval.

For the published images a nonzero trajectory overwrites all seven conditional Ripple destinations in at most 32 complete returns. Classify can miss one destination for 95 returns. Scan refreshes its count on every return, and its overflow flag can survive 28 successive zero digits. These bounds describe the supplied images. The compiler derives the conditions and actions from the first-return graph. The zero projection has its own fixed transition and constant charge. Preserve its conditionally held fields across calls.

## Reproduce the published fixture check

Run this from the product directory.

```sh
make all
python3 -B -m unittest tests.test_sdk.WeightedTests
python3 -B -m tools.atlas --workload hist32
python3 -B -m tools.atlas jit_edge_cycles
python3 -B -m tools.atlas --field l4_exact_rounds
```

The [Python driver](../tests/test_sdk.py) loads the [sixteen published images](../tests/weighted.json). It checks the fixture digest, the current JSON field set and independent instruction replay at 1,000,003 clocks. The [C client](../tests/check_weighted.c) checks native and exact endpoints against scalar execution, callback splits, counter isolation on a second thread, zero-length calls and module release. For the three variable-cost linear recurrence fixtures the suite also tests 100,000,003 clocks, using the C scalar model for the long reference. The Python driver compares the complete state, all six per-call counts and published stream bytes to the CLI record. The C test synchronizes two callers at first index construction following direct calls on the same module, checks adjacent long-budget endpoints against scalar execution, and confirms that module metadata remains stable across threads and zero-budget calls. Build times can differ between module instances. Corrupted accounting examples must be rejected by the Python wrapper.

| Published image family | Method from reset |
|---|---|
| `lfsr32` | Binary affine powers |
| `ram64`, `counter32`, `borrow64`, `borrow44` | Packed carry or borrow |
| `counter12`, `c12_down`, `timer`, `mix32` | Independent event cascades |
| `shift8`, `slew`, `fork16` | Weighted finite controller |
| `hist32` | Modular stride with an additive observer |
| `ripple32`, `classify32`, `scan32` | Weighted linear recurrence with history reconstruction |

These observations apply to the published images under the tested budgets. Arbitrary programs can require ordinary execution. Instruction-by-instruction replay is available through `sdk.trace` and the [offline workbench](../Hyper-ID4.html).
