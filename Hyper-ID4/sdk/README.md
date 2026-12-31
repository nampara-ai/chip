# Hyper-ID4 v3.8 · SDK field guide

**[Product](../README.md) · [Offline workbench](../Hyper-ID4.html) · [Component catalog](Parts.md) · [Machine index](catalog.json) · [Exact queries](Exact.md) · [Programming](Programming.md) · [Engine](Engine.md) · [Release checks](Release.md)**

Hyper-ID4 executes one byte of ROM per architectural cycle. A program supplies the instruction bytes. A host supplies a cycle budget and receives the complete digital state at that boundary. The same ROM can run under the scalar interpreter, a speculative verifier, the native compiler, or a combination chosen by the engine.

| Task | Start here | Inspect next |
|---|---|---|
| Run a program and read its answer | [First run](#first-run) | [State layout](#state-layout) |
| Write a ROM, inspect a branch or single-step | [Instruction card](#instruction-card) | [Assembler, disassembler and Python interface](Programming.md) |
| Choose what the engine may accelerate | [Native command line](#native-command-line) | [Dispatch order](Engine.md#dispatch-order) |
| Query an arbitrary clock | [Exact evaluation](Exact.md) | [Six mathematical representations](Exact.md#what-the-compiler-can-prove) |
| Decode a benchmark record | [Output record](#output-record) | [Cycle accounting](#cycle-accounting) |
| Add Hyper-ID4 to a C program | [Embedding in C](#embedding-in-c) | [Component signatures](Parts.md) |
| Check a transistor-level observation | [Electrical reference](Engine.md#electrical-reference) | [Reference solver](../reference/ID4-3G/cpu_mna.c) |
| Change the implementation or regenerate the SDK | [Maintenance map](#maintenance-map) | [Release checks](Release.md) |

## First run

Work from the `Hyper-ID4/` directory. The native build targets Linux with a C17 compiler, OpenMP, the math library and dynamic loading. The tested toolchain uses GCC on x86-64 and GNU Make. Use Python 3.10 or later with assertions enabled for the tools and test suites. The default build uses `-march=native`. Build on the target host. The verifier selects AVX-512F at compile time when available and supplies a scalar implementation on other hosts.

```sh
make -j2
export OMP_NUM_THREADS=1
build/hyper_cpu --hex '97 A4 11' --cycles 3 --baseline
```

The three instructions add seven to seven. The result in R0 is hexadecimal E. R1 still holds seven. A decimal JSON reader sees `registers` equal to 126 and `flags` equal to 12. The table shows the state **after** each instruction.

| Cycle | Byte | Effect | Next PC | Packed registers | Flags |
|---:|---|---|---:|---|---|
| 0 | | Reset | 0 | `0000` | `0` |
| 1 | `97` | Load 7 into R0 | 1 | `0007` | `0` |
| 2 | `A4` | Copy R0 into R1 | 2 | `0077` | `0` |
| 3 | `11` | Add R1 to R0 | 3 | `007E` | `C` |

Here the flags column uses hexadecimal. The value `C` means bits 3 and 2 are set, so V and N are high. Carry is clear. The unsigned sum 14 fits in four bits. Signed four-bit addition overflows at +8.

The [offline workbench](../Hyper-ID4.html) lets you examine programs in a browser. To compare a manual trace with the table, start from reset and advance one instruction at a time.

The equivalent [assembly source](../examples/add.asm) can also produce a binary ROM. These commands assemble it, show the instruction trace and check a native run against the reference.

```sh
python3 -B -m sdk assemble examples/add.asm -o build/add.rom
python3 -B -m sdk trace build/add.rom --cycles 3
python3 -B -m sdk run build/add.rom --cycles 3 --verify
```

For a program with a longer execution path, run one complete round of the [32-bit shift register](../roms/lfsr32.rom).

```sh
build/hyper_cpu --rom roms/lfsr32.rom --cycles 68 --jit-only
```

Nine setup instructions put 2 in RAM and advance PC to address 9. The next 59 instructions advance RAM to 4. Expect PC 9, registers `0x4714` (18196), flags 0 and RAM `0000000000000004`. The first JIT call invokes GCC. Check [compiler requirements](Engine.md#native-compilation) if loading fails.

## State layout

The [C state definition](../include/id4_state.h) holds **92 meaningful bits**. A fixed ROM plus these bits determines the next architectural state. A cycle count, compiler module, cache contents and prediction history belong to the host. Each CLI run starts with every architectural bit clear, including the zero flag.

| C field | Valid bits | Encoding | JSON field |
|---|---:|---|---|
| `ram` | 64 | 16 four-bit cells, RAM[0] in the least significant nibble | `ram`, 16 lowercase hexadecimal digits in a string |
| `regs` | 16 | R3, R2, R1, R0 in descending significance | `registers`, unsigned integer |
| `pc` | 8 | Address of the **next** instruction, 0 through 255 | `pc`, unsigned integer |
| `flags` | 4 | V, N, C, Z in bits 3 through 0. Keep the upper four bits clear | `flags`, unsigned integer |

For either packed word, read digit `i` as `(word >> (4*i)) & 15`. In Python use `int(row["ram"], 16)` first. The register and RAM helpers accept register indices 0 through 3 and RAM addresses 0 through 15. The caller validates indices. Setters take a packed word, replace its selected nibble with the low four bits of the supplied value, and **return** the new word. Assign that result back to the state.

ROM and RAM have separate address spaces. Supply 1 through 256 instruction bytes in address order. Hyper-ID4 fills the remainder of ROM with zeroes. Execution through that padding advances PC until the address wraps or the budget expires. RAM stores data only. A store to RAM address 3 leaves ROM address 3 unchanged.

## Instruction card

Each byte contains an opcode in the high nibble and operand `x` in the low nibble. In register form, `d = x >> 2` and `s = x & 3`. D means register `R[d]`, S means `R[s]`. Sources use the values at entry to the instruction, even when the source and destination coincide. Every row costs one cycle. Flags absent from the last column keep their previous values.

| Opcode | Mnemonic | Operation | Flags written |
|---|---|---|---|
| `0` | NOP | Advance PC. All 16 operand values have this effect | |
| `1` | ADD | D gets D + S | Z C N V |
| `2` | SUB | D gets D − S | Z C N V |
| `3` | AND | D gets bitwise D AND S | Z N |
| `4` | OR | D gets bitwise D OR S | Z N |
| `5` | XOR | D gets bitwise D XOR S | Z N |
| `6` | NOT | D gets its four-bit complement | Z N |
| `7` | SHL | Shift D left one bit, zero in, bit 3 to C | Z C N |
| `8` | SHR | Shift D right one bit, zero in, bit 0 to C | Z C N |
| `9` | LDI | R0 gets immediate x | |
| `A` | MOV | D gets S | |
| `B` | LD | R0 gets RAM[x] | Z N |
| `C` | ST | RAM[x] gets R0 | |
| `D` | JZ | Take relative branch when Z is set | |
| `E` | JC | Take relative branch when C is set | |
| `F` | JMP | Take relative branch unconditionally | |

NOT, SHL and SHR select D from operand bits 3 and 2. They ignore bits 1 and 0. For example, bytes `70` through `73` all shift R0 left. Preserve the original bytes when checking a ROM fingerprint. The [programming guide](Programming.md) covers byte-exact round trips.

### Arithmetic and flags

For ADD set `b = S` and `c = 0`. For SUB set `b = S XOR 15` and `c = 1`. Use an intermediate with room for five bits. Let `a` be the old value of D.

```text
total = a + b + c
v     = total & 15
Z     = (v == 0)
C     = (total >= 16)
N     = (v >> 3) & 1
V     = ((~(a ^ b) & (a ^ total)) >> 3) & 1
flags = Z + 2*C + 4*N + 8*V
```

Subtraction sets C for unsigned `D >= S`, including equality. Subtracting a register from itself yields zero with flags `0x3`. Signed values use two’s complement from −8 through +7. A logical operation or LD preserves both C and V. A shift preserves V and replaces C. LDI and MOV preserve all flags, even if the destination becomes zero.

```sh
build/hyper_cpu --hex '97 A4 11 90 70' --cycles 4 --baseline
build/hyper_cpu --hex '97 A4 11 90 70' --cycles 5 --baseline
```

At cycle 4 the immediate load clears R0 while flags stay at `0xC`. At cycle 5 the shift sees a zero input, sets Z, clears C and N, and retains V. Flags become `0x9`.

### Branches and wrapping

A taken branch uses `offset = x` for x below 8 and `offset = x − 16` otherwise. Its destination is `(current_pc + offset) mod 256`. All other instructions, including an untaken conditional, use `(current_pc + 1) mod 256`.

- At address 0, `FB` adds −5 and lands at 251.
- At address 7, `D2` selects address 9 if Z is set and address 8 otherwise.
- At address 255, `F1` lands at 0. A normal increment also wraps there.
- `F0` keeps PC at the same address. Each repetition consumes a cycle. A host that uses this encoding as a stop marker must supply its own stopping condition.

## Native command line

The [engine executable](../src/hyper_cpu.c) requires one ROM source and a positive cycle budget. Use decimal digits for counts. Run from the product root. A successful invocation writes one JSON object per completed run to standard output.

```sh
build/hyper_cpu --rom roms/lfsr32.rom --cycles 1000000 --no-skip --repeat 2
build/hyper_cpu --hex '91 A4 90 11 D2 FE F0' --cycles 48 --spec-k 1
printf '\227\244\021' | build/hyper_cpu --rom - --cycles 3 --baseline
```

| Option | Contract |
|---|---|
| `--rom FILE` | Raw bytes. A single `-` reads standard input. Supply EOF after the last byte |
| `--hex HEX` | Hexadecimal digit pairs, case insensitive. White space is ignored. Omit prefixes, separators and address labels |
| `--cycles N` | Requested architectural cycles per run, 1 through 18,446,744,073,709,551,615 |
| `--repeat R` | 1 through 10,000 runs, default 1. Reset architectural state and any prediction tables each time. A loaded JIT module survives across repeats |
| `--baseline` | Execute all instructions through scalar `id4_step_rom` |
| `--jit-only` | Compile immediately, check the module from reset, then run the whole budget through it. Disables all three skip mechanisms |
| `--no-jit` | Keep execution in the interpreter or verified Hyper paths |
| `--spec-k K` | Choose a batch limit from 1 through 256 transitions, default 64. The last batch shrinks to the remaining budget |
| `--no-cycle` | Disable detection and certification of whole-state recurrences |
| `--no-affine` | Disable acceleration of certified increments |
| `--no-cache` | Disable full-state and sliced transition reuse |
| `--no-skip` | Apply all three disable switches above together. The JIT remains eligible |
| `--cache FILE` | Load and save a trusted full-state transition cache. Use a dedicated writable file separate from ROMs and source files |

Use `--exact` on its own with a ROM, a cycle count and optional repeats. It conflicts with other execution modes, skip switches and disk caching. Choose exactly one of `--hex` and `--rom`. `--jit-only` conflicts with `--baseline` and `--no-jit`. A cache path requires Hyper mode with caching enabled, so it conflicts with `--baseline`, `--jit-only`, `--no-cache` and `--no-skip`. Standalone `--no-cycle` and `--no-affine` still permit cache dispatch. Without a disk path, ordinary Hyper runs still build in-memory caches.

| Desired path | Arguments after the ROM and cycle count | Output mode |
|---|---|---|
| Scalar reference | `--baseline` | `baseline` |
| Exact state query | `--exact` | `exact_state` |
| Native JIT from reset | `--jit-only` | `jit_native` |
| Strict Hyper with optional JIT handoff | `--no-skip` | `hyper_v3` |
| Speculative verifier alone | `--no-skip --no-jit` | `hyper_v3` |
| All accelerators eligible | No extra options | `hyper_v3` |

Record the actual switches alongside output. Several paths share `hyper_v3`. Short runs can finish before the JIT threshold. The [dispatch rules](Engine.md#dispatch-order) explain why two jobs with the same mode can exercise different parts.

Exit status 0 means every requested run succeeded. Status 2 covers malformed options, invalid numbers, and unreadable, empty, oversized or malformed ROM inputs. Status 1 covers runtime failures, including allocation, JIT compilation or validation, cache write and accounting failures. Check the process status and the count of JSON lines together. Earlier successful rows can remain in the stream if a later repeat fails.

## Output record

The engine prints newline-delimited JSON. Preserve unsigned integers exactly, especially cycle counts above $2^{53}-1$. The Python standard library can read the full range. Keep RAM in its quoted hexadecimal form until conversion. The following excerpt shows the state at the end of the three-byte program.

```json
{"mode":"baseline","run":1,"cycles":3,"pc":3,"registers":126,"flags":12,"ram":"0000000000000000"}
```

`run` starts at 1. The four state fields use the [layout above](#state-layout). The native runner includes the following measurements in every complete record.

### Timers and rates

| Field | Interpretation |
|---|---|
| `wall_s` | Elapsed seconds from entry to the run through optional disk cache saving. Includes setup, prediction, verification, compilation when needed, and execution |
| `compile_s` | Time to emit, compile, load and resolve a new module. Zero when a module already exists or the JIT stays idle |
| `verify_s` | Live JIT equivalence checks from the handoff state. General Layer 2 work is part of `wall_s` |
| `jit_s` | Generated function time after live checks, including analytical evaluation in `exact_state` |
| `eff_ghz` | `cycles / wall_s / 1e9`, measured in billions of architectural cycles per second. The engine returns zero in `exact_state` or for a nonpositive interval |
| `speedup_vs_3ghz` | `eff_ghz / 3`, relative to a model retiring one instruction per cycle at 3 GHz. Zero in `exact_state` |

The monotonic wall timer excludes process launch, ROM input, output formatting and cleanup. The three narrower timers cover portions of the total. For a repeat series report compilation separately and take warm samples from later runs. A disk cache can also warm between repeats. State explicitly whether you used one. A throughput record describes this ROM, path, compiler and host. Use the [electrical solver](Engine.md#electrical-reference) for electrical quantities.

### Cycle accounting

Use these identities to reconcile each record. Every term on the right counts guest cycles. The first equation applies to scalar, native and Hyper runs. In `exact_state` all three jump counters are zero and `skipped_cycles` holds the analytical debit. The second equation holds in every mode.

```text
skipped_cycles = l2_cycle_jumped + l2_affine_jumped + l3_cycles_skipped
cycles = scalar_cycles + spec_committed + l4_jit_cycles + skipped_cycles
```

| Field | Meaning |
|---|---|
| `scalar_cycles` | All steps under `--baseline`, or the residual steps after a certified recurrence |
| `spec_committed` | Guest transitions committed through the speculative verifier, including the corrected transition on each miss |
| `l4_exact_rounds` | Complete first returns evaluated by the exact module, including individually evaluated stride and stream edges. Zero in other modes |
| `l4_edge_rounds` | Subset of exact rounds evaluated individually by modular-stride and stream queries, including queries entirely resolved by individual edges |
| `l4_edge_cycles` | Guest clocks charged for those edges. Already included in `skipped_cycles` in exact mode |
| `l4_stream_bytes` | Published stream index payload in bytes for the loaded module. Excludes compiler, code, loader and process overhead |
| `l4_stream_build_ns` | Nanoseconds charged to the module's stream index construction. This value persists on warm calls |
| `l4_stream_probes` | Projected steps used to locate an incoming phase in the stream index, per call |
| `l4_stream_history` | Earlier positions inspected for historical field reconstruction, per call |
| `l4_jit_cycles` | Generated execution including its per-instruction tail, excluding cycles evaluated analytically |
| `l2_cycle_jumped` | Complete periods covered by accepted recurrence certificates |
| `l2_affine_jumped` | Guest steps covered by accepted increment certificates |
| `l3_cycles_skipped` | Total guest steps covered by full-state and sliced dispatches |
| `skipped_cycles` | Sum of jumps and reuse, or analytical cycles in `exact_state` |

The three round and edge counters first appeared in v3.6. In `exact_state`, subtract `l4_edge_cycles` from `skipped_cycles` to get the cost of all remaining exact work. Subtract `l4_edge_rounds` from `l4_exact_rounds` for the corresponding traversal count. Each nonempty group has at least one guest clock per traversal. [Worked example](Exact.md#reading-the-clock-ledger).

The four `l4_stream_*` fields first appeared in v3.7. Each is an unsigned diagnostic value separate from the guest-clock totals. A fresh module builds the index on demand. Its build time and size persist until the module is released. Read [the indexed example](Exact.md#variable-cost-linear-recurrences) to distinguish a cold call, a warm lookup and a query priced one traversal at a time.

The v3.8 CLI supplies the number of remaining `--repeat` calls, including the current one, to the demand estimator. Library clients can call `jit_expect_queries(&module, remaining)` before each comparable group. The hint applies to the whole module and defaults to one. `jit_stream_kind(&module)` returns 0 before publication, 1 for an enumerated full period, 2 for a subspace index or 3 for periodic components. Both methods require a live module. No hint is necessary for correctness.

For a strict, one-million-cycle run of `lfsr32.rom` with the default batch size, the tested build committed 4,131 verified steps and 995,869 JIT steps. All jump and reuse counts were zero. A native-only run charges the entire million to `l4_jit_cycles`. Both runs finish with PC 9, registers `0x471D`, flags 6 and RAM `0000000081da7dfd`.

### Verification and cache diagnostics

| Field | Meaning |
|---|---|
| `l1_online_updates` | Transition-learning events from corrected predictions |
| `l2_cycle_certs` | Number of accepted whole-state recurrence certificates |
| `l2_proof_cycles` | Scalar transitions spent replaying candidate periods, including unsuccessful completed proofs. This counts extra work outside the guest budget |
| `l2_affine_certs` | Accepted increment certificates |
| `l2_spec_batches` | Batches submitted to the speculative verifier |
| `l2_avx512_chunks` | Complete 16-transition chunks evaluated with AVX-512F. Scalar builds report zero |
| `l2_spec_hit_pct` | 100 times the total correct prefix lengths divided by total predicted transitions. Zero when no predictions ran |
| `l2_rollbacks` | Batches that encountered a first mismatch. Later predictions in those batches contribute to the denominator above |
| `cache_loaded` | A disk cache passed validation and loaded at the start of this run. It may contain entries for other ROMs |
| `l3_hits` | Successful full-state dispatches |
| `l3_probe_hits` | Successful exact-key lookups, including internal composition probes and full-state dispatches |
| `l3_slice_hits` | Successful masked dispatches |
| `l3_compositions` | Successful joins of two consecutive full-state records of the same size |
| `l3_max_k` | Largest full-state exponent seen. A record of exponent k spans $2^k$ steps. The initial value is zero |

The cache can record many successful probes during construction and serve zero transitions. A verified prediction miss commits one corrected transition before the next batch. To audit elapsed guest cycles use the accounting identities, leaving diagnostic counts out of both sums.

### Check a stream

This example checks the mode, cycle budget, skip counters and final state of two independently reset runs.

```sh
build/hyper_cpu --rom roms/lfsr32.rom --cycles 1000000 --no-skip --repeat 2 > build/strict.jsonl
python3 -B - <<'PY'
import json
from pathlib import Path

rows = [json.loads(line) for line in Path("build/strict.jsonl").read_text().splitlines()]
assert len(rows) == 2
for index, row in enumerate(rows, 1):
    assert row["run"] == index and row["mode"] == "hyper_v3"
    assert row["cycles"] == 1_000_000
    assert row["spec_committed"] + row["l4_jit_cycles"] == row["cycles"]
    assert all(row[k] == 0 for k in ("skipped_cycles", "l2_cycle_jumped", "l2_affine_jumped", "l3_cycles_skipped"))
    assert all(row[k] == 0 for k in ("l4_exact_rounds", "l4_edge_rounds", "l4_edge_cycles",
                                     "l4_stream_bytes", "l4_stream_build_ns", "l4_stream_probes", "l4_stream_history"))
    state = row["pc"], row["registers"], row["flags"], int(row["ram"], 16)
    assert state == (9, 0x471D, 6, 0x81DA7DFD)
    print(index, row["wall_s"], row["compile_s"], row["jit_s"])
PY
```

## Embedding in C

```sh
make lib
make example
```

Start with [the C example](../examples/embed.c) and [the aggregate header](../include/hyper_id4.h). Use the headers and static library from the same build. Keep the product's relative directory layout for includes. The scalar operations are inline in [id4_state.h](../include/id4_state.h).

### Reset, run and resume

The following standalone client stops between the move and addition, checks the intermediate state, then runs the final instruction. It also compares the final state with the scalar interpreter. Save the snippet as `build/resume.c`.

```c
#include <stdint.h>
#include <stdio.h>
#include "hyper_id4.h"

int main(void) {
    const uint8_t image[] = {0x97, 0xA4, 0x11};
    Id4Rom rom;
    Id4JitModule mod = {0};
    Id4State state = id4_state_zero();
    Id4State ref = state;
    id4_rom_init(&rom, image, sizeof image);
    if (!jit_compile_rom(&mod, &rom)) return 1;

    mod.fn(&state, 2);
    int ok = state.pc == 2 && state.regs == 0x77 && state.flags == 0 && state.ram == 0;
    mod.fn(&state, 1);
    for (int i = 0; i < 3; ++i) ref = id4_step_rom(ref, &rom);
    ok = ok && id4_state_eq(state, ref);
    printf("PC %u  registers %04X  flags %X\n",
           (unsigned)state.pc, (unsigned)state.regs, (unsigned)state.flags);
    jit_free(&mod);
    return ok ? 0 : 1;
}
```

```sh
cc -std=c17 -O3 -Iinclude build/resume.c build/libhyper_id4.a -fopenmp -lm -ldl -o build/resume
build/resume
```

Expected output is `PC 3  registers 007E  flags C`. The second call receives a **relative** budget of one. The CLI takes an absolute count from reset on every run. To fork a run in C, copy the four-field `Id4State` value and call the same function on each independent copy.

### Ownership and limits

| Resource | Create or seed | Use and release |
|---|---|---|
| `Id4State` | `id4_state_zero()` or a valid snapshot | Pass by value to scalar helpers. Native functions update a supplied state in place. Compare with `id4_state_eq` so structure padding stays out of equality checks |
| `Id4Rom` | `id4_rom_init(&rom, image, len)` | The helper copies and zero-pads bytes and computes an identity. It caps lengths at 256. Validate a nonempty source and exact size before calling it. Treat the result as immutable |
| `Id4JitModule` | Zero-initialize and check the Boolean result from `jit_compile_rom` | `fn` is tied to that ROM. A zero-length call leaves state unchanged. Call `jit_free` after the last use and before reusing the module object |
| `TimeSkipOracle` | `oracle_init` allocates visit storage and initializes the predictor | Use one per execution context. `oracle_reset_run` clears learned state and retains cumulative counters. `oracle_free` releases visit storage |
| `VerifierStats` | Zero-initialize the counters | The verifier accumulates into a caller-supplied object. Pass a null stats pointer if the measurements are unnecessary |
| `SpacetimeCache` | `stcache_init` with a power-of-two capacity of at least 64 | Insert only verified transitions. [One cache per ROM](Engine.md#sliced-records) can improve slice hit rates. Use separate instances for concurrent writers. `stcache_free` releases both tables |

Use `jit_compile_rom` for native execution or `jit_compile_exact` for [exact state queries](Engine.md#exact-state-queries). A successful compilation makes the function callable. Read the [query counters](Exact.md#reading-the-clock-ledger) with `&module` on the invoking thread after a query. The two module getters `jit_stream_bytes` and `jit_stream_build_ns` describe index ownership and initialization cost across calls. The CLI adds live equivalence checks to every JIT handoff. In an embedded application, the caller decides when to compare results with the scalar model. Use a separate state for comparisons so a test call cannot consume the application's budget. The generated code lives until module release. Its temporary pathname has already been unlinked when compilation returns.

The [component tests](../tests/test_components.c) show how to handle a prediction miss, retrain the affected instruction and reset a predictor.

The structs holding allocation pointers and dynamic library handles each require a single owner. Copying them by value duplicates those pointers. Share only immutable ROM data between independent runs. Keep mutable state, prediction buffers, statistics and cache writes synchronized or separate. Use the [engine contracts](Engine.md) when integrating the lower-level layer APIs directly.

## Troubleshooting

| Symptom | Check |
|---|---|
| The result differs by one instruction | Read PC as the next address. Calculate each taken offset from the address of its branch. Check the requested stop against the instruction trace |
| A branch fires after a zeroing load | Distinguish LDI from LD. LDI retains all flags. LD recomputes Z and N |
| A raw ROM gives a different answer from hex | Check that the file contains bytes. ASCII text `97` in a binary file encodes the two bytes `39 37` |
| A strict run shows no JIT cycles | Check the 4,096-cycle handoff threshold and the remaining budget of at least 500,000. Use `--jit-only` to exercise compilation on short inputs |
| JIT compilation fails | Check `gcc` on PATH, free space and executable mappings under `/tmp`, plus dynamic loader support. Isolate the issue with `--no-skip --no-jit` |
| The cache always loads cold | Check the path, file format, permissions and integrity. The engine can replace a rejected cache on a subsequent successful save |
| A short exact run reports only edge work | A stream query can price individual returns before a long job first builds the index. Inspect `l4_stream_bytes` and subtract `l4_edge_cycles` from `skipped_cycles` |
| Small jobs take unexpectedly long | Compare `compile_s`, `verify_s` and `jit_s`. Start with one OpenMP thread. The first JIT run includes code generation |
| An AVX-512 build fails on a second machine | Rebuild locally with `make clean` and `make`. Both the executable and the generated module target the build host |

## Maintenance map

Use the catalog to find a component’s contract, source location and test. The lookup commands return JSON and check the index against source first. Work from the product root.

```sh
python3 -B -m tools.atlas --list
python3 -B -m tools.atlas id4_step
python3 -B -m tools.atlas verifier_certify_and_jump_affine
python3 -B -m tools.atlas --opcode E4
python3 -B -m tools.atlas --rom lfsr32
python3 -B -m tools.atlas --option=--no-skip
python3 -B -m tools.atlas --field skipped_cycles
python3 -B -m tools.atlas --field l4_edge_cycles
python3 -B -m tools.atlas --field l4_stream_history
python3 -B -m tools.atlas jit_stream_bytes
python3 -B -m tools.atlas plan_controller
python3 -B -m tools.atlas certify_stride
make sdk-check
```

A change to instruction semantics can affect all of the following. Use this list to plan the corresponding tests.

1. [Scalar transition](../include/id4_state.h), [assembly metadata](isa.py) and [independent reference](../reference/ID4-3G/verify/id4.py).
2. [Prediction rules](../layer1/oracle.c), [SIMD verifier and certificates](../layer2/verifier.c) and [read/write masks](../layer3/spacetime_cache.c).
3. [Event cascades](../layer4/cascade.h), [finite controllers](../layer4/controller.h), [modular strides](../layer4/stride.h), [stream certification](../layer4/stream.h), [stream emission](../layer4/stream_emit.h), [packed carries](../layer4/carry.h) and [affine powers](../layer4/linear_exact.h).
4. [Generated instruction bodies](../layer4/jit_compiler.c), [symbolic lowering](../layer4/packed_loop.h) and the state layout shared across the dynamic library boundary.
5. [Test programs](../tests/test_all.py), [workload oracles](../benchmarks/workloads.py), the switch contract and electrical reference for the affected ROMs.

Recheck compatibility with any persisted cache before reusing it after a semantics change. Follow [release checks](Release.md) to refresh the catalog, run the suites and build a portable source package.
