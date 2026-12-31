BENCHES = {
    "components": ("tests/test_components.c", "make build/test_components && ./build/test_components", "State packing and the lifetime of C objects"),
    "adapter": ("tests/test_catalog.py", "python3 -B -m unittest tests.test_catalog", "State and energy fields in the electrical adapter"),
    "anchors": ("tests/test_anchors.py", "make anchors", "Reference instruction traces, electrical samples and the switch contract"),
    "dispatch": ("tests/test_all.py", "make engine-test", "CLI options, validation, loop regressions and end states"),
    "affine": ("tests/check_affine.c", "make build/check_affine && ./build/check_affine", "Loop certificates and exact period accounting"),
    "batch": ("tests/check_batch.c", "make build/check_batch && ./build/check_batch", "Batch lengths and rollback boundaries"),
    "simd": ("tests/test_avx512.c", "make build/test_avx512 && ./build/test_avx512", "Scalar agreement for all 256 instruction bytes"),
    "cache": ("tests/test_cache.c", "make stress", "File integrity, composition and accounting"),
    "slices": ("tests/test_slices.c", "make build/test_slices && ./build/test_slices", "Trace reuse with changed input bits"),
    "jit": ("tests/test_jit.c", "make build/test_jit && ./build/test_jit", "Generated code against the scalar evaluator"),
    "exact": ("tests/test_exact.py", "make all && python3 -B -m unittest tests.test_exact", "Exact state queries, entry guards and accounting for evaluated clocks"),
    "logic": ("tests/test_logic.c", "make build/test_logic && ./build/test_logic", "Boolean operators, arithmetic and branch joins"),
    "regions": ("tests/test_regions.c", "make build/test_regions && ./build/test_regions", "Branch shapes, register guards and resuming at arbitrary stops"),
    "codegen": ("tests/test_codegen.py", "make codegen", "Native and counted kernels with altered ROMs and exact cycle budgets"),
    "python": ("tests/test_sdk.py", "make all && python3 -B -m unittest tests.test_sdk", "Assembly, disassembly, tracing and native execution")
}


GROUPS = [
    ("State", "include/id4_state.h", "components", [
        ("id4_state_zero", "Start a new execution.", "PC = registers = flags = RAM = 0",
         "The reset state occupies four fields. The first instruction comes from ROM address zero."),
        ("id4_rom_init", "Build the immutable image used by the interpreter, cache and compiler.", "length = min(len, 256)",
         "Supply a valid data buffer. The C helper truncates excess bytes and zero-fills unused locations. The hash covers the full padded image. The command line separately enforces a size of 1 to 256 bytes."),
        ("id4_get_reg", "Read one of the four working registers.", "R[i] = (regs >> (4*i)) & 15",
         "Pass an index from 0 to 3. R0 occupies the least significant nibble."),
        ("id4_set_reg", "Replace one register and return the new packed word.", "R[i] = val & 15",
         "Assign the result back to the register word. Index bounds are the caller’s responsibility."),
        ("id4_get_ram", "Read a single memory cell.", "M[a] = (ram >> (4*a)) & 15",
         "Addresses run from 0 through 15. Address 15 occupies bits 60 through 63."),
        ("id4_set_ram", "Write one memory cell while preserving adjacent nibbles.", "M[a] = val & 15",
         "Pass an address from 0 through 15 and keep the returned 64-bit word."),
        ("id4_step", "Execute a supplied instruction against a copy of the state.", "PC' = (PC + delta) mod 256",
         "The default delta is one. Taken branches and jumps use a signed low nibble relative to the instruction’s own address."),
        ("id4_step_rom", "Fetch and execute one byte from the padded image.", "next = id4_step(s, rom->bytes[s.pc])",
         "Each invocation advances one architectural cycle. Zero padding executes as NOP instructions."),
        ("id4_state_eq", "Compare two complete architectural states.", "equal = same RAM, registers, PC and flags",
         "This comparison ignores C structure padding. A repeated address alone gives insufficient evidence for a cycle."),
        ("id4_mix64", "Disperse a word across hash buckets.", "right shifts = 30, 27, 31",
         "The two multiplications use unsigned 64-bit wraparound. The result is a lookup aid."),
        ("id4_state_hash", "Compute the state contribution to a lookup key.", "meta = regs | (pc << 16) | (flags << 24)",
         "The mixer combines the packed metadata with the full RAM word. The cache also checks the state fields.")
    ]),
    ("Silicon", "layer0/silicon_kernel.py", "anchors", [
        ("certify_silicon_contract", "Run the bundled switch-level consistency check.", "summary = final JSON line from tests.switch_id4",
         "The subprocess runs in the selected ID4-3G reference tree. Set ID4_DIR before importing this module to select another tree."),
        ("run_analog_mna", "Drive the transistor solver with a short binary ROM.", "records, summary = per-cycle records, final solver record",
         "Build cpu_mna first. The matched geometry is the default. The routine checks solver success and peak current residual."),
    ]),
    ("Silicon", "layer0/silicon_kernel.py", "adapter", [
        ("anchor_check", "Compare the last electrical capture with an expected processor state.", "match = got == expected_state",
         "Supply integer pc, registers, flags and ram fields. The result includes voltage margin, peak residual and accumulated supply and heat energies."),
    ]),
    ("Silicon", "layer0/silicon_kernel.py", "anchors", [
        ("calibrate_energy_macromodel", "Estimate mean energy by instruction family from a calibration ROM.", "opcode = instruction >> 4",
         "Each family gets supply and heat means in femtojoules. These measurements describe the calibration sequence and geometry.")
    ]),
    ("Prediction", "layer1/oracle.c", "components", [
        ("oracle_init", "Allocate the state history and initialize the branch predictor.", "visit capacity = 32,768",
         "Pass unused storage and check the boolean result. Each run needs its own mutable predictor."),
        ("oracle_reset_run", "Begin a fresh observation history while retaining allocated storage.", "history, visits, PC rules, weights and back edges reset",
         "Proposal and update counters remain cumulative. Record their starting values when reporting per-run differences."),
        ("oracle_free", "Release the predictor’s allocated history.", "visits = NULL",
         "The caller owns the outer object. Reinitialize it before collecting another history."),
        ("oracle_observe_and_check_cycle", "Look for the same complete state at an earlier cycle.", "candidate period = current cycle - previous cycle",
         "The table probes up to 16 positions and updates the recorded visit. A candidate still requires a full period replay."),
        ("oracle_check_affine_loop", "Propose a repeated loop with one changing register.", "delta = (new digit - old digit) mod 16",
         "The PC must recur within 64 cycles with unchanged RAM and exactly one changed digit. The verifier imposes stronger restrictions."),
        ("oracle_predict_batch", "Fill a speculative run starting at a known state.", "pred[0] = entry, pred[1..k] = predictions",
         "Allocate k + 1 states. Pass the same ROM and batch to the verifier before committing any step."),
        ("oracle_learn_transition", "Update the rule for one program address after a missed prediction.", "rule index = before.pc",
         "Use the actual successor returned by the verifier. For conditional branches this also trains the stumps, the bias and the branch history.")
    ]),
    ("Prediction", "layer1/oracle.c", "dispatch", [
        ("init_gbdt", "Initialize the fixed splits for the online branch model.", "24 stumps, learning rate 0.6",
         "Each stump selects a feature and threshold. Both leaf weights start at zero."),
        ("extract_branch_features", "Build the ten input values for branch scoring.", "Z, C, opcode, selected flag, R0, R1, R2, history & 15, PC, bias + 4",
         "The selected flag is Z for JZ and C for JC. The final field maps the signed bias into 0 through 8."),
        ("gbdt_predict_prob", "Map a sum of leaf weights to a probability.", "p = 1 / (1 + exp(-score))",
         "Scores beyond the interval from −12 through 12 use fixed endpoint approximations."),
        ("gbdt_update_online", "Adjust one leaf per stump from an observed branch.", "step = learning rate * (taken - p) / 24",
         "The feature value selects the left leaf at or below the threshold and the right leaf above it."),
        ("oracle_predict_one", "Predict a single instruction using the local rule for its PC.", "taken if p >= 0.5",
         "An unseen address follows a direct jump or advances one byte. The caller supplies temporary branch history for the batch.")
    ]),
    ("Verification", "layer2/verifier.c", "affine", [
        ("verifier_certify_and_jump_cycle", "Replay a proposed period and check all state fields before advancing.", "F^period(entry) = entry, tail = remaining_cycles mod period",
         "Periods range from 1 through 65,536. On success out_jumped covers the whole remaining budget. Statistics separate whole periods, the scalar tail and proof work."),
        ("verifier_certify_and_jump_affine", "Advance a bounded run of identical one-digit increments.", "iterations = min(remaining_cycles / loop_len, 15 - start)",
         "The loop begins with ADD of a distinct register holding one. Only NOP and control flow may follow. The result stays nonzero without carry, keeping conditional branches fixed. At least two full iterations must fit.")
    ]),
    ("Verification", "layer2/verifier.c", "batch", [
        ("verifier_check_speculative_batch", "Commit the longest verified prefix and correct the first wrong transition.", "committed = k on success, first_miss_idx + 1 on failure",
         "Supply k + 1 states beginning with the true entry. CLI batches contain 1 through 256 transitions. A failed batch returns the missed input, prediction and exact successor.")
    ]),
    ("Verification", "layer2/verifier.c", "simd", [
        ("verifier_step16_avx512", "Evaluate one instruction for each of sixteen input states.", "out[i] = id4_step_rom(in[i], rom)",
         "Each lane reads its own PC and RAM. AVX-512F builds evaluate the batch with vector operations. Other builds evaluate the lanes serially.")
    ]),
    ("Cache", "layer3/spacetime_cache.c", "cache", [
        ("stcache_init", "Allocate full-state and masked-state transition tables.", "capacity = 2^n, n >= 6",
         "Pass the actual number of entries. The slice table has its own capacity of 65,536. Check success before use."),
        ("stcache_free", "Release both transition tables.", "table = slices = NULL",
         "The caller owns the descriptor. Initialize it again before the next use."),
        ("stcache_key_hash", "Select the initial bucket for a full-state transition.", "key inputs = ROM hash, complete state, exponent k",
         "The lookup also checks the stored fields after probing the bucket."),
        ("stcache_insert", "Record an already verified transition.", "exit_state = F^(2^k)(entry), 0 <= k <= 60",
         "The caller supplies the true exit. A matching key replaces its value. A full 16-slot probe window evicts the first entry in that window."),
        ("stcache_lookup", "Probe the full-state table for a specific exponent.", "steps = 2^k",
         "Internal probes update the hit and miss counters. A successful lookup can also supply the midpoint for composition."),
        ("stcache_lookup_max", "Dispatch the longest cached full-state transition fitting a budget.", "1 <= k <= 60, 2^k <= max_steps",
         "Search proceeds downward from the largest observed exponent. A successful dispatch increments the skipped-cycle count."),
        ("stcache_try_compose", "Join two contiguous transitions with equal lengths.", "2^k + 2^k = 2^(k+1)",
         "The first exit becomes the exact key for the second lookup. Both keys must use the same ROM hash. Composition itself advances zero guest cycles.")
    ]),
    ("Cache", "layer3/spacetime_cache.c", "slices", [
        ("slice_key_hash", "Select a candidate bucket from the observed input footprint.", "key inputs = ROM hash, PC, k, masked registers, RAM and flags",
         "Read masks determine the input fragments. A candidate still needs the stored entry checks."),
        ("instr_rw_masks", "Record the possible reads and writes of a single instruction.", "one nibble = four mask bits",
         "The flag group travels as one unit. Logic and shift instructions can preserve earlier flag bits and therefore read the group."),
        ("stcache_record_slice_trace", "Compile the input dependencies and output writes of a verified trace.", "input mask |= reads & ~earlier_writes",
         "Pass 2^k + 1 consecutive states with k from 2 through 8. Record whether the trace reads incoming flags. The PC profile keeps the longest recorded exponent and its masks. A separate cache for each ROM reduces profile contention."),
        ("stcache_lookup_slice", "Apply a cached trace while preserving the caller’s untouched bits.", "new word = (current & ~write_mask) | stored_output",
         "The selected trace must fit the budget. Match entry PC, ROM, exponent, read masks, incoming flag dependency and input fragments. The record supplies the exit PC.")
    ]),
    ("Persistence", "layer3/spacetime_cache.c", "cache", [
        ("stcache_save", "Persist full-state transitions in canonical key order.", "17-byte header + 33 bytes per record + 8-byte checksum",
         "Use a dedicated trusted cache path. A save omits slice profiles, predictor history and counters."),
        ("stcache_load", "Validate a file before merging full-state entries into a live cache.", "expected magic = HID4STC3",
         "The reader checks file size, checksum, key order, exponents and flag bounds. It trusts the transition semantics of a well-formed file."),
        ("put_u64", "Write one unsigned word in network byte order.", "byte i = (x >> (56 - 8*i)) & 255",
         "The destination needs eight writable bytes."),
        ("get_u64", "Read one unsigned word in network byte order.", "x = (x << 8) | next byte",
         "The caller must provide eight readable bytes."),
        ("put_state", "Serialize the four state fields in a fixed order.", "bytes = 8 RAM + 2 packed registers + 1 PC + 1 flags",
         "The file stores the two-byte packed register word in big-endian order and omits host padding."),
        ("get_state", "Rebuild a processor state from its 12-byte record.", "registers = (p[8] << 8) | p[9]",
         "The surrounding file reader validates lengths and flag ranges."),
        ("checksum", "Detect accidental damage to stored bytes.", "sum = (sum XOR byte) * 0x100000001b3 mod 2^64",
         "The calculation covers the header and records. Cache files must originate from a trusted producer."),
        ("compare_keys", "Order cache records by their serialized lookup keys.", "key bytes = 8 + 12 + 1",
         "Compare the ROM hash, entry state and exponent. The loader requires strictly increasing keys."),
        ("file_size", "Bound an allocation before reading or writing records.", "bytes = 25 + 33 * count",
         "A count exceeding capacity or the host allocation range returns zero."),
        ("write_atomic", "Stage a replacement beside the destination file.", "write, flush, sync, close, rename",
         "A failed write removes the temporary file. With concurrent writers the last successful rename wins.")
    ]),
    ("Compiler", "layer4/jit_compiler.c", "jit", [
        ("jit_compile_rom", "Compile the padded ROM and load its native entry point.", "256 fast labels + 256 single-step labels",
         "Pass unused module storage. Check for success before invoking fn. The compiler creates a private directory in /tmp, calls GCC and loads the shared object before removing its files."),
        ("compile_module", "Generate and load one module for the requested execution policy.", "exact = false for native runs, true for state queries",
         "Both modes share the guarded dispatch and instruction tail. Exact modules also expose thread-local round and cycle counters. Each invocation resets these counters, including a zero-cycle call."),
        ("jit_free", "Unload native code after all calls have finished.", "dl_handle = NULL, fn = NULL, ready = false",
         "All copies of the function pointer expire when the module unloads."),
        ("emit_op_body", "Translate the data effects of one ROM byte to C statements.", "destination = (instruction >> 2) & 3",
         "Arithmetic wraps at four bits. The surrounding emitter supplies PC movement, cycle debit and control flow."),
        ("arithmetic_bound", "Decide whether a complete arithmetic trip has acyclic control flow.", "longest = 1 + max(successor lengths)",
         "Zero leaves the bit-level compiler in charge. The header return is terminal and costs zero after the return instruction."),
        ("emit_digit_op", "Emit native arithmetic, data movement and individual flag updates.", "digit = result & 15",
         "The carry lane is one bit. Negative and overflow occupy their original positions. Conditional instructions read the current zero and carry lanes."),
        ("emit_arithmetic", "Keep nibbles in local integers and count visited instructions.", "cycles remaining >= twice the bound for the main body",
         "The final complete trips use a second copy of the loop. This lets the host discard intermediate flag calculations that later trips overwrite."),
        ("plan_flows", "Select variable-cost loops with disjoint footprints.", "one plan per candidate header",
         "After fixed regions, try a certified RAM carry or borrow chain, then the short-loop and general flow paths. Allocation failure leaves the ordinary path available."),
        ("short_loop", "Follow fall-through control flow to one conditional exit and a backedge.", "3 <= cost <= 32, exactly one conditional",
         "Reject internal repeats and loops outside the budget. Existing packed plans retain priority at their entries."),
        ("write_back", "Commit RAM digits that a compiled loop can write.", "shift = 4 * address",
         "Every touched digit starts with its input value. An early branch preserves digits whose store has yet to execute."),
        ("flush_flags", "Materialize deferred arithmetic flags at either exit.", "sum = lhs + rhs + subtraction",
         "The predicate uses the low nibble or bit four. Restore all four flags from the saved operands and full sum."),
        ("emit_short_loop", "Compile one fall-through loop with a conditional side exit.", "cost = position + 1 at exit or full path length",
         "Every entry has at least 33 cycles available. The tail handles stops inside the last iteration. Delay flags only if ADD or SUB is the final flag writer and precedes the branch."),
        ("jit_time", "Read elapsed host time during native compilation.", "seconds = tv_sec + tv_nsec * 1e-9",
         "This clock uses CLOCK_MONOTONIC. Subtract two readings to measure compilation and loading.")
    ]),
    ("Exact evaluation", "layer4/jit_compiler.c", "exact", [
        ("jit_compile_exact", "Compile a module for state queries at arbitrary clock budgets.", "state after C clocks = C applications of the guest transition",
         "Pass unused module storage. On success call fn with the input state and budget, then inspect jit_evaluated_cycles before the next query. Unrecognized regions use native execution. Release the loaded module with jit_free."),
        ("jit_evaluated_cycles", "Read the guest clocks covered by mathematical evaluation in the last call on this thread.", "0 <= evaluated <= requested clocks",
         "The count excludes ordinary execution and partial instruction tails. Read it on the calling thread while the exact module is loaded. A native module, null argument or inactive module returns zero.")
    ]),
    ("Exact evaluation", "layer4/linear_exact.h", "exact", [
        ("emit_linear_exact", "Derive a recurrence over GF(2) from one balanced round.", "T(x) = A x XOR b, T²(x) = A² x XOR A b XOR b",
         "Every changed output contributes its input dependencies. Accept 1 through 64 recurrent bits with affine next values and invariant guards. For q complete rounds with q >= 2, apply q - 1 rounds by binary powers. The final ordinary round reconstructs all other outputs before any partial tail.")
    ]),
    ("RAM carry and borrow", "layer4/carry.h", "exact", [
        ("return_length", "Count a side exit back to a RAM loop header.", "cost = number of NOP and JMP instructions before the header",
         "Mark the visited addresses. A data operation, conditional branch or path exceeding 255 instructions returns the rejection sentinel 256."),
        ("certify_carry", "Check a chain of adjacent RAM digits with one guarded unit operand.", "4 <= digits <= 16, Rsrc = 1, outgoing digit = (incoming digit ± 1) mod 16",
         "Restrict each stage to a load, ADD or SUB, store, optional NOT and branch. Evaluate all 16 incoming digits with the scalar ISA to check the store and branch, and record the exit flags and R0. The complete-round cost includes the return path."),
        ("emit_carry", "Emit packed RAM updates, guest costs and final state recovery.", "word after k rounds = (word ± k) mod 16^digits",
         "Native execution takes one unit step and charges its observed propagation depth. Exact evaluation counts boundary crossings and searches for the largest affordable k. Both modes use the previous word to recover R0 and flags, preserve other RAM digits and return unused clocks to the instruction tail.")
    ]),
    ("Loop analysis", "layer4/packed_loop.h", "regions", [
        ("branch_to", "Compute a relative branch target from the current address.", "target = (pc + signed low nibble) mod 256",
         "The displacement range is −8 through +7, including a self-branch at zero."),
        ("after", "Follow an instruction with a single known successor.", "JMP takes its target, ordinary instructions advance one byte",
         "The discovery pass handles conditional forks before calling this helper."),
        ("writes", "Identify which register an instruction may change.", "bit i set means Ri can change",
         "Both LD and LDI write R0. The set of writes across every arm constrains which entry constants survive."),
        ("entry_constants", "Propagate immediate loads and moves from reset to a possible loop header.", "guard[i] = known digit or -1",
         "Any control transfer in the prefix discards these facts. Only read-only registers retain constants. Runtime guards recheck their values on entry."),
        ("accessed_bits", "Bound the RAM width needed for a memory access.", "LD or ST uses 4 * (address + 1) bits",
         "Other operations return zero. The loop tracks the maximum over both sides of every fork."),
        ("discover", "Trace one loop at matching instruction depths on both branch arms.", "4 <= length <= 256, forks >= 1",
         "Both arms must return to the header together. Early revisits and nested forks before a join reject the candidate. Ordinary JIT execution remains available.")
    ]),
    ("Logic", "layer4/packed_loop.h", "logic", [
        ("gate", "Fold constants and share a pair of Boolean inputs.", "a XOR a = 0, a AND a = a, a OR a = a",
         "Inputs use canonical order. Wires 0 and 1 represent constants. Exceeding the 2,048-slot limit marks the graph unusable."),
        ("lower_op", "Apply one data instruction to the current bit expressions.", "84 bits = 64 RAM + 16 registers + 4 flags",
         "Addition propagates a carry through four bits. Overflow is the XOR of the carry into and out of the sign bit. Subtraction complements its second operand and starts with carry one."),
        ("lower_region", "Join the symbolic outcomes of equal-cost paths.", "output = fallthrough XOR (predicate AND (taken XOR fallthrough))",
         "The predicate is the flag at the fork. Each arm can subsequently change the flags used at later forks.")
    ]),
    ("Native emission", "layer4/packed_loop.h", "codegen", [
        ("simple_inputs", "Recognize a constant, RAM wire or pairwise XOR of those inputs.", "0 and 1 are constant wires",
         "Other sources retain their individual bit expressions."),
        ("scatter_input", "Align one set of bit operands to their destination lanes.", "shift = destination - source",
         "Build a mask per distance, including repeated sources and constant contributions."),
        ("map_flow", "Compute control flow through the first return to the header.", "post(v) = {v} union the intersection of successor sets",
         "Node 256 terminates a trip. Every reachable node must have a route to it. The closest common postdominator supplies a branch join."),
        ("lower_span", "Compile one interval between a fork and its join.", "debit = base + sum(weight × active predicate)",
         "Both paths begin with the same wiring. Join the effects of the selected path. Recursion, instruction growth and gate allocation have independent bounds."),
        ("compile_flow", "Construct a bounded variable-cost round and its entry conditions.", "minimum available budget = largest compiled path bound",
         "A second lowering pass can specialize registers proven to leave a round with constant values. The emitter checks each such assumption on entry."),
        ("emit_cell", "Reduce a complex function to one host constant.", "16 four-bit outputs or 64 single-bit outputs",
         "Compute every combination of the selected input bits. For debit functions, factor out a common scale and minimum. The result represents one nibble or the current trip cost."),
        ("emit_cost", "Emit the signed branch contributions for one iteration.", "cost = constant + sum(weight × bit)",
         "A population count combines RAM bits with an equal weight. All terms use the pre-update state."),
        ("emit_packed_ram", "Combine wires that move the same distance into masked shifts.", "displacement = destination bit - source bit",
         "A reused bit expands through unsigned subtraction from zero and a destination mask. XOR combines contributions to the new word."),
        ("emit_kernel", "Emit a native loop that advances one complete guest round per pass.", "cycles' = cycles - actual cost",
         "The 32-bit form preserves upper RAM on exit. The function returns a residual cycle count. Compiling with ID4_AUDIT adds per-round counters."),
        ("plan_regions", "Find candidates from backward jump and branch targets.", "candidate = branch target with signed displacement below zero",
         "Candidates are visited in address order. A header already covered by a previously accepted region is skipped. Exact mode tries an affine recurrence after lowering a balanced region."),
        ("emit_entry", "Guard the fast path and return an exact partial-round state.", "cycles >= length, flags <= 15, all register guards match",
         "An exact round boundary returns at the loop header. A residual budget enters single-step code. A failed guard keeps the ordinary block path.")
    ]),
    ("Execution", "src/hyper_cpu.c", "dispatch", [
        ("main", "Load a single ROM and execute one or more reset runs.", "one JSON line per successful run",
         "Exit codes are 0 for success, 1 for an execution failure and 2 for invalid arguments or ROM input. Repeats can reuse the compiled module."),
        ("engine_run", "Dispatch one execution and reconcile its cycle counts.", "cycles = scalar_cycles + spec_committed + l4_jit_cycles + skipped_cycles",
         "Hyper tries cache dispatch and cycle checks before the JIT handoff. The automatic JIT threshold is 4,096 completed cycles with at least 500,000 left. In exact_state mode, skipped_cycles records mathematical evaluation and l4_jit_cycles records the remaining execution. eff_ghz and speedup_vs_3ghz both report zero."),
        ("engine_time", "Read the host clock for one execution.", "seconds = tv_sec + tv_nsec * 1e-9",
         "The wall interval includes cache load and save, verification and compilation when needed. Argument parsing and printing occur outside this interval."),
        ("number", "Validate a positive decimal command-line quantity.", "accepted values = 1 through max",
         "The zero result marks invalid input. Each caller chooses its field limit."),
        ("hex_nibble", "Decode one case-insensitive hexadecimal digit.", "digit = 0 through 15",
         "A negative result signals a character outside the alphabet."),
        ("parse_hex", "Load a ROM from pairs of hexadecimal digits.", "two digits per byte, most significant first",
         "Whitespace may separate digits. A trailing half-byte, an illegal character or excess data causes rejection."),
        ("read_rom_file", "Copy ROM bytes from a file or standard input.", "1 <= size <= 256",
         "The path - selects standard input. Oversize input, empty input and read failures produce zero length."),
        ("feed_hashlife", "Store verified adjacent transitions and their compositions.", "states needed = count + 1",
         "The driver also records slices of 4, 8 or 16 steps at the start of a batch and at backward transfers when enough steps remain."),
        ("seed_hashlife_from_cycle", "Populate cache entries from a certified periodic orbit.", "exit index = 2^k mod period, k = 1 through 50",
         "The replay buffer holds one period of at most 65,536 states. Failure to allocate the buffer leaves the cache unchanged."),
        ("check_jit", "Validate the generated module at its actual handoff state.", "stops = 1, 15, 16, 31, 32, 33, 47, 64, 65, 127, 256, 4097",
         "A scalar replay provides the expected state at each stop. This is a finite sample. Separate tests cover other starting states and ROMs.")
    ]),
    ("Programming", "sdk/isa.py", "python", [
        ("assemble", "Translate assembly into one binary ROM.", "one emitted instruction = one byte",
         "Relative labels use the branch address as the origin. The assembler checks register numbers, nibble ranges and branch reach."),
        ("decode", "Render a single byte as lossless assembly.", "assemble(decode(b)) = bytes([b])",
         "Ignored operand bits are preserved through explicit operands when needed."),
        ("disassemble", "Render all supplied bytes in address order.", "assemble(disassemble(image)) = image",
         "The output uses one instruction per line. It includes every byte, even those skipped by jumps.")
    ]),
    ("Programming", "sdk/runtime.py", "python", [
        ("trace", "Yield independent instruction records starting from reset.", "one TraceStep per guest cycle",
         "The address and instruction describe the fetch. PC, registers, flags and RAM describe the state after the instruction. Use short traces for debugging."),
        ("run", "Launch the native engine with a checked ROM and cycle count.", "default mode = strict",
         "Choose mode='exact' for a state query. The wrapper checks state ranges and accounts for all cycles. Request verify=True for an independent instruction-by-instruction replay and final-state comparison.")
    ])
]


NAMES = {"engine_time": "now_sec", "jit_time": "now_sec", "engine_run": "run"}


OPTIONS = {
    "--rom": "Read a 1 to 256 byte file. Use - for standard input.",
    "--hex": "Read the ROM as hexadecimal pairs. Choose exactly one of --rom and --hex.",
    "--cycles": "Set the positive cycle budget per reset run, up to 2^64 − 1.",
    "--repeat": "Run from reset 1 through 10,000 times. Default 1. A loaded JIT module persists across runs.",
    "--spec-k": "Propose batches of 1 through 256 transitions. Default 64.",
    "--cache": "Load and save full-state transitions at a trusted file path. Requires Hyper with caching enabled.",
    "--no-cycle": "Disable the period witness and its replay-based jump.",
    "--no-cache": "Disable full-state and masked-state cache dispatch.",
    "--no-affine": "Disable the bounded increment certificate.",
    "--no-skip": "Disable cycle, cache and affine jumps together. Automatic native compilation remains available.",
    "--no-jit": "Disable automatic native compilation. Combine with --no-skip to exercise the verifier alone.",
    "--jit-only": "Compile and run from reset with cycle skipping and cache reuse disabled.",
    "--exact": "Query the state at the requested clock from reset. The exact_state record counts evaluated clocks in skipped_cycles. Use wall_s or jit_s for timing. Select this mode alone, with all skip and cache controls at their defaults.",
    "--baseline": "Execute the scalar transition function once per requested cycle."
}


ROMS = {
    "counter12": ("Three-register counter", "A carry across R0 and R1 reaches R2. The value wraps after 4,096 increments."),
    "counter32": ("Eight-nibble RAM counter", "Carry progresses from RAM address 0 to address 7. A long carry consumes extra instructions."),
    "mix32": ("Counter with a four-bit recurrence", "The counter supplies the long period. Eight extra instructions per increment update a separate nibble in RAM at address 8."),
    "ram64": ("Sixteen-nibble RAM counter", "The first increment touches address 0. The longest carry reaches address 15. A complete period exceeds the CLI cycle limit."),
    "lfsr32": ("32-bit shift register", "Nine setup cycles seed the value 2. Nine data-dependent branch sites preserve the cost of 59 guest cycles per round."),
    "fib": ("Fibonacci modulo 16", "The pair recurs after 24 updates of five instructions. This short cycle exercises repeat detection.")
}


TYPES = {
    "Id4State": "The 92 architectural bits. The flag byte uses its low nibble. Compare fields and preserve packing at C boundaries.",
    "Id4Rom": "The padded 256-byte instruction image, supplied length and lookup hash.",
    "VisitEntry": "A complete candidate state, the cycle of its visit and an occupancy tag.",
    "PcRuleKind": "Transition rule tags. JZ and JC share the branch model.",
    "PcModel": "Operands, displacement and a saturating branch bias for one program address.",
    "GbdtStump": "One fixed feature split and two learned weights.",
    "BackEdgeTrack": "A previous visit used to propose an affine increment.",
    "TimeSkipOracle": "Mutable per-run predictor. Owns the allocated visit table until oracle_free.",
    "SpecVerifyResult": "Committed prefix and final state. Read the miss fields only on a failed prediction.",
    "VerifierStats": "Counters for certified jumps, proof work and speculative batches. Zero before first use.",
    "StCacheEntry": "A full-state transition identified by its image hash, entry and exponent.",
    "SliceEntry": "A transition with masked input dependencies and output writes.",
    "PcSliceProfile": "A per-address exponent and the corresponding read and write masks.",
    "SpacetimeCache": "The two allocated tables, per-PC profiles and cumulative probe statistics.",
    "Id4JitFn": "Native callback. Mutates a complete state for the requested budget. Zero cycles preserves the input.",
    "Id4JitModule": "Ownership of one loaded ROM implementation. Keep the module alive while calling its function pointer.",
    "Wire": "A Boolean term identifier. Zero and one are constants.",
    "Wiring": "Expressions for 64 RAM bits, 16 register bits and 4 flag bits in that order.",
    "Gate": "Two input wires and a commutative Boolean operation.",
    "Logic": "Shared expression table, next free identifier and overflow indicator.",
    "Level": "The taken and fallthrough addresses at one execution depth, with a possible branch predicate.",
    "Entry": "A proven upper bound on round length and four optional guard digits. A zero length disables the entry.",
    "Carry": "Private certificate with the RAM interval, operation, guarded source, address footprint, costs by propagation depth and exit digits with flags.",
    "Flow": "Private compiler state for the postdominators, Boolean gates, region footprint and signed cost weights.",
    "Region": "One candidate loop with its paired paths, used addresses, guard and write footprint.",
    "Config": "Parsed run options for the native command line.",
    "Instruction": "One high-nibble opcode with operand syntax, written flags and operation.",
    "TraceStep": "The fetched instruction and all architectural outputs at one cycle boundary."
}
