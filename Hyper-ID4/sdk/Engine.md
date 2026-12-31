# Hyper-ID4 v3.8 · Execution engine

**[Field guide](README.md) · [Component catalog](Parts.md) · [Machine index](catalog.json) · [Exact queries](Exact.md) · [Programming](Programming.md) · [Release checks](Release.md)**

For a ROM $R$, let $F_R(s)$ mean [one scalar instruction](../include/id4_state.h) at the PC in state $s$. A host asking for $n$ cycles expects $F_R^n(s)$. This contract includes RAM, every register, PC and all four flags. It applies at any stop, even one instruction inside a branch path. Running $a$ cycles and then $b$ cycles on the result must produce the same state as running $a+b$ cycles from the original state.

A ROM stays fixed throughout a run. The instruction stream has no external input, asynchronous interrupts or observable I/O between stops. Those properties let Hyper-ID4 reuse verified transitions and combine computations whose intermediate values remain internal. A debugger that needs each intermediate state can use the [SDK trace](Programming.md) or call `id4_step_rom` for each instruction.

| Layer | Owns | Implementation |
|---|---|---|
| 0 | Independent reference checks and electrical measurements | [Silicon bridge](../layer0/silicon_kernel.py) |
| 1 | Candidate recurrences, increments and state predictions | [Oracle](../layer1/oracle.c) |
| 2 | Admission of jumps, speculative transition checks and recovery | [Verifier](../layer2/verifier.c) |
| 3 | Reuse and composition of verified transitions | [Cache](../layer3/spacetime_cache.c) |
| 4 | Generated native execution from any PC | [Compiler](../layer4/jit_compiler.c) and [loop optimizer](../layer4/packed_loop.h) |

## Dispatch order

[The runner](../src/hyper_cpu.c) owns the state, the count of committed cycles and the remaining budget. `--baseline` runs the scalar transition for the whole budget. `--jit-only` hands the entire budget to a checked module from reset. `--exact` hands the budget to a separately compiled module with analytical evaluation enabled. Ordinary Hyper mode considers the following paths in order. Each successful path replaces the current state, advances the committed count and starts the next decision with a fresh remaining budget.

1. **Full-state reuse.** With caching enabled and at least two cycles remaining, look for the largest cached power of two that fits. After a hit, try composing another entry at the same size.
2. **Sliced reuse.** The same budget check permits a cache lookup using the current PC's recorded dependencies.
3. **Period certificate.** Record the state and cycle number. A repeat can trigger independent scalar replay of the proposed period. A success consumes the entire remaining budget, including its scalar remainder.
4. **Native handoff.** When the JIT is enabled, at least 4,096 cycles have committed and at least 500,000 remain, use the JIT for the balance. A previous batch can cross the threshold. The handoff state includes everything committed so far.
5. **Increment certificate.** With at least eight cycles remaining, test a proposed affine loop. A success consumes an integral number of traversals.
6. **Speculative batch.** Predict up to the configured size or the remaining budget, whichever is smaller. Check the transitions. Commit a verified prefix and correct the first miss if present.

`--no-skip` disables steps 1, 2, 3 and 5. Add `--no-jit` to isolate step 6. Each run creates fresh Hyper tables for the paths it uses. Repeats can share compiled code within one process. A disk cache can carry full-state transitions into another run. The [record fields](README.md#output-record) show which paths took effect.

## Electrical reference

Layer 0 gives developers several independent ways to check a state. Ordinary Hyper execution runs the digital model. Electrical checks occur when requested through the bridge or the anchor suite.

| Check | What it establishes | Scope |
|---|---|---|
| [Instruction reference](../reference/ID4-3G/verify/id4.py) | A Python transition using separate register and RAM arrays | Digital states at selected or consecutive steps |
| [Switch contract](../reference/ID4-3G/tests/switch_id4.py) | Symbolic agreement between the ideal switch topology and the specified transition under the test's clock and held-state assumptions | One transition across 101 binary inputs |
| [Modified nodal analysis](../reference/ID4-3G/cpu_mna.c) | A numerical solution for the sampled 2,626-transistor circuit | Requested ROM, model geometry and trace length |

### From switches to sampled states

The switch test has 92 prior state bits, eight instruction bits and one reset bit. A binary decision diagram represents all $2^{101}$ assignments. The test checks three phases with defined held nodes, including the RAM access and store assumptions in [the switch model](../reference/ID4-3G/tests/switch_id4.py). Under the modeled reset signal PC, registers and flags clear while stored RAM persists. Hyper-ID4 starts a fresh run with all RAM zero. The suite also compares concrete vectors, checks the generated circuit header and tests detection of a deliberate open circuit.

The [bus generator](../reference/ID4-3G/cpu_bus.h) uses 1,000 intervals per nominal 3 GHz clock period. Each interval is one third of a picosecond. Fetch begins at step 355 following startup. The solver samples from step 0 through step $355+1000n$ inclusive for $n$ program cycles. The `address` and `instruction` fields identify the byte executed. The `pc` field gives the next address. Voltage sensing compares each bit to 0.5 V. Reported state margin subtracts the required 0.3 V distance from that threshold.

Build the reference once, then check the same addition used in the [first run](README.md#first-run).

```sh
make -C reference/ID4-3G build/cpu_mna
python3 -B - <<'PY'
from layer0.silicon_kernel import anchor_check

image = bytes.fromhex("97 A4 11")
expected = dict(pc=3, registers=126, flags=12, ram=0)
result = anchor_check(image, 3, expected)
assert result["match"]
print(result["analog_state"], result["margin_V"], result["peak_kcl_A"])
PY
```

`anchor_check` expects RAM as an integer. Convert CLI output with `int(row["ram"], 16)`. The bridge reads the solver's newline-delimited JSON from standard error and checks solver success and peak absolute current residual at or below $5 \times 10^{-13}$ A. Use `run_analog_mna(image, n, matched=False)` to select the nominal geometry. The default selects the matched geometry. The result is a pair of per-cycle records and a final summary. Keep traces bounded because the bridge buffers the solver output. The [reference bus](../reference/ID4-3G/cpu_bus.h) limits runs to $\lfloor (2^{64}-1-1000)/1000 \rfloor$ cycles to fit the step count.

`calibrate_energy_macromodel()` groups the 17-instruction calibration trace by high opcode nibble and averages supply energy and heat in femtojoules. Switching activity depends on state and operands. A mean for this short trace estimates that fixture's cost. A new program requiring energy figures should run against the numerical solver.

`make anchors` runs the [cross-check suite](../tests/test_anchors.py). The bundled subset supplies its own reference files. To select another compatible checkout, set `ID4_DIR` before importing the bridge or running the target.

## Predictions

The [oracle](../layer1/oracle.h) proposes work. Each path has its own acceptance rule. Predicting a plausible instruction outcome alone cannot advance architectural time.

### Recurrence and increment candidates

The visit table holds 32,768 entries. A complete-state hash chooses a starting slot. Up to 16 linear probes compare full states. An earlier matching entry at time $t_0$ and a strictly later visit at $t_1$ propose period $P=t_1-t_0$. The table updates the time on a later match. A saturated probe window replaces the home slot. Eviction can delay discovery of a recurrence.

The increment detector stores the last observation per PC. A revisit within 64 cycles qualifies for further inspection when RAM agrees and exactly one register changed. The proposed delta is the new nibble minus the old one modulo 16. The verifier applies the stronger conditions in [increment certificates](#increment-certificates).

### Predicting a sequence

Allocate `k + 1` states and put the known entry in `pred[0]`. The SDK's supported batch range is 1 through 256. `oracle_predict_batch` fills the remaining states in order. For a new PC, the initial guess advances PC by one, except that JMP uses the signed target immediately. Data and flags stay as they were. A corrected prediction teaches the rule for that PC, including operand fields and any signed offset. The learning hook uses the actual input and output of the first missed transition.

For a learned conditional branch, 24 decision stumps use fixed feature selections and thresholds. Each stump chooses one of two trainable weights by a less-than-or-equal comparison. The feature vector has ten entries in this order.

| Index | Value |
|---|---|
| 0, 1 | Z and C |
| 2, 3 | High opcode nibble and active condition bit |
| 4, 5, 6 | R0, R1 and R2 |
| 7 | Low four bits of branch history |
| 8 | PC |
| 9 | Per-PC branch bias shifted from −4 through +4 into 0 through 8 |

Let $z$ be the sum of the 24 selected weights. The predictor uses $p=1/(1+\exp(-z))$ inside the interval $[-12,12]$. Outside it, the implementation uses 0.000006 or 0.999994. At $p \ge 0.5$ the guess takes the branch. Each batch updates a local history as it predicts successive steps. On a corrected conditional branch, the learning hook derives $y$ from whether the actual next PC differs from ordinary fall-through. Offset +1 makes both destinations identical. The learner treats that observed destination as fall-through.

Each selected weight gains $0.6(y-p)/24$ on that update. The per-PC bias moves by one toward the observed outcome and saturates at ±4. The persistent history shifts in the observation. Correctly predicted transitions can commit without visiting the learning hook. The CLI begins with fresh model weights on every repeat.

## Verification

The [verifier interface](../layer2/verifier.h) exposes two jump certificates and one speculative batch checker. The CLI credits guest time only for accepted work. Use zero-initialized `VerifierStats` to track events across calls.

### Period certificates

A proposed period must fit the remaining budget, with $1 \le P \le 65{,}536$. The verifier executes $P$ scalar steps from the current state and compares all four fields to the entry. If $F_R^P(s)=s$, determinism gives

$$
F_R^{qP+r}(s)=F_R^r(s),\qquad 0\le r<P.
$$

The certificate works for any valid return period, including multiples of a shorter period. The implementation replays the residual $r$ steps from the entry. Its output parameter `out_jumped` gives the total advance $qP+r$. The output counter `l2_cycle_jumped` credits $qP$ and `scalar_cycles` credits $r$. The extra replay of $P$ transitions goes to `l2_proof_cycles` even when the comparison fails.

```sh
build/hyper_cpu --rom roms/fib.rom --cycles 1000 --no-cache --no-jit
build/hyper_cpu --rom roms/fib.rom --cycles 1000 --no-skip --no-jit
```

For the first command with the default batch size, 135 verified steps reach a repeated state. A replay of 120 transitions validates the proposed period. The remaining 865 steps consist of seven full periods and 25 scalar steps. The budget reconciles as $135+840+25=1000$. The second command commits all 1,000 steps through the verifier. Both produce PC 5, registers `0x0D8D`, flags 4 and RAM `0xD`.

### Increment certificates

An affine proposal describes a candidate one-register increment. The verifier accepts a path of 2 through 64 instructions only when the first byte is ADD to the proposed register from a **different** register holding 1 and the proposed delta is 1. Let $v$ be the initial destination value, $L$ the proposed loop length and $B$ the remaining budget. The proposed traversal count is

$$
m=\min(15-v,\lfloor B/L\rfloor).
$$

At least two traversals must fit. The verifier sets the destination to $v+m-1$ in a temporary state, executes the ADD, then accepts only NOP and control-flow opcodes along the rest of the path. PC must return to the entry exactly at step $L$.

Every included ADD produces a value in 1 through 15. Z and C are clear throughout the control-flow portion. JZ and JC can inspect only those two flags. N and V may change, and the last ADD computes their final values. The source register, other registers and RAM stay fixed. These conditions make each included traversal follow the same path. The certificate credits $mL$ cycles. A wrap, RAM write or second arithmetic operation requires a different path through the engine.

```sh
build/hyper_cpu --hex '91 A4 90 11 D2 FE F0' --cycles 48 --spec-k 1
```

After three setup instructions, one complete traversal reaches PC 3 again with R0 equal to 1. The three-instruction loop increments R0, tests Z and jumps back. Fourteen more traversals reach 15. The record shows six verified instructions, 42 affine cycles, PC 3, registers `0x001F` and flags 4.

A useful regression case is `91 A4 95 A8 90 22 D5 12 11 2F DB F0`. A general arithmetic loop can take a different branch on an interior value even if its first and last traversals agree. [The regression test](../tests/test_all.py) checks the exact state at cycle 89. The required PC is 11 and the register word is `0x0510`.

### Speculative batches and recovery

Let `pred[0]` hold the known state and `pred[1..k]` the guesses. The verifier computes the independent transitions `actual[i] = F(pred[i])` for $0 \le i < k$. It compares each result with `pred[i+1]`, then scans for the first mismatch in program order.

| Outcome | Commit | Next state | Information retained |
|---|---:|---|---|
| Every prediction matches | k | `pred[k]` | Complete verified trace |
| First mismatch at zero-based i | i + 1 | `actual[i]` | Correct prefix, missed input, predicted successor and corrected successor |

Induction establishes that the first missed input is still a reachable state. The correction commits exactly one transition from it. Discard the remaining guesses. When `i = 0`, the engine still makes one step of progress. The returned `first_miss_idx` and miss fields are meaningful only on a failed prediction in a valid batch.

A batch of 64 with a first miss at index 12 contributes 12 hits, 64 predictions, 13 committed cycles and one rollback. Later lane comparisons cannot certify reachability once an earlier input diverges. This is why the prediction percentage measures correct prefixes.

### Vector and thread boundaries

`verifier_step16_avx512` receives 16 complete states. The AVX-512F implementation gathers the addressed instruction and candidate load digit for each lane. The PC, packed register word, flags, instruction and load value occupy separate vectors of 16 32-bit elements. Lane-specific shifts extract operands. Opcode masks select arithmetic results, register destinations, flag updates and branch deltas. A store writes the low nibble of the **input** register word to the addressed RAM digit in that lane.

The batch checker processes complete groups of 16 and a scalar remainder. With OpenMP enabled, at least four complete groups activate a statically scheduled parallel loop. The first-miss scan follows the parallel loop. A build without AVX-512F evaluates the 16 inputs with the scalar reference. The CLI constrains $k$ to 256, allowing the verifier to keep temporary results on the stack. Use that same bound for embedded clients.

[Batch tests](../tests/check_batch.c) cover rollback positions and partial groups. [Instruction tests](../tests/test_avx512.c) compare vector and scalar results across the opcode space. To inspect the verifier in isolation, run the following commands and compare the state fields.

```sh
OMP_NUM_THREADS=1 build/hyper_cpu --rom roms/counter12.rom --cycles 12819 --no-jit --no-skip --spec-k 63
OMP_NUM_THREADS=2 build/hyper_cpu --rom roms/counter12.rom --cycles 12819 --no-jit --no-skip --spec-k 64
```

## Transition reuse

The [cache interface](../layer3/spacetime_cache.h) handles two kinds of records. Every record belongs to a ROM identity and carries an exponent $k$ representing $2^k$ transitions. In the full table, k = 0 means one step. The CLI allocates 262,144 full-state slots, 65,536 slice slots and one slice profile per PC when caching is active.

### Full-state records

A full key consists of the ROM hash, the complete entry state and the exponent. The value is the complete exit state. The ROM hash covers the padded 256-byte image. A short image and the same image with explicit trailing zeros have the same transition function and hash. The table probes up to 16 slots and compares all key fields. A fully occupied probe window can replace the home slot on insertion.

Write $T_k(s)=F_R^{2^k}(s)$. If the table contains $T_k(a)=b$ and $T_k(b)=c$, then

$$
T_{k+1}(a)=T_k(T_k(a))=c.
$$

This is the composition rule in [the cache implementation](../layer3/spacetime_cache.c). Seed it with verified steps. The direct insertion API accepts the state pair supplied by its caller. An incorrect seed can affect later composed values. During normal execution the runner inserts verified one-step pairs and tries successive compositions up to exponent 24, stopping on the first missing pair. A first-miss correction can seed its own chain up to exponent 20. Ordinary dispatch tries a further composition after a successful full lookup.

A successful period certificate can also seed the table. The runner walks the period into a temporary ring of $P$ states starting at the entry. For each $k$ from 1 to 50, the state at ring index $2^k \bmod P$ supplies the exact exit for that entry and exponent. This work can benefit a later run through a saved cache.

| Call | Effect |
|---|---|
| `stcache_lookup` | Probe for a specific exponent from 0 through 60. A successful probe increments the internal hit count |
| `stcache_lookup_max` | Search downward for the largest fitting exponent from 60 or the highest seen, whichever is smaller, through 1. A hit records a full dispatch and its guest cycles |
| `stcache_try_compose` | Probe both halves and insert a result at k + 1 if both exist and k is below 60 |
| `stcache_lookup_slice` | Try the active profile for this PC. A hit records a slice dispatch and its guest cycles |

For an embedded diagnostic that should leave the dispatch accounting unchanged, use `stcache_lookup`. The two dispatch calls charge cycles on a successful return. Consume the returned state and advance by `UINT64_C(1) << k` in the same operation.

### Sliced records

**One live cache per ROM can improve hit rates.** A C host can use the same cache for several ROMs in sequence. They share one active read profile per PC. Recording a trace for one image can displace the profile used by another. Both insertion and lookup check whether the trace reads the incoming flags, even when the key's flag value is zero. The CLI isolates runs. Disk files carry the full-state table alone.

The [mixed-ROM regression](../tests/test_slices.c) records four steps from reset on image `D2`, then four on image `00` in the same cache. The first image tests Z at PC 0. The second image leaves a profile that ignores flags. A four-step lookup on the first image from PC 0 with Z set now returns a miss. Scalar execution takes the branch to address 2 and finishes at PC 5.

A slice allows reuse when part of the machine differs. Supply `stcache_record_slice_trace` with verified states at every boundary, including both endpoints. The array has $2^k+1$ entries, with $2 \le k \le 8$. The CLI looks for batches or prefixes with at least four verified steps. It considers the first state and points where PC decreases. It chooses 16 steps if available, then 8 or 4 as space permits.

For registers and RAM, the recorder builds an input mask A and a write mask W. Start both at zero. For each instruction with read mask R and write mask D, apply the following updates in order. Each selected nibble occupies four adjacent bits of its mask.

```text
A = A OR (R AND (NOT W))
W = W OR D
```

The input key retains reads before the first write. A later read from a nibble already written by the trace depends on the intermediate value. The entry PC always participates in the key. The recorder treats the flags as a group. An instruction preserving part of the flags while updating the rest reads and writes that group. A branch that inspects flags also counts as a read. A trace reading all register and RAM bits from entry gives no useful data reduction and the recorder omits it.

Consider four steps from address 0.

```sh
build/hyper_cpu --hex '93 A4 11 C5' --cycles 4 --baseline
```

The image sets R0 to 3, copies it to R1, adds them and stores 6 at RAM address 5. R0 and R1 receive values before their first reads. ADD sets every flag. The slice has empty input masks for registers, RAM and flags. Its register write mask is `0x00FF`. Its RAM write mask is `0x0000000000F00000`. It supplies the low register byte `0x36`, RAM digit 5 equal to 6, flags 0 and next PC 4. R2, R3 and all other RAM digits come from the caller.

A successful lookup reconstructs each packed output with the stored masked value O and the caller's packed value X.

```text
result = (X AND (NOT W)) OR O
```

The stored exit PC always replaces the caller's PC. Flags come from the stored exit when the trace wrote them. A profile selects one exponent and input mask set per entry PC. A recorded trace at an equal or larger exponent can replace that choice. A lookup tests the selected profile against up to eight slots. A profile miss returns control to the dispatcher. [The slice test](../tests/test_slices.c) varies unobserved digits and checks the reconstructed results against scalar replay.

### Disk format

Use a dedicated file in a trusted directory. Cache files contain transitions that the caller authorizes the engine to reuse. The payload checksum detects accidental damage. The reader relies on the file's provenance for the correctness of the transitions and on a 64-bit hash for ROM identity. Keep separate cache files for independent experiments. Delete or rotate the cache when changing instruction semantics.

```sh
build/hyper_cpu --rom roms/fib.rom --cycles 1000000000037 --cache build/fib-demo.cache --repeat 2
```

With a new path the first run starts cold and saves its table. A successful second load sets `cache_loaded`. Compare final state fields on both rows. The dispatch counts can differ. The disk format includes full-state transitions only. Each process rebuilds slices and predictor state in memory.

All multibyte integers use most-significant byte first. The file size in bytes for $n$ records is $17 + 33n + 8$.

| Offset | Bytes | Contents |
|---|---:|---|
| 0 | 8 | ASCII `HID4STC3`, value `0x4849443453544333` |
| 8 | 8 | Record count |
| 16 | 1 | Largest k in the file, or zero for an empty table |
| 17 | 33 per record | ROM hash (8), entry state (12), k (1), exit state (12) |
| 17 + 33n | 8 | FNV-1a checksum over every preceding byte |

A serialized state occupies exactly 12 bytes. The first eight hold RAM, followed by the two-byte register word, one byte for PC and one for flags. C structure padding stays outside the file. Sort records strictly by their first 21 bytes. The checksum begins at `0xcbf29ce484222325`. XOR in one byte at a time and multiply by `0x100000001b3` modulo $2^{64}$ after each XOR.

The reader checks magic, count against capacity, exact size, checksum, index order, valid flag nibbles, exponent range and the maximum exponent before inserting any records. The CLI treats a rejected file as a cold start. A save writes to a temporary file in the destination directory, flushes, synchronizes the file and renames it. Concurrent writers operate independently. The last successful rename determines the next reader's file. [Cache tests](../tests/test_cache.c) cover corrupt records, truncation, dispatch and reconstruction.

## Native compilation

The [JIT interface](../layer4/jit_compiler.h) exposes two compile functions, a module containing a callable native function and a release function. Its entry point has the type `void (*)(Id4State *, uint64_t)`. The module captures one padded ROM image at compile time. Each invocation reads the caller's actual PC, registers, flags and RAM.

### Compiler requirements

[The emitter](../layer4/jit_compiler.c) creates a private directory beneath `/tmp`, writes a C translation unit, invokes `gcc -O3 -march=native -shared -fPIC`, then loads the result locally with immediate symbol resolution. It removes the temporary paths after the build and resolves `id4_jit_exec` from the loaded object. GCC must be available on PATH at runtime even if the host application used a different C compiler. The temporary filesystem must be writable and permit executable mappings.

The generated C uses GCC label addresses for dispatch and a GNU inline assembly compiler barrier inside packed loops. The loaded module and caller must agree on the C layout of `Id4State`. Release the module after its last call. The [C example](../examples/embed.c) checks every step of the sample addition.

### Live handoff check

Before consuming the native budget, the CLI starts a scalar reference and separate native trials from the exact handoff state. It compares PC, registers, flags and RAM after 1, 15, 16, 31, 32, 33, 47, 64, 65, 127, 256 and 4,097 instructions. These checks can run further than a short requested budget. Their work contributes to `verify_s` and leaves the caller's entry state intact. A failure stops the run.

These stops exercise key dispatch boundaries. The additional [JIT tests](../tests/test_jit.c), [branch programs](../tests/test_regions.c), [gate tests](../tests/test_logic.c) and [generated-code checks](../tests/test_codegen.py) broaden coverage to varied ROMs, initial states, guards, aliases and partial iterations. Each individual live check covers a finite prefix.

### Ordinary execution

The generator marks address zero, branch targets and branch fall-through addresses. It builds two labels per possible PC. With a positive remaining budget of at most 32 the function enters the per-instruction path. Above 32 it enters the fast path. A zero-length native call returns immediately.

- **Fast path.** Accumulate up to 16 instructions into a block. Destination labels and branches bound that block. Keep register values in local variables, debit the exact block cost, then select the successor using the new remaining budget. An unconditional jump consumes a cycle, including a jump to itself.
- **Per-instruction path.** Execute one instruction and decrement the budget at each step. On the last instruction choose the exact successor PC, including the target of a taken branch. A partial packed iteration also enters this path and can leave a tail larger than 32 for a long region.
- **Return.** Write the packed register word, RAM, PC and flags back to the host. A later call can start at any of these successor addresses.

### Finding loop headers

[The loop pass](../layer4/packed_loop.h) builds a graph over all 256 PCs of the padded ROM. Each ordinary instruction has a fallthrough edge. An unconditional jump has one destination and a conditional includes both possible successors. Targets and fallthrough use modulo-256 addresses. A sequence of forward jumps can return through address 255. An 8-bit PC can also close a loop by falling through the last byte.

The compiler computes reachability along nonempty paths. A PC belongs to a cycle when it can reach itself. Mutually reachable PCs form a strongly connected component. A component is closed if every possible successor stays inside it. The graph includes PCs that only a caller-supplied start may visit.

Candidate order favors components reachable from reset. Within each reachability class it tries entries from other components and PC zero, then joins, explicit targets and remaining cyclic PCs. For a reachable destination, the entry classification ignores edges from unreachable components. A reset trace of up to 256 steps breaks ties by first visit. Remaining ties use address order. Rejected headers leave alternate candidates available. Static reachability admits both outcomes of a conditional even when only one can occur on a particular run.

[The planner](../layer4/jit_compiler.c) installs at most one region per component. Register guards and proofs of the first-return transition remain separate requirements. A successful region entry becomes a dispatch boundary even at an ordinary fallthrough PC. The native path can use packed balanced regions, carry chains, bounded variable-cost regions and short loops. [Exact evaluation](Exact.md) includes affine powers, modular arithmetic, event cascades, finite controllers and streams. The module can emit one stream. A stream candidate needs a closed component containing a RAM load and a conditional. Several independent components can receive other kinds of plans.

### Discovering a fixed-cost loop

The balanced pass considers cyclic PCs of closed components. It follows two possible PCs, one instruction per level, including the branch instructions themselves.

1. Both PCs start at the header. An ordinary instruction advances its PC. An unconditional jump uses its signed target.
2. A conditional is eligible when both PCs agree. Follow the taken target and fall-through in parallel until they meet. A new conditional during that split ends the attempt.
3. Require both paths to return together to the original header. Reject a premature visit to a previously explored address. The result must include a conditional, cost at least four instructions and fit within 256 levels.

A region can contain many successive splits and joins. Its length L is the number of guest instructions on each complete traversal. Exact mode can also find a fixed price after lowering the full first-return graph. This requires a positive constant equal to the proven length bound and zero weights on every input and computed gate. Affine evaluation then requires its usual data and register proofs.

The compiler follows the actual reset path for up to 256 instructions, including conditional branches and jumps, to propose register constants for a candidate header. LDI supplies a value and MOV propagates one. Other writes invalidate their destinations. Failure to reach the header discards the proposals. Any register written anywhere in the region loses its prefix assumption. A second symbolic lowering pass can specialize registers proven constant on return. The generated entry checks every assumption against the caller's live values, a full traversal's budget and valid four-bit flags. Failed guards use ordinary execution.

### Compiling the data path

The loop pass models the 64 RAM bits, 16 register bits and four flags as 84 Boolean signals. Its control-flow walk already determines the PC at each program point. It assigns signal identifiers 0 and 1 to constants, 2 through 85 to input bits, and 86 through 2,047 to expressions. An expression represents AND, OR or XOR of two earlier signals. The builder orders operands, folds constant and identity cases, cancels simple XOR pairs and reuses identical expressions. Exhausting this capacity discards the candidate.

For a one-bit addition, let $a$ and $b$ denote the operand bits and $c$ the incoming carry. The compiler forms the exclusive OR $p=a\oplus b$, writes $p\oplus c$ and passes $(a\land b)\lor(p\land c)$ to the next bit. SUB complements the source and begins with carry one. The XOR of the carry entering bit 3 and the carry leaving it gives V. Updating the symbolic flag signals allows later branches to use the exact predicate from their instruction boundary.

When two paths join, each output bit is selected by the saved branch predicate. For taken value T, fall-through value F and predicate q, the output is

$$
F \oplus \big(q \land (T \oplus F)\big).
$$

This can fold to a single signal when both arms agree. The compiler may evaluate expressions for both sides. It charges the guest cost of a single traversal. The absence of externally visible operations within the loop makes this selection possible.

The emitter groups RAM bits moving the same distance into one shift and a mask. One source bit feeding several positions can be expanded to a word with unsigned `0 - bit` and then masked. A region touching only RAM addresses 0 through 7 can operate on a 32-bit word. The upper half is preserved on return. Higher accesses select the 64-bit form. The generated loop consumes the previous iteration's state, subtracts L and passes its budget through a compiler barrier each time. A complete traversal returns to the header. A nonzero remainder uses the per-instruction path from the header.

### Experimental v3.3 paths

The frozen v3.3 experiment introduced the variable-path planner. The v3.8 build retains these paths. The original balanced compiler still has first choice. For short loops with one conditional exit, the compiler holds touched RAM digits in locals, evaluates the branch, commits each dirty digit and debits the number of instructions through the exit. It can reconstruct the flags at the exit when an ADD or SUB is the last flag writer and precedes that branch.

For more complex paths, the planner starts at a candidate in a strongly connected component of the instruction graph. It replaces every return to that header with a terminal node. It finds the first instruction common to both arms of a branch by computing postdominators. Each arm receives a copy of the incoming state. At the join, the compiler selects all 84 state bits under the original predicate. A nested branch contributes to the cost only on paths that reach it. The debit equals the all-fall-through base plus the weighted predicates selected on this trip. An upper bound controls entry and reentry. The exact debit controls the remaining budget. Partial paths use the ordinary single-step code.

Inner loops can be expanded when symbolic execution proves a finite return within the planner limits. The limits are 32 nested decisions, 1,024 instruction visits during lowering, 2,048 Boolean slots and an upper bound of 256 guest instructions per complete trip. Unsupported shapes fall back to ordinary execution. A second guarded pass can specialize registers whose output is constant on all paths. A failed guard keeps the ordinary path available.

The compiler groups equal-weight RAM bits using population count and aligns independent bit operations into word masks. When a complex expression depends on at most four inputs, the emitter can pack its truth table into one 64-bit constant, with four bits per result. A single output flag can use up to six inputs. These constants describe parts of one iteration, including the branch cost. Each native trip reads its own input state and performs one update. A compiler barrier preserves the budget dependency between successive trips.

For arithmetic graphs, a separate pass tests whether cutting the return edge leaves an acyclic graph. If it does, a digit-level emitter keeps RAM nibbles and condition flags in native integer locals, follows the selected control path and counts each instruction visited. Its main body begins with room for two maximum-length trips. It always leaves enough budget for another complete trip. A second copy runs the final complete trips with the ordinary bound, so the host compiler can discard intermediate flag work that the next trip overwrites. An exact partial tail still uses single-step labels. Arithmetic inside a bounded inner cycle retains the Boolean path.

With ID4_AUDIT, generated modules that contain a variable-cost kernel export id4_dynamic_rounds and id4_dynamic_cycles. Include the dynamic cycle count alongside id4_region_cycles and id4_plain when reconciling the requested budget. The separate short-loop pass increments id4_plain once per instruction. The CLI reports all these paths under l4_jit_cycles.

### Worked example · LFSR32

The [86-byte ROM](../roms/lfsr32.rom) places 1, 7, and 4 in R1, R2, and R3. After nine setup instructions it has PC 9, R0 equal to 2 and RAM equal to 2. The compiler discovers nine conditional branches along a 59-instruction round. The [captured C](../results/codegen/emitted.c) names the packed function `region_9`. Its guard checks the three invariant registers. Signal `b33` represents input RAM bit 31.

For the 32-bit word x in the low half of RAM, the packed result is

```text
outgoing = (x >> 31) & 1
next = ((x << 1) & 0xFFFFFFFE) XOR ((0 - outgoing) & 0x00400007)
```

The mask follows from the ROM's shifts, carries and conditional XOR operations. The JIT derives the transformation by following those instructions. [The independent workload model](../benchmarks/lfsr.py) uses the recurrence to calculate expected states at arbitrary test boundaries.

With a native-only budget of 5,000,000,000, nine setup instructions leave 4,999,999,991 cycles. Division by 59 gives 84,745,762 complete iterations and 33 residual instructions. The final state is PC 60, registers `0x4718`, flags 6, RAM `0xC8C4727A`. The visible register value and flags depend on stopping partway through a traversal.

```sh
build/hyper_cpu --rom roms/lfsr32.rom --cycles 5000000000 --jit-only --no-skip
```

The ordinary CLI exposes the total budget handed to the JIT. For an internal count use `make codegen`. The [audit harness](../tests/test_codegen.py) captures the generated native module, then compiles a second copy of the emitted source with `ID4_AUDIT` enabled. That copy maintains three counters.

| Counter | Scope |
|---|---|
| `id4_rounds` | Complete packed iterations |
| `id4_region_cycles` | Sum of guest instruction counts over those iterations |
| `id4_plain` | Instructions in ordinary fast blocks and per-instruction tails |

Check that the last two counters sum to the native budget for the invocation. Reset counters between trials. The counters are module-level diagnostic state, so run instrumented calls serially. The timing path uses the normal build. Compare the [native assembly](../results/codegen/native.asm), [counted assembly](../results/codegen/counted.asm) and [audit results](../results/codegen.txt) from the recorded run. Compiler versions and target features can change the native instructions.

## Packed increment and decrement

The [carry planner](../layer4/carry.h) accepts 4 to 16 consecutive RAM nibbles in increasing order. Each stage loads R0, adds or subtracts an invariant unit register, stores R0 to the same cell and may complement R0 before the branch. A continuing edge must reach the next stage. Return paths consist of NOPs and unconditional jumps to the head. Each path has a positive bounded cost. The unit register is guarded on entry. Its identity, the operation, the width, the first RAM cell, the return costs and final register and flag values come from the ROM.

The instruction grammar restricts the data read at each stage. Given the guard, a stage depends on one digit. The compiler runs that stage on every possible digit and checks the write and outgoing edge. Propagation must occur exactly on 15 for addition or zero for subtraction. This rule excludes extra dependencies, including cancellation between two registers that happened to have equal values in test inputs. A failed recognition leaves the ordinary compiler available.

Native mode performs one unsigned word update per trip. Counting trailing zero bits in the old value (borrow) or its complement (carry), divided by four, gives the final stage index. A set bit at the start of the highest digit caps the index and makes the count defined on full wrap. The cost table debits this trip. Recover the last pre-update word by reversing one update modulo the field size, then use the final stage table to recover R0 and flags. Masked insertion preserves adjacent cells. A partial trip runs instruction by instruction.

## Exact state queries

Call `jit_compile_exact(&module, &rom)` on an empty module, check success, then call `module.fn(&state, cycles)`. Read [the six per-call counters and two module diagnostics](Exact.md#reading-the-clock-ledger) on the same thread before the next call. Each callback resets per-call counters, including a zero budget. Stream index size and construction time remain associated with the module. A native module reports zero. Finish with `jit_free(&module)`. The SDK and CLI return the analytical debit as `skipped_cycles` in `exact_state` mode. The CLI sets both throughput fields to zero. Dispatch, preflight and compilation can dominate individual requests.

For a packed field of width $w$ digits let $t_i$ denote the total cost when the highest digit touched is $i$, numbered from zero. Set $b=x$ for addition and $b$ to the bitwise complement of $x$ for subtraction. Each threshold of $16^i$ is crossed once in a full block of that many updates. The low digits of $b$ give the initial phase. Summing the cost differences that apply to each update gives

$$
C(k)=k t_0+\sum_{i=1}^{w-1}(t_i-t_{i-1})\left\lfloor\frac{k+(b\bmod 16^i)}{16^i}\right\rfloor.
$$

Every additional round costs at least one cycle. Even with decreasing table entries, the sum strictly increases. For a nondecreasing price schedule with maximum at most sixteen times its minimum, the compiler uses a fixed-point estimate and bounded correction. Equal prices use division. The general path uses binary search with widened cumulative costs. See [clock inversion](Exact.md#packed-carry-and-borrow). Native and exact paths share the final-state reconstruction. The residual budget is smaller than the cost of the next round.

For a fixed-cost region the [affine planner](../layer4/linear_exact.h) traces the inputs of changed outputs through the Boolean circuit. The live input set must fit in 64 bits and its next values must each be an XOR of input bits and a constant. Guarded registers must remain invariant. With live input $u$, the reduced transformation is $Au+b$ over binary arithmetic. Composition squares it to $A^2u+Ab+b$. The compiler builds 64 powers by squaring. The evaluator selects powers using the bits of the requested whole-round count, reserving a full final round to regenerate other outputs, including nonlinear flags. The tail executes normally. A resumed call can enter at any instruction. A short-loop trace crossing a planned entry yields to that entry in exact mode.

The weighted planner in [jit_compiler.c](../layer4/jit_compiler.c) examines recurrent components after balanced regions. It reserves certified packed chains and considers specialized representations. [Cascades](../layer4/cascade.h) propagate event counts through independently verified nibble machines. [Strides](../layer4/stride.h) combine an odd modular word update with an additive observer. [Controllers](../layer4/controller.h) enumerate every projected first return and compose weighted powers. The [exact query guide](Exact.md) gives selection rules, budgets, memory bounds, state reconstruction and example commands. When the general flow pass lowers a variable-cost loop, exact mode can install one [stream certificate](../layer4/stream.h) per module before native arithmetic or packed loop emission. The [emitter](../layer4/stream_emit.h) retains a native path. See [clock inversion and recovery](Exact.md#variable-cost-linear-recurrences).

The observation boundary is the architectural state at an integer cycle. Analog trajectories, I/O events, instruction traces, energy, external interrupts and changing ROM contents lie outside these substitutions. Use a trace or the electrical solver when the observation requires it.

## Change checklist

| If you change | Exercise | Inspect |
|---|---|---|
| A branch condition or flag rule | Scalar, SDK trace, vector lanes, JIT and circuit anchors | Taken and untaken paths, stale flags, equal operands, PC wrap |
| A predictor feature or weight | [Batch tests](../tests/check_batch.c) and [stress suite](../tests/stress.py) | First mismatch, correction, committed state and counts |
| A jump admission rule | [Affine tests](../tests/check_affine.c) and [regression ROMs](../tests/test_all.py) | Interior branch changes, wrap and short remaining budgets |
| A cache key or footprint | [Slice tests](../tests/test_slices.c) and [disk cache tests](../tests/test_cache.c) | Read-before-write masks, unwritten fields, cache version and integrity |
| Native code generation | [Logic tests](../tests/test_logic.c), [regions](../tests/test_regions.c), [code generation](../tests/test_codegen.py) | Guard failures, all tail lengths, split calls and full state |
| The state contract or ABI | All paths above and the [C example](../examples/embed.c) | Packed field widths, generated C layout, serialized schema, Python result validation and ROM identity |

Follow the [release procedure](Release.md) to regenerate the index and run the corresponding package checks.
