# Hyper-ID4 v3.8 component catalog

[Field guide](README.md) · [Machine index](catalog.json) · [Programming](Programming.md) · [Execution](Engine.md) · [Exact queries](Exact.md)

Find any of the 185 functions by name, follow the implementation link, then run the associated check from the product directory. Each command exercises a whole fixture. The C library and inline functions are available through [hyper_id4.h](../include/hyper_id4.h). Internal C names locate implementation details. The Python entries name their defining modules. For local JSON lookup, run the following commands.

```sh
python3 -B -m tools.atlas id4_step
python3 -B -m tools.atlas --rom lfsr32
python3 -B -m tools.atlas --workload hist32
python3 -B -m tools.atlas --opcode E4
python3 -B -m tools.atlas --option=--no-skip
python3 -B -m tools.atlas --option=--exact
python3 -B -m tools.atlas --field skipped_cycles
```

[Instructions](#instructions) · [ROMs](#roms) · [Published workloads](#published-workloads) · [Options](#options) · [Types](#types) · [State](#state) · [Silicon](#silicon) · [Prediction](#prediction) · [Verification](#verification) · [Cache](#cache) · [Persistence](#persistence) · [Compiler](#compiler) · [Exact evaluation](#exact-evaluation) · [Stream certification](#stream-certification) · [Periodic components](#periodic-components) · [Subspace builder](#subspace-builder) · [Stream emission](#stream-emission) · [Stream counters](#stream-counters) · [Event cascades](#event-cascades) · [Finite controllers](#finite-controllers) · [Modular strides](#modular-strides) · [RAM carry and borrow](#ram-carry-and-borrow) · [Loop analysis](#loop-analysis) · [Logic](#logic) · [Native emission](#native-emission) · [Execution](#execution) · [Programming](#programming) · [Checks](#checks)

## Instructions

The high nibble selects an instruction family. The flags column lists the bits the instruction can write. A blank group preserves all flags. Select a family to see its scalar implementation. The machine index lists all 256 encodings, including aliases.

| High nibble | Assembly | Flags | Effect |
|---|---|---|---|
| 0 | [`NOP [n]`](../include/id4_state.h#L90-L90) |  | Advance the PC. All four operand bits are ignored. |
| 1 | [`ADD Rd, Rs`](../include/id4_state.h#L92-L92) | ZCNV | Rd receives Rd + Rs modulo 16. C records carry. |
| 2 | [`SUB Rd, Rs`](../include/id4_state.h#L100-L100) | ZCNV | Rd receives Rd - Rs modulo 16. C is set when Rd >= Rs before subtraction. |
| 3 | [`AND Rd, Rs`](../include/id4_state.h#L109-L109) | ZN | Rd receives Rd AND Rs. |
| 4 | [`OR Rd, Rs`](../include/id4_state.h#L113-L113) | ZN | Rd receives Rd OR Rs. |
| 5 | [`XOR Rd, Rs`](../include/id4_state.h#L117-L117) | ZN | Rd receives Rd XOR Rs. |
| 6 | [`NOT Rd[, Rs]`](../include/id4_state.h#L121-L121) | ZN | Complement the four bits of Rd. Rs is ignored. |
| 7 | [`SHL Rd[, Rs]`](../include/id4_state.h#L125-L125) | ZCN | Shift Rd left once. C receives bit 3. Rs is ignored. |
| 8 | [`SHR Rd[, Rs]`](../include/id4_state.h#L130-L130) | ZCN | Shift Rd right once with zero fill. C receives bit 0. Rs is ignored. |
| 9 | [`LDI n`](../include/id4_state.h#L135-L135) |  | Load the immediate nibble n into R0. |
| A | [`MOV Rd, Rs`](../include/id4_state.h#L138-L138) |  | Copy Rs into Rd. |
| B | [`LD n`](../include/id4_state.h#L141-L141) | ZN | Load RAM[n] into R0. |
| C | [`ST n`](../include/id4_state.h#L146-L146) |  | Store R0 into RAM[n]. |
| D | [`JZ offset`](../include/id4_state.h#L149-L149) |  | Add offset to this PC when Z is set. Otherwise advance by one. |
| E | [`JC offset`](../include/id4_state.h#L152-L152) |  | Add offset to this PC when C is set. Otherwise advance by one. |
| F | [`JMP offset`](../include/id4_state.h#L155-L155) |  | Add the signed offset to this PC modulo 256. |

## ROMs

Each period counts recurring guest cycles after startup. The JSON preserves these integers as decimal strings for exact transport. The example commands in the index use strict execution for 1,000,003 guest cycles.

| ROM | Bytes | Period in cycles | Behavior |
|---|---:|---:|---|
| [counter12](../roms/counter12.rom) | 11 | 12,816 | A carry across R0 and R1 reaches R2. The value wraps after 4,096 increments. |
| [counter32](../roms/counter32.rom) | 41 | 22,906,492,224 | Carry progresses from RAM address 0 to address 7. A long carry consumes extra instructions. |
| [mix32](../roms/mix32.rom) | 49 | 57,266,230,592 | The counter supplies the long period. Eight extra instructions per increment update a separate nibble in RAM at address 8. |
| [ram64](../roms/ram64.rom) | 81 | 98,382,635,059,784,275,264 | The first increment touches address 0. The longest carry reaches address 15. A complete period exceeds the CLI cycle limit. |
| [lfsr32](../roms/lfsr32.rom) | 86 | 253,403,070,405 | Nine setup cycles seed the value 2. Nine data-dependent branch sites preserve the cost of 59 guest cycles per round. |
| [fib](../roms/fib.rom) | 8 | 120 | The pair recurs after 24 updates of five instructions. This short cycle exercises repeat detection. |

## Published workloads

The [fixture set](../tests/weighted.json) contains the sixteen pre-existing benchmark images. Use `python3 -B -m tools.atlas --workload NAME` for the bytes, SHA-256 and an exact command. The [query guide](Exact.md) maps these images to the selected mathematical methods.

| Workload | Bytes | SHA-256 |
|---|---:|---|
| `lfsr32` | 86 | `3572e9beba245139b6d9c5fdc65646ea83e659f974702a00387bc109d9247b49` |
| `ram64` | 81 | `3bf909eaddfe1134d35fd0af4b726f6737fd8084345d910a330587118c06a842` |
| `ripple32` | 107 | `4dbdb499f1ff03e49ca88a659590505629b15c275809f0315fefe93257842354` |
| `scan32` | 101 | `a7e4d3b44282b02611c75621d7bca6a6fdfb81e60a0f6273a9c18dc2cb87efa3` |
| `shift8` | 26 | `6d1b3a42645eb301a08ab202ea992a5c8669e883e0ec0c98b7d3ef3eae30a9e3` |
| `timer` | 84 | `b9e919c28b1b4aa8d6832123bb63053c95bf150e56c3bab78c66d3f2da752db6` |
| `classify32` | 98 | `466846af107d4ca93906325438f46ecead825bc4dd0d8e7a5757fde666b910fa` |
| `hist32` | 93 | `e4a08dfe3807dd1ea4c215bdf04143349f5c6ea51e70bc5cb1c63e8f50a4158b` |
| `slew` | 17 | `aced16b3394a65cb5393c17fb316639583589bd26b5a64d8004c68510372b130` |
| `counter12` | 11 | `3db6c8f4743858e895e8b4e717dc0094bb136e62149a30be4c4993e3f2e92098` |
| `fork16` | 13 | `772c88ccee38b47840be1e88dea0219044d65479680b0d8f16c47de9d8072eae` |
| `c12_down` | 9 | `e66de77ae05eaadf430a331a460d2a2b805419585f6dd7fa8a1a77dc232b1c77` |
| `counter32` | 41 | `1772ff5d4bde97e833a9b8adc8b860fd98740a0d379c862848a3f346de3346b5` |
| `mix32` | 49 | `4f32a18c7a0fa93e4962719290a5425c8f7a2450cef54c9b8d29f86cd3ad4c60` |
| `borrow64` | 97 | `9b543c8a7e8edafa3799eaf6cec3f901d45825ef68c5e6ff88e928c628da3d09` |
| `borrow44` | 67 | `55e431833958438a2554904ec7f1d9c821d0ac5ac8c81e14e696064622219969` |

## Options

These options belong to the native executable `build/hyper_cpu`. The [programming guide](Programming.md) describes the Python front end. The index also maps every [result field](README.md#output-record) to its type, meaning and output statement.

| Argument | Action |
|---|---|
| [`--rom`](../src/hyper_cpu.c#L316-L316) | Read a 1 to 256 byte file. Use - for standard input. |
| [`--hex`](../src/hyper_cpu.c#L317-L317) | Read the ROM as hexadecimal pairs. Choose exactly one of --rom and --hex. |
| [`--cycles`](../src/hyper_cpu.c#L318-L318) | Set the positive cycle budget per reset run, up to 2^64 − 1. |
| [`--repeat`](../src/hyper_cpu.c#L319-L319) | Run from reset 1 through 10,000 times. Default 1. A loaded JIT module persists across runs. |
| [`--spec-k`](../src/hyper_cpu.c#L320-L320) | Propose batches of 1 through 256 transitions. Default 64. |
| [`--cache`](../src/hyper_cpu.c#L321-L321) | Load and save full-state transitions at a trusted file path. Requires Hyper with caching enabled. |
| [`--no-cycle`](../src/hyper_cpu.c#L322-L322) | Disable the period witness and its replay-based jump. |
| [`--no-cache`](../src/hyper_cpu.c#L323-L323) | Disable full-state and masked-state cache dispatch. |
| [`--no-affine`](../src/hyper_cpu.c#L324-L324) | Disable the bounded increment certificate. |
| [`--no-skip`](../src/hyper_cpu.c#L325-L325) | Disable cycle, cache and affine jumps together. Automatic native compilation remains available. |
| [`--no-jit`](../src/hyper_cpu.c#L326-L326) | Disable automatic native compilation. Combine with --no-skip to exercise the verifier alone. |
| [`--jit-only`](../src/hyper_cpu.c#L327-L327) | Compile and run from reset with cycle skipping and cache reuse disabled. |
| [`--exact`](../src/hyper_cpu.c#L328-L328) | Query the state at the requested clock from reset. The exact_state record counts evaluated clocks in skipped_cycles. Use wall_s or jit_s for timing. Select this mode alone, with all skip and cache controls at their defaults. |
| [`--baseline`](../src/hyper_cpu.c#L329-L329) | Execute the scalar transition function once per requested cycle. |

## Types

Select a type to inspect its exact field order. The machine index includes the declarations. The packed loop and CLI types are private.

| Type | Language | Purpose |
|---|---|---|
| [`Id4State`](../include/id4_state.h#L8-L13) | C | The 92 architectural bits. The flag byte uses its low nibble. Compare fields and preserve packing at C boundaries. |
| [`Id4Rom`](../include/id4_state.h#L15-L19) | C | The padded 256-byte instruction image, supplied length and lookup hash. |
| [`VisitEntry`](../layer1/oracle.h#L11-L15) | C | A complete candidate state, the cycle of its visit and an occupancy tag. |
| [`PcRuleKind`](../layer1/oracle.h#L18-L35) | C | Transition rule tags. JZ and JC share the branch model. |
| [`PcModel`](../layer1/oracle.h#L37-L45) | C | Operands, displacement and a saturating branch bias for one program address. |
| [`GbdtStump`](../layer1/oracle.h#L48-L53) | C | One fixed feature split and two learned weights. |
| [`BackEdgeTrack`](../layer1/oracle.h#L56-L61) | C | A previous visit used to propose an affine increment. |
| [`TimeSkipOracle`](../layer1/oracle.h#L63-L75) | C | Mutable per-run predictor. Owns the allocated visit table until oracle_free. |
| [`SpecVerifyResult`](../layer2/verifier.h#L8-L16) | C | Committed prefix and final state. Read the miss fields only on a failed prediction. |
| [`VerifierStats`](../layer2/verifier.h#L18-L31) | C | Counters for certified jumps, proof work and speculative batches. Zero before first use. |
| [`StCacheEntry`](../layer3/spacetime_cache.h#L12-L18) | C | A full-state transition identified by its image hash, entry and exponent. |
| [`SliceEntry`](../layer3/spacetime_cache.h#L21-L39) | C | A transition with masked input dependencies and output writes. |
| [`PcSliceProfile`](../layer3/spacetime_cache.h#L41-L50) | C | A per-address exponent and the corresponding read and write masks. |
| [`SpacetimeCache`](../layer3/spacetime_cache.h#L52-L66) | C | The two allocated tables, per-PC profiles and cumulative probe statistics. |
| [`Carry`](../layer4/carry.h#L4-L9) | C | Private certificate with the RAM interval, operation, guarded source, address footprint, costs by propagation depth and exit digits with flags. |
| [`Digit`](../layer4/cascade.h#L4-L6) | C | One cascade stage with the selected field, output digit, continuation bit and clock charge for each possible input. |
| [`Cascade`](../layer4/cascade.h#L8-L13) | C | Private event-chain certificate carrying the stage array, field masks, register guards and history replay length. |
| [`PeriodicPart`](../layer4/components.h#L6-L8) | C | Projected RAM contribution and certified return period. |
| [`ComponentPlan`](../layer4/components.h#L10-L16) | C | Transient, periodic core, independent parts, bounded affine basis and clock and history limits. |
| [`Controller`](../layer4/controller.h#L6-L9) | C | Finite controller certificate with the guarded entry, live field mask and packed input width. |
| [`Id4JitFn`](../layer4/jit_compiler.h#L8-L8) | C | Native callback. Mutates a complete state for the requested budget. Zero cycles preserves the input. |
| [`Id4JitModule`](../layer4/jit_compiler.h#L10-L16) | C | Ownership of one loaded ROM implementation. Keep the module alive while calling its function pointer. |
| [`Wire`](../layer4/packed_loop.h#L7-L7) | C | A Boolean term identifier. Zero and one are constants. |
| [`Wiring`](../layer4/packed_loop.h#L8-L8) | C | Expressions for 64 RAM bits, 16 register bits and 4 flag bits in that order. |
| [`Gate`](../layer4/packed_loop.h#L9-L9) | C | Two input wires and a commutative Boolean operation. |
| [`Logic`](../layer4/packed_loop.h#L10-L10) | C | Shared expression table, next free identifier and overflow indicator. |
| [`Level`](../layer4/packed_loop.h#L11-L11) | C | The taken and fallthrough addresses at one execution depth, with a possible branch predicate. |
| [`Entry`](../layer4/packed_loop.h#L12-L15) | C | A proven upper bound on round length and four optional guard digits. A zero length disables the entry. |
| [`Region`](../layer4/packed_loop.h#L16-L21) | C | One candidate loop with its paired paths, used addresses, guard and write footprint. |
| [`LoopGraph`](../layer4/packed_loop.h#L31-L35) | C | Cyclic PC order, component representatives, candidate priorities, closure and installed-plan markers for one padded ROM. |
| [`Flow`](../layer4/packed_loop.h#L328-L334) | C | Private compiler state for the postdominators, Boolean gates, region footprint and signed cost weights. |
| [`StreamHold`](../layer4/stream.h#L5-L9) | C | A conditional bit output. The projected key selects a replacement flag and a new value in two truth masks. |
| [`Stream`](../layer4/stream.h#L11-L18) | C | Variable-cost linear recurrence certificate with projection, forward and inverse matrices, observation decoder, price table and held-field rules. |
| [`StrideEvent`](../layer4/stride.h#L6-L9) | C | A clock charge and packed modular accumulator deltas for one observed driver key. |
| [`Stride`](../layer4/stride.h#L11-L19) | C | Modular word certificate with driver locations, repeated-input costs, observer events, step, inverse and block geometry. |
| [`Instruction`](../sdk/isa.py#L5-L9) | Python | One high-nibble opcode with operand syntax, written flags and operation. |
| [`TraceStep`](../sdk/runtime.py#L23-L30) | Python | The fetched instruction and all architectural outputs at one cycle boundary. |
| [`Config`](../src/hyper_cpu.c#L103-L108) | C | Parsed run options for the native command line. |

## State

### id4_state_zero

Start a new execution.

`static inline Id4State id4_state_zero(void)`

`PC = registers = flags = RAM = 0`

The reset state occupies four fields. The first instruction comes from ROM address zero.

C inline · [Implementation](../include/id4_state.h#L40-L43) · [components fixture](../tests/test_components.c)

`make build/test_components && ./build/test_components`

### id4_rom_init

Build the immutable image used by the interpreter, cache and compiler.

`static inline void id4_rom_init(Id4Rom *rom, const uint8_t *data, size_t len)`

`length = min(len, 256)`

Supply a valid data buffer. The C helper truncates excess bytes and zero-fills unused locations. The hash covers the full padded image. The command line separately enforces a size of 1 to 256 bytes.

C inline · [Implementation](../include/id4_state.h#L45-L56) · [components fixture](../tests/test_components.c)

`make build/test_components && ./build/test_components`

### id4_get_reg

Read one of the four working registers.

`static inline uint8_t id4_get_reg(Id4State s, int idx)`

`R[i] = (regs >> (4*i)) & 15`

Pass an index from 0 to 3. R0 occupies the least significant nibble.

C inline · [Implementation](../include/id4_state.h#L58-L60) · [components fixture](../tests/test_components.c)

`make build/test_components && ./build/test_components`

### id4_set_reg

Replace one register and return the new packed word.

`static inline uint16_t id4_set_reg(uint16_t regs, int idx, uint8_t val)`

`R[i] = val & 15`

Assign the result back to the register word. Index bounds are the caller’s responsibility.

C inline · [Implementation](../include/id4_state.h#L62-L65) · [components fixture](../tests/test_components.c)

`make build/test_components && ./build/test_components`

### id4_get_ram

Read a single memory cell.

`static inline uint8_t id4_get_ram(Id4State s, int addr)`

`M[a] = (ram >> (4*a)) & 15`

Addresses run from 0 through 15. Address 15 occupies bits 60 through 63.

C inline · [Implementation](../include/id4_state.h#L67-L69) · [components fixture](../tests/test_components.c)

`make build/test_components && ./build/test_components`

### id4_set_ram

Write one memory cell while preserving adjacent nibbles.

`static inline uint64_t id4_set_ram(uint64_t ram, int addr, uint8_t val)`

`M[a] = val & 15`

Pass an address from 0 through 15 and keep the returned 64-bit word.

C inline · [Implementation](../include/id4_state.h#L71-L74) · [components fixture](../tests/test_components.c)

`make build/test_components && ./build/test_components`

### id4_step

Execute a supplied instruction against a copy of the state.

`static inline Id4State id4_step(Id4State s, uint8_t instr)`

`PC' = (PC + delta) mod 256`

The default delta is one. Taken branches and jumps use a signed low nibble relative to the instruction’s own address.

C inline · [Implementation](../include/id4_state.h#L76-L167) · [components fixture](../tests/test_components.c)

`make build/test_components && ./build/test_components`

### id4_step_rom

Fetch and execute one byte from the padded image.

`static inline Id4State id4_step_rom(Id4State s, const Id4Rom *rom)`

`next = id4_step(s, rom->bytes[s.pc])`

Each invocation advances one architectural cycle. Zero padding executes as NOP instructions.

C inline · [Implementation](../include/id4_state.h#L169-L171) · [components fixture](../tests/test_components.c)

`make build/test_components && ./build/test_components`

### id4_state_eq

Compare two complete architectural states.

`static inline bool id4_state_eq(Id4State a, Id4State b)`

`equal = same RAM, registers, PC and flags`

This comparison ignores C structure padding. A repeated address alone gives insufficient evidence for a cycle.

C inline · [Implementation](../include/id4_state.h#L36-L38) · [components fixture](../tests/test_components.c)

`make build/test_components && ./build/test_components`

### id4_mix64

Disperse a word across hash buckets.

`static inline uint64_t id4_mix64(uint64_t x)`

`right shifts = 30, 27, 31`

The two multiplications use unsigned 64-bit wraparound. The result is a lookup aid.

C inline · [Implementation](../include/id4_state.h#L21-L28) · [components fixture](../tests/test_components.c)

`make build/test_components && ./build/test_components`

### id4_state_hash

Compute the state contribution to a lookup key.

`static inline uint64_t id4_state_hash(Id4State s)`

`meta = regs | (pc << 16) | (flags << 24)`

The mixer combines the packed metadata with the full RAM word. The cache also checks the state fields.

C inline · [Implementation](../include/id4_state.h#L30-L34) · [components fixture](../tests/test_components.c)

`make build/test_components && ./build/test_components`

## Silicon

### certify_silicon_contract

Run the bundled switch-level consistency check.

`layer0.silicon_kernel.certify_silicon_contract()`

`summary = final JSON line from tests.switch_id4`

The subprocess runs in the selected ID4-3G reference tree. Set ID4_DIR before importing this module to select another tree.

Python · [Implementation](../layer0/silicon_kernel.py#L11-L19) · [anchors fixture](../tests/test_anchors.py)

`make anchors`

### run_analog_mna

Drive the transistor solver with a short binary ROM.

`layer0.silicon_kernel.run_analog_mna(rom_bytes: bytes, cycles: int, matched: bool = True)`

`records, summary = per-cycle records, final solver record`

Build cpu_mna first. The matched geometry is the default. The routine checks solver success and peak current residual.

Python · [Implementation](../layer0/silicon_kernel.py#L22-L38) · [anchors fixture](../tests/test_anchors.py)

`make anchors`

### anchor_check

Compare the last electrical capture with an expected processor state.

`layer0.silicon_kernel.anchor_check(rom_bytes: bytes, cycles: int, expected_state: dict)`

`match = got == expected_state`

Supply integer pc, registers, flags and ram fields. The result includes voltage margin, peak residual and accumulated supply and heat energies.

Python · [Implementation](../layer0/silicon_kernel.py#L41-L60) · [adapter fixture](../tests/test_catalog.py)

`python3 -B -m unittest tests.test_catalog`

### calibrate_energy_macromodel

Estimate mean energy by instruction family from a calibration ROM.

`layer0.silicon_kernel.calibrate_energy_macromodel()`

`opcode = instruction >> 4`

Each family gets supply and heat means in femtojoules. These measurements describe the calibration sequence and geometry.

Python · [Implementation](../layer0/silicon_kernel.py#L63-L79) · [anchors fixture](../tests/test_anchors.py)

`make anchors`

## Prediction

### oracle_init

Allocate the state history and initialize the branch predictor.

`bool oracle_init(TimeSkipOracle *o)`

`visit capacity = 32,768`

Pass unused storage and check the boolean result. Each run needs its own mutable predictor.

C library · [Implementation](../layer1/oracle.c#L64-L72) · [Declaration](../layer1/oracle.h#L77-L77) · [components fixture](../tests/test_components.c)

`make build/test_components && ./build/test_components`

### oracle_reset_run

Begin a fresh observation history while retaining allocated storage.

`void oracle_reset_run(TimeSkipOracle *o)`

`history, visits, PC rules, weights and back edges reset`

Proposal and update counters remain cumulative. Record their starting values when reporting per-run differences.

C library · [Implementation](../layer1/oracle.c#L81-L88) · [Declaration](../layer1/oracle.h#L79-L79) · [components fixture](../tests/test_components.c)

`make build/test_components && ./build/test_components`

### oracle_free

Release the predictor’s allocated history.

`void oracle_free(TimeSkipOracle *o)`

`visits = NULL`

The caller owns the outer object. Reinitialize it before collecting another history.

C library · [Implementation](../layer1/oracle.c#L74-L79) · [Declaration](../layer1/oracle.h#L78-L78) · [components fixture](../tests/test_components.c)

`make build/test_components && ./build/test_components`

### oracle_observe_and_check_cycle

Look for the same complete state at an earlier cycle.

`bool oracle_observe_and_check_cycle(TimeSkipOracle *o, Id4State s, uint64_t cycle, uint64_t *out_period)`

`candidate period = current cycle - previous cycle`

The table probes up to 16 positions and updates the recorded visit. A candidate still requires a full period replay.

C library · [Implementation](../layer1/oracle.c#L90-L117) · [Declaration](../layer1/oracle.h#L82-L82) · [components fixture](../tests/test_components.c)

`make build/test_components && ./build/test_components`

### oracle_check_affine_loop

Propose a repeated loop with one changing register.

`bool oracle_check_affine_loop(TimeSkipOracle *o, Id4State s, uint64_t cycle, uint64_t *out_loop_len, uint8_t *out_reg_idx, uint8_t *out_delta)`

`delta = (new digit - old digit) mod 16`

The PC must recur within 64 cycles with unchanged RAM and exactly one changed digit. The verifier imposes stronger restrictions.

C library · [Implementation](../layer1/oracle.c#L119-L155) · [Declaration](../layer1/oracle.h#L85-L86) · [components fixture](../tests/test_components.c)

`make build/test_components && ./build/test_components`

### oracle_predict_batch

Fill a speculative run starting at a known state.

`void oracle_predict_batch(TimeSkipOracle *o, const Id4Rom *rom, Id4State *pred, uint32_t k)`

`pred[0] = entry, pred[1..k] = predictions`

Allocate k + 1 states. Pass the same ROM and batch to the verifier before committing any step.

C library · [Implementation](../layer1/oracle.c#L250-L257) · [Declaration](../layer1/oracle.h#L89-L89) · [components fixture](../tests/test_components.c)

`make build/test_components && ./build/test_components`

### oracle_learn_transition

Update the rule for one program address after a missed prediction.

`void oracle_learn_transition(TimeSkipOracle *o, const Id4Rom *rom, Id4State before, Id4State after)`

`rule index = before.pc`

Use the actual successor returned by the verifier. For conditional branches this also trains the stumps, the bias and the branch history.

C library · [Implementation](../layer1/oracle.c#L259-L291) · [Declaration](../layer1/oracle.h#L92-L92) · [components fixture](../tests/test_components.c)

`make build/test_components && ./build/test_components`

### init_gbdt

Initialize the fixed splits for the online branch model.

`static void init_gbdt(TimeSkipOracle *o)`

`24 stumps, learning rate 0.6`

Each stump selects a feature and threshold. Both leaf weights start at zero.

Internal C · [Implementation](../layer1/oracle.c#L5-L21) · [dispatch fixture](../tests/test_all.py)

`make engine-test`

### extract_branch_features

Build the ten input values for branch scoring.

`static inline void extract_branch_features(Id4State s, uint8_t instr, uint8_t bhist, int8_t pc_bias, uint8_t f[10])`

`Z, C, opcode, selected flag, R0, R1, R2, history & 15, PC, bias + 4`

The selected flag is Z for JZ and C for JC. The final field maps the signed bias into 0 through 8.

Internal C · [Implementation](../layer1/oracle.c#L23-L37) · [dispatch fixture](../tests/test_all.py)

`make engine-test`

### gbdt_predict_prob

Map a sum of leaf weights to a probability.

`static inline double gbdt_predict_prob(const TimeSkipOracle *o, const uint8_t f[10])`

`p = 1 / (1 + exp(-score))`

Scores beyond the interval from −12 through 12 use fixed endpoint approximations.

Internal C · [Implementation](../layer1/oracle.c#L39-L48) · [dispatch fixture](../tests/test_all.py)

`make engine-test`

### gbdt_update_online

Adjust one leaf per stump from an observed branch.

`static void gbdt_update_online(TimeSkipOracle *o, const uint8_t f[10], int target_taken)`

`step = learning rate * (taken - p) / 24`

The feature value selects the left leaf at or below the threshold and the right leaf above it.

Internal C · [Implementation](../layer1/oracle.c#L50-L62) · [dispatch fixture](../tests/test_all.py)

`make engine-test`

### oracle_predict_one

Predict a single instruction using the local rule for its PC.

`static Id4State oracle_predict_one(const TimeSkipOracle *o, const Id4Rom *rom, Id4State s, uint8_t *bhist)`

`taken if p >= 0.5`

An unseen address follows a direct jump or advances one byte. The caller supplies temporary branch history for the batch.

Internal C · [Implementation](../layer1/oracle.c#L157-L248) · [dispatch fixture](../tests/test_all.py)

`make engine-test`

## Verification

### verifier_certify_and_jump_cycle

Replay a proposed period and check all state fields before advancing.

`bool verifier_certify_and_jump_cycle(const Id4Rom *rom, Id4State entry, uint64_t period, uint64_t remaining_cycles, Id4State *out_state, uint64_t *out_jumped, VerifierStats *stats)`

`F^period(entry) = entry, tail = remaining_cycles mod period`

Periods range from 1 through 65,536. On success out_jumped covers the whole remaining budget. Statistics separate whole periods, the scalar tail and proof work.

C library · [Implementation](../layer2/verifier.c#L7-L35) · [Declaration](../layer2/verifier.h#L34-L36) · [affine fixture](../tests/check_affine.c)

`make build/check_affine && ./build/check_affine`

### verifier_certify_and_jump_affine

Advance a bounded run of identical one-digit increments.

`bool verifier_certify_and_jump_affine(const Id4Rom *rom, Id4State entry, uint64_t loop_len, uint8_t reg_idx, uint8_t delta, uint64_t remaining_cycles, Id4State *out_state, uint64_t *out_jumped, VerifierStats *stats)`

`iterations = min(remaining_cycles / loop_len, 15 - start)`

The loop begins with ADD of a distinct register holding one. Only NOP and control flow may follow. The result stays nonzero without carry, keeping conditional branches fixed. At least two full iterations must fit.

C library · [Implementation](../layer2/verifier.c#L37-L71) · [Declaration](../layer2/verifier.h#L39-L41) · [affine fixture](../tests/check_affine.c)

`make build/check_affine && ./build/check_affine`

### verifier_check_speculative_batch

Commit the longest verified prefix and correct the first wrong transition.

`SpecVerifyResult verifier_check_speculative_batch(const Id4Rom *rom, const Id4State *pred, uint32_t k, VerifierStats *stats)`

`committed = k on success, first_miss_idx + 1 on failure`

Supply k + 1 states beginning with the true entry. CLI batches contain 1 through 256 transitions. A failed batch returns the missed input, prediction and exact successor.

C library · [Implementation](../layer2/verifier.c#L199-L267) · [Declaration](../layer2/verifier.h#L44-L45) · [batch fixture](../tests/check_batch.c)

`make build/check_batch && ./build/check_batch`

### verifier_step16_avx512

Evaluate one instruction for each of sixteen input states.

`void verifier_step16_avx512(const Id4Rom *rom, const Id4State in[16], Id4State out[16])`

`out[i] = id4_step_rom(in[i], rom)`

Each lane reads its own PC and RAM. AVX-512F builds evaluate the batch with vector operations. Other builds evaluate the lanes serially.

C library · [Implementation](../layer2/verifier.c#L73-L197) · [Declaration](../layer2/verifier.h#L48-L48) · [simd fixture](../tests/test_avx512.c)

`make build/test_avx512 && ./build/test_avx512`

## Cache

### stcache_init

Allocate full-state and masked-state transition tables.

`bool stcache_init(SpacetimeCache *c, size_t capacity_pow2)`

`capacity = 2^n, n >= 6`

Pass the actual number of entries. The slice table has its own capacity of 65,536. Check success before use.

C library · [Implementation](../layer3/spacetime_cache.c#L20-L35) · [Declaration](../layer3/spacetime_cache.h#L68-L68) · [cache fixture](../tests/test_cache.c)

`make stress`

### stcache_free

Release both transition tables.

`void stcache_free(SpacetimeCache *c)`

`table = slices = NULL`

The caller owns the descriptor. Initialize it again before the next use.

C library · [Implementation](../layer3/spacetime_cache.c#L37-L43) · [Declaration](../layer3/spacetime_cache.h#L69-L69) · [cache fixture](../tests/test_cache.c)

`make stress`

### stcache_key_hash

Select the initial bucket for a full-state transition.

`static inline uint64_t stcache_key_hash(uint64_t rom_hash, Id4State s, uint8_t k)`

`key inputs = ROM hash, complete state, exponent k`

The lookup also checks the stored fields after probing the bucket.

Internal C · [Implementation](../layer3/spacetime_cache.c#L7-L11) · [cache fixture](../tests/test_cache.c)

`make stress`

### stcache_insert

Record an already verified transition.

`void stcache_insert(SpacetimeCache *c, uint64_t rom_hash, Id4State entry, uint8_t k, Id4State exit_state)`

`exit_state = F^(2^k)(entry), 0 <= k <= 60`

The caller supplies the true exit. A matching key replaces its value. A full 16-slot probe window evicts the first entry in that window.

C library · [Implementation](../layer3/spacetime_cache.c#L85-L113) · [Declaration](../layer3/spacetime_cache.h#L74-L74) · [cache fixture](../tests/test_cache.c)

`make stress`

### stcache_lookup

Probe the full-state table for a specific exponent.

`bool stcache_lookup(SpacetimeCache *c, uint64_t rom_hash, Id4State entry, uint8_t k, Id4State *out_exit)`

`steps = 2^k`

Internal probes update the hit and miss counters. A successful lookup can also supply the midpoint for composition.

C library · [Implementation](../layer3/spacetime_cache.c#L45-L63) · [Declaration](../layer3/spacetime_cache.h#L71-L71) · [cache fixture](../tests/test_cache.c)

`make stress`

### stcache_lookup_max

Dispatch the longest cached full-state transition fitting a budget.

`bool stcache_lookup_max(SpacetimeCache *c, uint64_t rom_hash, Id4State entry, uint64_t max_steps, Id4State *out_exit, uint8_t *out_k)`

`1 <= k <= 60, 2^k <= max_steps`

Search proceeds downward from the largest observed exponent. A successful dispatch increments the skipped-cycle count.

C library · [Implementation](../layer3/spacetime_cache.c#L65-L83) · [Declaration](../layer3/spacetime_cache.h#L72-L73) · [cache fixture](../tests/test_cache.c)

`make stress`

### stcache_try_compose

Join two contiguous transitions with equal lengths.

`bool stcache_try_compose(SpacetimeCache *c, uint64_t rom_hash, Id4State entry, uint8_t k)`

`2^k + 2^k = 2^(k+1)`

The first exit becomes the exact key for the second lookup. Both keys must use the same ROM hash. Composition itself advances zero guest cycles.

C library · [Implementation](../layer3/spacetime_cache.c#L253-L261) · [Declaration](../layer3/spacetime_cache.h#L82-L82) · [cache fixture](../tests/test_cache.c)

`make stress`

### slice_key_hash

Select a candidate bucket from the observed input footprint.

`static inline uint64_t slice_key_hash(uint64_t rom_hash, uint8_t pc, uint8_t k, uint16_t kregs, uint64_t kram, uint8_t kflags)`

`key inputs = ROM hash, PC, k, masked registers, RAM and flags`

Read masks determine the input fragments. A candidate still needs the stored entry checks.

Internal C · [Implementation](../layer3/spacetime_cache.c#L13-L18) · [slices fixture](../tests/test_slices.c)

`make build/test_slices && ./build/test_slices`

### instr_rw_masks

Record the possible reads and writes of a single instruction.

`static void instr_rw_masks(uint8_t instr, uint16_t *r_reg, uint16_t *w_reg, uint64_t *r_ram, uint64_t *w_ram, uint8_t *r_flags, uint8_t *w_flags)`

`one nibble = four mask bits`

The flag group travels as one unit. Logic and shift instructions can preserve earlier flag bits and therefore read the group.

Internal C · [Implementation](../layer3/spacetime_cache.c#L115-L145) · [slices fixture](../tests/test_slices.c)

`make build/test_slices && ./build/test_slices`

### stcache_record_slice_trace

Compile the input dependencies and output writes of a verified trace.

`void stcache_record_slice_trace(SpacetimeCache *c, const Id4Rom *rom, const Id4State *states, uint8_t k)`

`input mask |= reads & ~earlier_writes`

Pass 2^k + 1 consecutive states with k from 2 through 8. Record whether the trace reads incoming flags. The PC profile keeps the longest recorded exponent and its masks. A separate cache for each ROM reduces profile contention.

C library · [Implementation](../layer3/spacetime_cache.c#L147-L215) · [Declaration](../layer3/spacetime_cache.h#L77-L77) · [slices fixture](../tests/test_slices.c)

`make build/test_slices && ./build/test_slices`

### stcache_lookup_slice

Apply a cached trace while preserving the caller’s untouched bits.

`bool stcache_lookup_slice(SpacetimeCache *c, uint64_t rom_hash, Id4State cur, uint64_t max_steps, Id4State *out_exit, uint8_t *out_k)`

`new word = (current & ~write_mask) | stored_output`

The selected trace must fit the budget. Match entry PC, ROM, exponent, read masks, incoming flag dependency and input fragments. The record supplies the exit PC.

C library · [Implementation](../layer3/spacetime_cache.c#L217-L251) · [Declaration](../layer3/spacetime_cache.h#L78-L79) · [slices fixture](../tests/test_slices.c)

`make build/test_slices && ./build/test_slices`

## Persistence

### stcache_save

Persist full-state transitions in canonical key order.

`bool stcache_save(const SpacetimeCache *c, const char *path)`

`17-byte header + 33 bytes per record + 8-byte checksum`

Use a dedicated trusted cache path. A save omits slice profiles, predictor history and counters.

C library · [Implementation](../layer3/spacetime_cache.c#L336-L369) · [Declaration](../layer3/spacetime_cache.h#L84-L84) · [cache fixture](../tests/test_cache.c)

`make stress`

### stcache_load

Validate a file before merging full-state entries into a live cache.

`bool stcache_load(SpacetimeCache *c, const char *path)`

`expected magic = HID4STC3`

The reader checks file size, checksum, key order, exponents and flag bounds. It trusts the transition semantics of a well-formed file.

C library · [Implementation](../layer3/spacetime_cache.c#L371-L409) · [Declaration](../layer3/spacetime_cache.h#L85-L85) · [cache fixture](../tests/test_cache.c)

`make stress`

### put_u64

Write one unsigned word in network byte order.

`static void put_u64(uint8_t *p, uint64_t x)`

`byte i = (x >> (56 - 8*i)) & 255`

The destination needs eight writable bytes.

Internal C · [Implementation](../layer3/spacetime_cache.c#L271-L273) · [cache fixture](../tests/test_cache.c)

`make stress`

### get_u64

Read one unsigned word in network byte order.

`static uint64_t get_u64(const uint8_t *p)`

`x = (x << 8) | next byte`

The caller must provide eight readable bytes.

Internal C · [Implementation](../layer3/spacetime_cache.c#L275-L279) · [cache fixture](../tests/test_cache.c)

`make stress`

### put_state

Serialize the four state fields in a fixed order.

`static void put_state(uint8_t *p, Id4State s)`

`bytes = 8 RAM + 2 packed registers + 1 PC + 1 flags`

The file stores the two-byte packed register word in big-endian order and omits host padding.

Internal C · [Implementation](../layer3/spacetime_cache.c#L281-L287) · [cache fixture](../tests/test_cache.c)

`make stress`

### get_state

Rebuild a processor state from its 12-byte record.

`static Id4State get_state(const uint8_t *p)`

`registers = (p[8] << 8) | p[9]`

The surrounding file reader validates lengths and flag ranges.

Internal C · [Implementation](../layer3/spacetime_cache.c#L289-L291) · [cache fixture](../tests/test_cache.c)

`make stress`

### checksum

Detect accidental damage to stored bytes.

`static uint64_t checksum(const uint8_t *data, size_t len)`

`sum = (sum XOR byte) * 0x100000001b3 mod 2^64`

The calculation covers the header and records. Cache files must originate from a trusted producer.

Internal C · [Implementation](../layer3/spacetime_cache.c#L293-L297) · [cache fixture](../tests/test_cache.c)

`make stress`

### compare_keys

Order cache records by their serialized lookup keys.

`static int compare_keys(const void *a, const void *b)`

`key bytes = 8 + 12 + 1`

Compare the ROM hash, entry state and exponent. The loader requires strictly increasing keys.

Internal C · [Implementation](../layer3/spacetime_cache.c#L299-L301) · [cache fixture](../tests/test_cache.c)

`make stress`

### file_size

Bound an allocation before reading or writing records.

`static size_t file_size(const SpacetimeCache *c, uint64_t count)`

`bytes = 25 + 33 * count`

A count exceeding capacity or the host allocation range returns zero.

Internal C · [Implementation](../layer3/spacetime_cache.c#L303-L307) · [cache fixture](../tests/test_cache.c)

`make stress`

### write_atomic

Stage a replacement beside the destination file.

`static bool write_atomic(const char *path, const uint8_t *data, size_t len)`

`write, flush, sync, close, rename`

A failed write removes the temporary file. With concurrent writers the last successful rename wins.

Internal C · [Implementation](../layer3/spacetime_cache.c#L309-L334) · [cache fixture](../tests/test_cache.c)

`make stress`

## Compiler

### jit_compile_rom

Compile the padded ROM and load its native entry point.

`bool jit_compile_rom(Id4JitModule *mod, const Id4Rom *rom)`

`256 fast labels + 256 single-step labels`

Pass unused module storage. Check for success before invoking fn. The compiler creates a private directory in /tmp, calls GCC and loads the shared object before removing its files.

C library · [Implementation](../layer4/jit_compiler.c#L507-L509) · [Declaration](../layer4/jit_compiler.h#L19-L19) · [jit fixture](../tests/test_jit.c)

`make build/test_jit && ./build/test_jit`

### compile_module

Generate and load one module for the requested execution policy.

`static bool compile_module(Id4JitModule *mod, const Id4Rom *rom, bool exact)`

`exact = false for native runs, true for state queries`

Both modes share the guarded dispatch and instruction tail. Exact modules also expose thread-local round and cycle counters. Each invocation resets these counters, including a zero-cycle call.

Internal C · [Implementation](../layer4/jit_compiler.c#L327-L505) · [jit fixture](../tests/test_jit.c)

`make build/test_jit && ./build/test_jit`

### jit_free

Unload native code after all calls have finished.

`void jit_free(Id4JitModule *mod)`

`dl_handle = NULL, fn = NULL, ready = false`

All copies of the function pointer expire when the module unloads.

C library · [Implementation](../layer4/jit_compiler.c#L572-L579) · [Declaration](../layer4/jit_compiler.h#L31-L31) · [jit fixture](../tests/test_jit.c)

`make build/test_jit && ./build/test_jit`

### emit_op_body

Translate the data effects of one ROM byte to C statements.

`static void emit_op_body(FILE *fp, uint8_t instr)`

`destination = (instruction >> 2) & 3`

Arithmetic wraps at four bits. The surrounding emitter supplies PC movement, cycle debit and control flow.

Internal C · [Implementation](../layer4/jit_compiler.c#L24-L82) · [jit fixture](../tests/test_jit.c)

`make build/test_jit && ./build/test_jit`

### arithmetic_bound

Decide whether a complete arithmetic trip has acyclic control flow.

`static unsigned arithmetic_bound(const Flow *g, const Id4Rom *rom, unsigned head)`

`longest = 1 + max(successor lengths)`

Zero leaves the bit-level compiler in charge. The header return is terminal and costs zero after the return instruction.

Internal C · [Implementation](../layer4/jit_compiler.c#L154-L173) · [jit fixture](../tests/test_jit.c)

`make build/test_jit && ./build/test_jit`

### emit_digit_op

Emit native arithmetic, data movement and individual flag updates.

`static void emit_digit_op(FILE *fp, unsigned byte)`

`digit = result & 15`

The carry lane is one bit. Negative and overflow occupy their original positions. Conditional instructions read the current zero and carry lanes.

Internal C · [Implementation](../layer4/jit_compiler.c#L175-L196) · [jit fixture](../tests/test_jit.c)

`make build/test_jit && ./build/test_jit`

### emit_arithmetic

Keep nibbles in local integers and count visited instructions.

`static void emit_arithmetic(FILE *fp, const Flow *g, const Id4Rom *rom, unsigned head, unsigned limit)`

`cycles remaining >= twice the bound for the main body`

The final complete trips use a second copy of the loop. This lets the host discard intermediate flag calculations that later trips overwrite.

Internal C · [Implementation](../layer4/jit_compiler.c#L198-L228) · [jit fixture](../tests/test_jit.c)

`make build/test_jit && ./build/test_jit`

### plan_flows

Select variable-cost loops with disjoint footprints.

`static void plan_flows(FILE *fp, const Id4Rom *rom, Entry *plans, bool exact, LoopGraph *graph)`

`at most one installed plan per strongly connected component`

After fixed regions, reserve each certified RAM carry or borrow chain. Exact mode then tries weighted plans. Remaining closed components can use bounded flow lowering. The ordinary dispatch keeps a short-loop path.

Internal C · [Implementation](../layer4/jit_compiler.c#L295-L325) · [jit fixture](../tests/test_jit.c)

`make build/test_jit && ./build/test_jit`

### short_loop

Follow fall-through control flow to one conditional exit and a backedge.

`static unsigned short_loop(const Id4Rom *rom, uint8_t head, uint8_t *path)`

`3 <= cost <= 32, exactly one conditional`

Reject internal repeats and loops outside the budget. Existing packed plans retain priority at their entries.

Internal C · [Implementation](../layer4/jit_compiler.c#L84-L96) · [jit fixture](../tests/test_jit.c)

`make build/test_jit && ./build/test_jit`

### write_back

Commit RAM digits that a compiled loop can write.

`static void write_back(FILE *fp, unsigned dirty)`

`shift = 4 * address`

Every touched digit starts with its input value. An early branch preserves digits whose store has yet to execute.

Internal C · [Implementation](../layer4/jit_compiler.c#L98-L102) · [jit fixture](../tests/test_jit.c)

`make build/test_jit && ./build/test_jit`

### flush_flags

Materialize deferred arithmetic flags at either exit.

`static void flush_flags(FILE *fp, int deferred)`

`sum = lhs + rhs + subtraction`

The predicate uses the low nibble or bit four. Restore all four flags from the saved operands and full sum.

Internal C · [Implementation](../layer4/jit_compiler.c#L104-L107) · [jit fixture](../tests/test_jit.c)

`make build/test_jit && ./build/test_jit`

### emit_short_loop

Compile one fall-through loop with a conditional side exit.

`static void emit_short_loop(FILE *fp, const Id4Rom *rom, uint8_t head, const uint8_t *path, unsigned length)`

`cost = position + 1 at exit or full path length`

Every entry has at least 33 cycles available. The tail handles stops inside the last iteration. Delay flags only if ADD or SUB is the final flag writer and precedes the branch.

Internal C · [Implementation](../layer4/jit_compiler.c#L109-L152) · [jit fixture](../tests/test_jit.c)

`make build/test_jit && ./build/test_jit`

### jit_time

Read elapsed host time during native compilation.

`static double now_sec(void)`

`seconds = tv_sec + tv_nsec * 1e-9`

This clock uses CLOCK_MONOTONIC. Subtract two readings to measure compilation and loading.

Internal C · [Implementation](../layer4/jit_compiler.c#L18-L22) · [jit fixture](../tests/test_jit.c)

`make build/test_jit && ./build/test_jit`

## Exact evaluation

### jit_compile_exact

Compile a module for state queries at arbitrary clock budgets.

`bool jit_compile_exact(Id4JitModule *mod, const Id4Rom *rom)`

`state after C clocks = C applications of the guest transition`

Pass unused module storage. On success call fn with the input state and budget, then inspect jit_evaluated_cycles before the next query. Unrecognized regions use native execution. Release the loaded module with jit_free.

C library · [Implementation](../layer4/jit_compiler.c#L511-L513) · [Declaration](../layer4/jit_compiler.h#L20-L20) · [exact fixture](../tests/test_exact.py)

`make all && python3 -B -m unittest tests.test_exact`

### jit_evaluated_cycles

Read the guest clocks covered by mathematical evaluation in the last call on this thread.

`uint64_t jit_evaluated_cycles(const Id4JitModule *mod)`

`0 <= evaluated <= requested clocks`

The count excludes ordinary execution and partial instruction tails. Read it on the calling thread while the exact module is loaded. A native module, null argument or inactive module returns zero.

C library · [Implementation](../layer4/jit_compiler.c#L521-L523) · [Declaration](../layer4/jit_compiler.h#L21-L21) · [exact fixture](../tests/test_exact.py)

`make all && python3 -B -m unittest tests.test_exact`

### plan_stream

Try alternate headers of closed components containing loads and conditional branches.

`static void plan_stream(FILE *fp, const Id4Rom *rom, Entry *plans, LoopGraph *graph)`

`at most one stream per module`

Check the complete first-return graph at each candidate. A positive constant price equal to the length bound can use certified affine evaluation. Variable costs require a certified stream or component plan.

Internal C · [Implementation](../layer4/jit_compiler.c#L230-L259) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### plan_weighted

Select weighted region planners for exact mode.

`static void plan_weighted(FILE *fp, const Id4Rom *rom, Entry *plans, LoopGraph *graph)`

`at most one cascade, one stride index and one controller per module`

Try cascades, modular strides and controllers below the stream index width on component entries, joins and jump targets. Give stream discovery priority over larger controllers.

Internal C · [Implementation](../layer4/jit_compiler.c#L261-L293) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### exact_counter

Look up a named query counter in the loaded module.

`static uint64_t exact_counter(const Id4JitModule *mod, const char *name)`

`result = current thread's unsigned 64-bit value or zero`

Read the symbol after execution on the calling thread. Missing symbols, null module pointers and inactive modules yield zero. The lookup resolves thread-local storage on each call.

Internal C · [Implementation](../layer4/jit_compiler.c#L515-L519) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### jit_evaluated_rounds

Read complete traversals handled by exact evaluation during the last call.

`uint64_t jit_evaluated_rounds(const Id4JitModule *mod)`

`0 <= rounds <= jit_evaluated_cycles(module)`

Includes individually accumulated stride and stream edges. Ordinary replay and partial traversals stay outside the total. The counter resets on every callback, including a zero-cycle call.

C library · [Implementation](../layer4/jit_compiler.c#L525-L527) · [Declaration](../layer4/jit_compiler.h#L22-L22) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### jit_edge_rounds

Count individually evaluated traversals on either side of indexed blocks.

`uint64_t jit_edge_rounds(const Id4JitModule *mod)`

`0 <= edge rounds <= jit_evaluated_rounds(module)`

An indexed query may spend its whole analytical budget on edges. Subtract this count from total evaluated rounds to isolate the remaining evaluations.

C library · [Implementation](../layer4/jit_compiler.c#L529-L531) · [Declaration](../layer4/jit_compiler.h#L23-L23) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### jit_edge_cycles

Read the guest cost of individually evaluated stride and stream edges.

`uint64_t jit_edge_cycles(const Id4JitModule *mod)`

`edge rounds <= edge cycles <= jit_evaluated_cycles(module)`

This debit is already part of the analytical total. Subtract it to isolate the clock cost of other summarized work. Read on the invoking thread before another call.

C library · [Implementation](../layer4/jit_compiler.c#L533-L535) · [Declaration](../layer4/jit_compiler.h#L24-L24) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### emit_linear_exact

Derive a recurrence over GF(2) from one balanced round.

`static bool emit_linear_exact(FILE *fp, unsigned pc, const Region *r, const Logic *l, const Wiring *s)`

`T(x) = A x XOR b, T²(x) = A² x XOR A b XOR b`

Every changed output contributes its input dependencies. Accept 1 through 64 recurrent bits with affine next values and invariant guards. For q complete rounds with q >= 2, apply q - 1 rounds by binary powers. The final ordinary round reconstructs all other outputs before any partial tail.

Internal C · [Implementation](../layer4/linear_exact.h#L4-L95) · [exact fixture](../tests/test_exact.py)

`make all && python3 -B -m unittest tests.test_exact`

## Stream certification

### stream_gather

Compress selected bits of the RAM word into low positions.

`static uint32_t stream_gather(uint64_t input, uint64_t mask)`

`ascending source order, at most 32 selected bits`

Read the lowest selected bit, append it to the packed word and remove its position from the mask. A sparse projection can span both halves of RAM.

Internal C · [Implementation](../layer4/stream.h#L20-L26) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stream_expand

Scatter low bits into selected positions of a word.

`static uint64_t stream_expand(uint32_t x, uint64_t mask)`

`gather(expand(x,m),m) = x for x fitting the selected width`

Unselected positions start at zero. The same coordinate order is used for clock predicates, held outputs and the projected state.

Internal C · [Implementation](../layer4/stream.h#L28-L33) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stream_apply

Multiply a projected word by a binary matrix.

`static uint32_t stream_apply(const uint32_t *rows, unsigned n, uint32_t x)`

`output bit i = parity(rows[i] AND x)`

Each row is a packed bit mask. The number of rows is the selected state width.

Internal C · [Implementation](../layer4/stream.h#L35-L40) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stream_combine

Combine selected matrix rows with XOR.

`static uint32_t stream_combine(const uint32_t *rows, uint32_t x)`

`result = x times the row matrix over GF(2)`

Each set selector bit contributes one row. Combining each row with its own matrix computes the square.

Internal C · [Implementation](../layer4/stream.h#L42-L46) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stream_inverse

Invert a binary matrix by row elimination.

`static bool stream_inverse(uint32_t *out, const uint32_t *rows, unsigned n)`

`n <= 32, success requires a pivot in each column`

Start the output matrix at the identity. Mirror each row swap and XOR onto it. A missing pivot rejects the certificate.

Internal C · [Implementation](../layer4/stream.h#L48-L66) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stream_advance

Advance the proposed seed by binary powers of the transition.

`static uint32_t stream_advance(const Stream *s, uint32_t distance)`

`result = A^distance times seed`

Apply a power when the corresponding distance bit is set. Square the row matrix between bits. This computation checks the proposed projected period.

Internal C · [Implementation](../layer4/stream.h#L68-L77) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stream_orbit

Certify a single orbit on all nonzero words and choose an observation basis.

`static bool stream_orbit(Stream *s)`

`P = 2^width - 1, return at P and no return at P/p for any prime p dividing P`

For each coordinate, follow its observation row through one width of shifts. Invert the resulting matrix. Choose the coordinate with the smallest summed decoding weights for the price inputs. The next row in that basis determines the recurrence taps.

Internal C · [Implementation](../layer4/stream.h#L79-L107) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stream_eval

Evaluate the first-return logic at a chosen RAM input and optional additional set bit.

`static void stream_eval(const Logic *l, uint8_t *v, uint64_t ram, int extra)`

`order = constants, inputs, then gates in dependency order`

Guarded constants are already embedded in the logic. The caller proves which inputs can affect the requested output before using this restricted assignment.

Internal C · [Implementation](../layer4/stream.h#L109-L118) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stream_hold

Recognize a bit that can keep its previous value or receive a replacement.

`static bool stream_hold(Stream *s, const Logic *l, Wire w, unsigned field, uint64_t inputs)`

`at most six projected inputs plus the old output bit`

For each projected assignment evaluate the output twice, first with the old bit zero and then one. Equal results supply a replacement. The pair (0,1) retains the bit. The pair (1,0) rejects the plan. A retained bit needs a sufficient write condition on at most two inputs. The planner tracks at most 64 held fields.

Internal C · [Implementation](../layer4/stream.h#L120-L150) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stream_extract

Extract a transition, observer map, positive price table and held-bit witnesses.

`static bool stream_extract(Stream *s, const Flow *g, const Wiring *out, const Id4Rom *rom, unsigned head)`

`1 to 32 projected bits, up to 10 price bits`

Trace XOR dependencies and the actual entry guards. Preserve singular and shorter-period candidates for the component planner.

Internal C · [Implementation](../layer4/stream.h#L152-L219) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stream_certify

Derive a linear RAM projection, clock table and historical output rules.

`static bool stream_certify(Stream *s, const Flow *g, const Wiring *out, const Id4Rom *rom, unsigned head)`

`13 to 32 projected bits and 1 to 10 RAM price inputs`

Close the price dependencies under linear transition rows. Validate guards and all other changed outputs. Enumerate clock costs and require a positive bounded charge in every cell. The seed supplies an indexing origin and the orbit check validates coverage.

Internal C · [Implementation](../layer4/stream.h#L221-L225) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

## Periodic components

### cp_relation

Derive the least annihilating polynomial of the starting word.

`static uint64_t cp_relation(const Stream *s)`

`p(A)x = 0, degree at most width`

Insert successive projected words in a binary basis. A second bit mask tracks polynomial coefficients through each elimination. The first dependence supplies the polynomial.

Internal C · [Implementation](../layer4/components.h#L18-L38) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### cp_divide

Divide binary polynomials.

`static uint64_t cp_divide(uint64_t x, uint64_t p, uint64_t *remainder)`

`x = q p XOR remainder with remainder degree below degree(p)`

Cancel the leading bit with a shifted divisor and record the shift in the quotient. The divisor must be nonzero.

Internal C · [Implementation](../layer4/components.h#L40-L50) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### cp_product

Multiply residues in a binary polynomial quotient.

`static uint64_t cp_product(uint64_t x, uint64_t y, uint64_t p)`

`x y modulo p`

Accumulate selected shifted copies of x. Reduce each shift by the monic modulus before using it again. The inputs must already be reduced.

Internal C · [Implementation](../layer4/components.h#L52-L60) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### cp_power

Raise a polynomial residue to an integer power.

`static uint64_t cp_power(uint64_t x, uint64_t n, uint64_t p)`

`result = x^n modulo p`

Repeated squaring uses exact binary polynomial multiplication. Exponent zero returns the identity.

Internal C · [Implementation](../layer4/components.h#L62-L69) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### cp_order

Find the return period of an irreducible component.

`static uint32_t cp_order(uint64_t irreducible)`

`the order divides 2^degree minus one`

Remove a prime divisor from the candidate order whenever the reduced power still gives one. Test every prime in the initial candidate.

Internal C · [Implementation](../layer4/components.h#L71-L81) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### cp_jump

Advance an independently chosen projected word.

`static uint32_t cp_jump(const Stream *s, uint32_t x, uint32_t n)`

`result = A^n x`

Use a private stream copy so period checks leave the compiler's original seed unchanged.

Internal C · [Implementation](../layer4/components.h#L83-L87) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### cp_factors

Separate transient and periodic components from the actual seed.

`static bool cp_factors(ComponentPlan *p, const Stream *s)`

`period = least common multiple of primary orders`

Remove powers of X from the least relation. Factor the remainder and use polynomial projections to recover independent words. Check their XOR, component returns and minimal joint period by matrix powers.

Internal C · [Implementation](../layer4/components.h#L89-L146) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### cp_history

Certify bounded reconstruction of retained bits on this orbit.

`static bool cp_history(ComponentPlan *p, const Stream *s)`

`window = 1 + w + w(w-1)/2`

Find a visited subcube fixing at most two input bits that implies a write. Its indicator obeys a recurrence of order at most the window. Reject any unresolved held bit.

Internal C · [Implementation](../layer4/components.h#L148-L171) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### cp_span

Price a proposed partition by an affine dimension estimate.

`static void cp_span(ComponentPlan *p, const Stream *s, unsigned m, unsigned terms)`

`block starts = origin XOR B^j z with B = A^m`

Freeze the periodic parts whose orders divide m. Reduce the other block-start words by elimination. Require at most eighteen dimensions and cap block length and count separately.

Internal C · [Implementation](../layer4/components.h#L173-L221) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### cp_plan

Select a compact component index.

`static bool cp_plan(ComponentPlan *p, const Stream *s, int32_t *coeff)`

`m divides the proved steady period`

Score feasible divisors using parity support, block length, transform size and table population. An empty candidate set leaves the native path available.

Internal C · [Implementation](../layer4/components.h#L223-L233) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### cp_data

Emit component constants and clock primitives.

`static void cp_data(FILE *fp, const ComponentPlan *p, const Stream *s, const int32_t *coeff)`

`one positive price per observed bit pattern`

Store the origin, basis, transition, price masks and proof metadata. The generated stepping code works in the projected RAM coordinate order.

Internal C · [Implementation](../layer4/components.h#L235-L265) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### cp_builder

Emit an exact index for the selected periodic components.

`static void cp_builder(FILE *fp)`

`price(h) = (m a(0) + Walsh(H)[h]) / 2^q`

Collect signed parity coefficients using the offset origin and evolving basis. Check basis closure, integral charges, unique words and the complete block cycle before atomic publication.

Internal C · [Implementation](../layer4/components.h#L267-L345) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### cp_query

Emit an indexed search from arbitrary incoming machine state.

`static void cp_query(FILE *fp, unsigned pc, const Stream *s)`

`at most m + width forward probes`

Search for an indexed state, pay the probes, advance by full laps and blocks, and finish the bounded edge. Run the reserved suffix to restore history. A failed probe returns to native execution with the original state.

Internal C · [Implementation](../layer4/components.h#L347-L410) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stream_components

Lower a recognized flow into a component evaluator.

`static bool stream_components(FILE *fp, unsigned pc, const Flow *g, const Wiring *out, const Id4Rom *rom)`

`the exact plan is named component`

Extract a closed RAM projection from ROM logic, prove the partition and emit the native kernel, constants, lazy index and query function together.

Internal C · [Implementation](../layer4/components.h#L412-L425) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

## Subspace builder

### stream_span

Prove the span of block starts.

`static bool stream_span(const Stream *s, uint32_t *columns, uint32_t *feedback)`

`B = A^(2^(w/2)+1), rank = w/2`

Eliminate successive block starts and check the first dependence. The reduction word advances coordinates in the independent basis.

Internal C · [Implementation](../layer4/subspace.h#L4-L29) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stream_spectrum

Express a clock table in signed parity functions.

`static unsigned stream_spectrum(const Stream *s, int32_t *a)`

`Walsh transform applied twice multiplies every entry by the table length`

Count nonzero terms excluding the constant. Integer coefficients are common to full-period and component pricing.

Internal C · [Implementation](../layer4/subspace.h#L31-L44) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stream_transform

Generate the integer block price transform.

`static void stream_transform(FILE *fp, const Stream *s, const uint32_t *columns, uint32_t feedback, const int32_t *a)`

`sum = (length times base plus transformed histogram) / table length`

Verify divisibility, bounds, subspace traversal, distinct starts, signed corrections and the total lap before publishing the lookup arrays.

Internal C · [Implementation](../layer4/subspace.h#L46-L129) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

## Stream emission

### stream_policy

Emit a module-wide demand estimator.

`static void stream_policy(FILE *fp)`

`build when prior demand plus estimated remaining work reaches the construction estimate`

Atomic demand saturates at the estimate. The reuse comparison uses division to avoid overflowing a product of two 64-bit counts.

Internal C · [Implementation](../layer4/stream_emit.h#L6-L26) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stream_bits

Generate extraction or insertion of a sparse word.

`static void stream_bits(FILE *fp, const char *var, uint64_t mask, bool scatter)`

`one masked shift per contiguous run`

Pack in increasing bit order. The scatter form restores the positions of the same projection. Callers preserve unselected fields explicitly.

Internal C · [Implementation](../layer4/stream_emit.h#L28-L41) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stream_matrix

Generate binary matrix application as a sum of masked shifts.

`static void stream_matrix(FILE *fp, const char *name, const uint32_t *rows, unsigned n)`

`group by output position minus input position`

The transition, inverse transition and observation decoder use the same lowering. Contributions combine by XOR across shift distances.

Internal C · [Implementation](../layer4/stream_emit.h#L43-L52) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stream_prices

Emit single-return prices and a parallel sum for 64 consecutive returns.

`static void stream_prices(FILE *fp, const Stream *s, const Flow *g)`

`group cost = 64 times the constant plus signed weights times predicate population counts`

Decode the required input planes from two adjacent observation words. Evaluate the clock dependency graph bitwise. The scalar price table uses the same projected inputs.

Internal C · [Implementation](../layer4/stream_emit.h#L54-L88) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stream_restore

Recover held fields at the end of the credited span.

`static void stream_restore(FILE *fp, const Stream *s)`

`one pending bit per conditionally retained output`

Walk the inverse transition from newest to oldest. Stop at a qualifying overwrite for each pending bit or the start of the interval. A zero word needs at most one predecessor. Merge the projected state into the caller's RAM.

Internal C · [Implementation](../layer4/stream_emit.h#L90-L115) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stream_declare

Emit the stream transition, short lookup tables and index storage.

`static void stream_declare(FILE *fp, const Stream *s, bool split, unsigned terms)`

`nominal spacing at most 8192, final subspace panel one return longer`

The module constructor fills the byte tables used to advance 64 positions. The large checkpoint and reverse lookup arrays have static storage. Their contents are built lazily on a qualifying call.

Internal C · [Implementation](../layer4/stream_emit.h#L119-L204) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stream_sweep

Emit the full-period traversal builder.

`static void stream_sweep(FILE *fp)`

`one extra return closes the power-of-two grid`

The odd-width full-period plan uses the parallel word recurrence and removes the extra price when closing a lap.

Internal C · [Implementation](../layer4/stream_emit.h#L206-L240) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stream_index

Emit inverse lookup of the weighted orbit index.

`static void stream_index(FILE *fp)`

`nonzero lap charge = 2^width times the uniform mean minus the zero-word price`

Check the origin, checkpoint uniqueness, signed correction range, terminal state and charge before publishing the index. A bounded-discrepancy estimate or binary search selects a block. Keep a full traversal available for the ordinary tail.

Internal C · [Implementation](../layer4/stream_emit.h#L242-L294) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stream_query

Emit the dispatcher for exact stream evaluation.

`static void stream_query(FILE *fp, unsigned pc, const Stream *s)`

`header budget below 4096 uses the native loop, the build decision uses demand, remaining calls and the plan estimate`

Track individually evaluated edges and historical recovery separately. At the zero projection divide by the fixed return price and reserve the final update. The caller handles the last complete return and partial stop.

Internal C · [Implementation](../layer4/stream_emit.h#L296-L346) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### emit_stream

Compile a linear recurrence with a verified variable clock.

`static bool emit_stream(FILE *fp, unsigned pc, const Flow *g, const Wiring *out, const Id4Rom *rom)`

`one accepted stream per exact module`

Certify the return graph before emitting any fragment. Include a native implementation for short budgets and a failed index build. The plan marker is available to the laboratory.

Internal C · [Implementation](../layer4/stream_emit.h#L350-L369) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

## Stream counters

### stream_counter

Read a module-owned stream construction diagnostic.

`static uint64_t stream_counter(const Id4JitModule *mod, const char *name)`

`result = atomic unsigned 64-bit value or zero`

Resolve the exported object for a live module. The module diagnostics remain available until release. Missing symbols and inactive modules report zero.

Internal C · [Implementation](../layer4/jit_compiler.c#L537-L541) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### jit_stream_kind

Identify the published stream index.

`uint64_t jit_stream_kind(const Id4JitModule *mod)`

`0 absent, 1 full sweep, 2 subspace, 3 periodic components`

Look up the published byte count first. Sharing callers can observe construction only after the payload is ready.

C library · [Implementation](../layer4/jit_compiler.c#L543-L546) · [Declaration](../layer4/jit_compiler.h#L29-L29) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### jit_expect_queries

Estimate remaining invocations including the current one.

`bool jit_expect_queries(Id4JitModule *mod, uint64_t queries)`

`positive uint64 count on a live exact module`

This atomic hint influences only the choice to build an index. The default is one. Use the remaining batch length for comparable requests.

C library · [Implementation](../layer4/jit_compiler.c#L548-L554) · [Declaration](../layer4/jit_compiler.h#L30-L30) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### jit_stream_bytes

Read the size of the module's stream index.

`uint64_t jit_stream_bytes(const Id4JitModule *mod)`

`bytes = size of the stream payload`

The value persists across callbacks. It excludes code size, loader state and the compiler's temporary storage. A module with no allocated stream index reports zero.

C library · [Implementation](../layer4/jit_compiler.c#L556-L558) · [Declaration](../layer4/jit_compiler.h#L25-L25) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### jit_stream_build_ns

Read the stream index construction time.

`uint64_t jit_stream_build_ns(const Id4JitModule *mod)`

`duration in nanoseconds`

This is module metadata. Report it once per index. Each warm query sees the stored value and does not repeat the build.

C library · [Implementation](../layer4/jit_compiler.c#L560-L562) · [Declaration](../layer4/jit_compiler.h#L26-L26) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### jit_stream_probes

Count the projected steps used to find an incoming stream phase.

`uint64_t jit_stream_probes(const Id4JitModule *mod)`

`read after the callback on its invoking thread`

Phase recovery is additional host work outside the guest clock budget. A call with zero guest clocks resets this counter.

C library · [Implementation](../layer4/jit_compiler.c#L564-L566) · [Declaration](../layer4/jit_compiler.h#L27-L27) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### jit_stream_history

Count backward positions inspected to reconstruct historical writes.

`uint64_t jit_stream_history(const Id4JitModule *mod)`

`read after the callback on its invoking thread`

Recovery follows the final complete return backwards. These inspections are extra work outside the charged guest clocks. A call with zero guest clocks resets this counter.

C library · [Implementation](../layer4/jit_compiler.c#L568-L570) · [Declaration](../layer4/jit_compiler.h#L28-L28) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

## Event cascades

### digit_stage

Build one local transition, event and clock table.

`static bool digit_stage(Cascade *p, const Id4Rom *rom, unsigned head, unsigned pc, uint16_t inputs, unsigned *successor)`

`each incoming digit in 0..15 produces one local output and zero or one event`

Follow up to 255 instructions per input. Check the local write mask, restrict foreign reads to candidate invariant registers, require carry to be defined before use and require a common continuing successor.

Internal C · [Implementation](../layer4/cascade.h#L15-L62) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### bounded_history

Bound the ordinary suffix needed to reconstruct scratch state.

`static bool bounded_history(Cascade *p, const Id4Rom *rom, unsigned head)`

`accept a dependence mask that reaches zero within 80 traversals`

Propagate possible differences through the straight prefix. Fixed shifts discard bits, arithmetic widens uncertain inputs and independent writes erase uncertainty. Prefix outputs must stay separate from event digits and guarded operands.

Internal C · [Implementation](../layer4/cascade.h#L64-L101) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### certify_cascade

Check ordered stages and independence of their persistent digits.

`static bool certify_cascade(Cascade *p, const Id4Rom *rom, unsigned head)`

`2 <= stages <= 16 with distinct digit positions`

Start from a RAM load or a register ADD or SUB. Track source operands and each touched field. Proposed constants from a bounded reset walk require runtime checks. Require a final return and a bounded replay suffix.

Internal C · [Implementation](../layer4/cascade.h#L103-L134) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### emit_orbit

Tabulate a local machine from a given starting digit.

`static void emit_orbit(FILE *fp, const Digit *d, unsigned u)`

`preperiod + period <= 16`

Stop at the first repeated local value. Store prefix sums of cost and event count, the visited digits and the period totals. Repeat for every possible entry digit.

Internal C · [Implementation](../layer4/cascade.h#L136-L155) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### plan_cascade

Compose independent digit summaries and invert total cost.

`static bool plan_cascade(FILE *fp, const Id4Rom *rom, unsigned head, Entry *entry)`

`events out of stage i = inputs to stage i+1`

Use widened costs and positive weights to locate the largest affordable number of complete traversals. Reserve the certified history length, apply the earlier digit updates and finish in ordinary code.

Internal C · [Implementation](../layer4/cascade.h#L157-L192) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

## Finite controllers

### controller_effect

Describe operands used by the current instruction and its assignments.

`static void controller_effect(uint8_t ins, unsigned *read, unsigned *write)`

`four register fields, sixteen RAM fields, four flag bits`

A shift assigns C, Z and N. Arithmetic assigns all four flags. Preserved fields flow through independently. The branch input is the condition bit.

Internal C · [Implementation](../layer4/controller.h#L11-L28) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### controller_domain

Derive the state needed at a first-return header.

`static bool controller_domain(Controller *c, const Id4Rom *rom, unsigned head)`

`live = read before assignment or possibly written and possibly preserved`

Propagate incoming fields by union through all feasible and conservative control edges. Remove checked read-only constants. Decline a live projection above sixteen bits.

Internal C · [Implementation](../layer4/controller.h#L30-L66) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### controller_input

Build a representative full input from a projected index.

`static Id4State controller_input(const Controller *c, unsigned head, unsigned x)`

`input PC = header, guarded digits = proposed constants`

Expand live registers, RAM digits and flag bits in ascending field order. Unobserved fields start at zero during table certification.

Internal C · [Implementation](../layer4/controller.h#L68-L80) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### controller_index

Pack the selected fields into a vertex number.

`static unsigned controller_index(const Controller *c, Id4State s)`

`0 <= index < 2^live_bits`

Each live nibble contributes four bits and each live flag contributes one. The ordering matches expansion and the generated projection.

Internal C · [Implementation](../layer4/controller.h#L82-L92) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### controller_fill

Certify every projected first return with the scalar transition.

`static bool controller_fill(Controller *c, const Id4Rom *rom, unsigned head, uint8_t *edges)`

`1 <= traversal clocks <= 255 for every vertex`

Store the 16-bit successor and eight-bit cost in a three-byte edge. A missing return within the limit rejects the entire plan. Keep the maximum observed cost for replay.

Internal C · [Implementation](../layer4/controller.h#L94-L110) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### controller_projection

Emit the gather and scatter operations for a live vertex.

`static void controller_projection(FILE *fp, const Controller *c, bool restore)`

`omit fields outside the projection`

The scatter masks each destination independently. One reserved complete traversal reconstructs outputs assigned on every return.

Internal C · [Implementation](../layer4/controller.h#L112-L125) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### emit_controller

Emit weighted powers, recurrent lap totals and bounded lookup.

`static void emit_controller(FILE *fp, const Controller *c, unsigned head, const uint8_t *edges)`

`power j represents 2^j consecutive returns`

The constructor composes up to N returns for an N-vertex domain. Every Nth image lies on a cycle. Consume affordable full laps and descend the powers for the residual budget. Reserve the largest traversal cost for ordinary execution.

Internal C · [Implementation](../layer4/controller.h#L127-L175) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### plan_controller

Compile a bounded finite first-return graph from the live domain.

`static bool plan_controller(FILE *fp, const Id4Rom *rom, unsigned head, Entry *entry)`

`N = 2^b, 0 <= b <= 16`

Allocate 3N bytes for certification. Emit the region and update its entry descriptor only after every edge passes. The generated module stores the powers and cycle weights.

Internal C · [Implementation](../layer4/controller.h#L177-L189) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

## Modular strides

### stride_apply

Interpret one instruction with operand-availability checks.

`static bool stride_apply(Id4State *s, unsigned *known, unsigned *flags, uint8_t ins)`

`reads are a subset of known registers and defined branch flags`

A successful instruction extends the known register and flag masks. A branch on a stale condition rejects the candidate.

Internal C · [Implementation](../layer4/stride.h#L21-L35) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stride_setup

Find stable guards and the straight prefix leading to the first digit.

`static bool stride_setup(Stride *p, const Id4Rom *rom, uint8_t head)`

`header to first RAM load within 256 instructions`

Track writes over the return graph. Prefix operations may initialize registers using constants and known operands. Require every changed register to be initialized in the traversal.

Internal C · [Implementation](../layer4/stride.h#L37-L78) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stride_digit

Prove a word digit performs one fixed addition.

`static bool stride_digit(Stride *p, const Id4Rom *rom, unsigned slot)`

`sum = incoming digit + addend + incoming carry`

Enumerate all sixteen inputs and every applicable carry value. Check the store, outgoing carry, common successor and path cost for each carry. Word significance follows visit order.

Internal C · [Implementation](../layer4/stride.h#L80-L117) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stride_same

Compare both the guest debit and packed accumulator update.

`static bool stride_same(StrideEvent a, StrideEvent b)`

`equal event = equal clocks and equal digit deltas`

An event change in either coordinate affects the generated prefix index.

Internal C · [Implementation](../layer4/stride.h#L119-L121) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stride_observe

Interpret an observer on a driver key and a starting bin value.

`static bool stride_observe(Stride *p, const Id4Rom *rom, unsigned key, unsigned initial, StrideEvent *out)`

`one accumulator digit per observer path`

Reads can discover another driver nibble and restart certification. Reject a second distinct accumulator or an invalid store. Require a bounded return and record the additive change modulo sixteen.

Internal C · [Implementation](../layer4/stride.h#L123-L160) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stride_truth

Check the observer for every driver key and initial bin.

`static bool stride_truth(Stride *p, const Id4Rom *rom)`

`up to 16^3 keys times 16 bin values`

For each key the debit and packed change must agree across all starting values. A changed key layout restarts enumeration.

Internal C · [Implementation](../layer4/stride.h#L162-L171) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stride_lookup

Map a post-addition driver word to its certified event.

`static StrideEvent stride_lookup(const Stride *p, uint32_t x)`

`key = concatenation of the selected driver nibbles`

Extract positions in discovery order, independent of their physical RAM addresses.

Internal C · [Implementation](../layer4/stride.h#L173-L178) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stride_limits

Select a bounded block size and difference pitch.

`static bool stride_limits(Stride *p)`

`index bits <= 20, estimated initialization work <= 2^26`

Find the lowest bit that can alter the observer. Search power-of-two pitches, bound work, compute the maximum traversal reserve and lift the odd stride inverse by repeated precision doubling.

Internal C · [Implementation](../layer4/stride.h#L180-L217) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### certify_stride

Join a modular word update to an additive observer.

`static bool certify_stride(Stride *p, const Id4Rom *rom, uint8_t head)`

`one to eight distinct driver digits, odd step, at most three observed digits`

Prove each digit and observer table, restart on newly discovered inputs and enforce the index limits. An odd stride visits the entire word ring.

Internal C · [Implementation](../layer4/stride.h#L219-L234) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stride_emit_values

Emit the observer table and the price of digit carries.

`static void stride_emit_values(FILE *fp, const Stride *p)`

`cost = fixed prefix and base + observer + carry differences`

Generate both a prefix charge for aligned blocks and the local carry debit needed during an edge traversal.

Internal C · [Implementation](../layer4/stride.h#L236-L268) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stride_emit_index

Emit module initialization for the weighted stride index.

`static void stride_emit_index(FILE *fp)`

`prefix summaries combine integer costs and sixteen independent residues modulo 16`

Use differences between displaced events, seed each pitch class, integrate the block values and add the cumulative carry charges. Each stored summary uses two unsigned 64-bit words.

Internal C · [Implementation](../layer4/stride.h#L270-L313) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### stride_emit_query

Emit lookup from an arbitrary driver phase with exact accounting.

`static void stride_emit_query(FILE *fp, unsigned head, const Stride *p)`

`phase = current word times inverse stride + 1 modulo the word size`

Evaluate the two partial blocks individually. Divide over complete periods and binary search the remaining indexed prefix. Restore driver and accumulator nibbles and reserve one traversal bound for ordinary replay.

Internal C · [Implementation](../layer4/stride.h#L315-L356) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

### plan_stride

Install a certified modular-stride query region.

`static bool plan_stride(FILE *fp, const Id4Rom *rom, unsigned head, Entry *entry)`

`emit values, index constructor and query in that order`

A failed allocation or rejected certificate leaves the entry available to the next planner. Initialization occurs while loading the generated module.

Internal C · [Implementation](../layer4/stride.h#L358-L370) · [weighted fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk.WeightedTests`

## RAM carry and borrow

### return_length

Count a side exit back to a RAM loop header.

`static unsigned return_length(const Id4Rom *rom, unsigned pc, unsigned head, bool *used)`

`cost = number of NOP and JMP instructions before the header`

Mark the visited addresses. A data operation, conditional branch or path exceeding 255 instructions returns the rejection sentinel 256.

Internal C · [Implementation](../layer4/carry.h#L11-L21) · [exact fixture](../tests/test_exact.py)

`make all && python3 -B -m unittest tests.test_exact`

### certify_carry

Check a chain of adjacent RAM digits with one guarded unit operand.

`static bool certify_carry(Carry *p, const Id4Rom *rom, unsigned head)`

`4 <= digits <= 16, Rsrc = 1, outgoing digit = (incoming digit ± 1) mod 16`

Restrict each stage to a load, ADD or SUB, store, optional NOT and branch. Evaluate all 16 incoming digits with the scalar ISA to check the store and branch, and record the exit flags and R0. The complete-round cost includes the return path.

Internal C · [Implementation](../layer4/carry.h#L23-L80) · [exact fixture](../tests/test_exact.py)

`make all && python3 -B -m unittest tests.test_exact`

### emit_carry_inverse

Invert cumulative carry or borrow costs.

`static void emit_carry_inverse(FILE *fp, const Carry *p)`

`prefix cost at k <= budget < prefix cost at k+1`

Use division for a uniform price. A nondecreasing schedule with maximum at most sixteen times the minimum admits a rounded reciprocal and bounded correction. Other schedules use widened cumulative costs and binary search.

Internal C · [Implementation](../layer4/carry.h#L82-L137) · [exact fixture](../tests/test_exact.py)

`make all && python3 -B -m unittest tests.test_exact`

### emit_carry

Emit packed RAM updates, guest costs and final state recovery.

`static void emit_carry(FILE *fp, unsigned head, const Carry *p, bool exact)`

`word after k rounds = (word ± k) mod 16^digits`

Native execution takes one unit step and charges its observed propagation depth. Exact evaluation uses boundary crossings to find the largest affordable k. Both modes use the previous word to recover R0 and flags, preserve other RAM digits and return unused clocks to the instruction tail.

Internal C · [Implementation](../layer4/carry.h#L139-L171) · [exact fixture](../tests/test_exact.py)

`make all && python3 -B -m unittest tests.test_exact`

## Loop analysis

### branch_to

Compute a relative branch target from the current address.

`static uint8_t branch_to(uint8_t pc, uint8_t ins)`

`target = (pc + signed low nibble) mod 256`

The displacement range is −8 through +7, including a self-branch at zero.

Internal C · [Implementation](../layer4/packed_loop.h#L23-L25) · [regions fixture](../tests/test_regions.c)

`make build/test_regions && ./build/test_regions`

### after

Follow an instruction with a single known successor.

`static uint8_t after(uint8_t pc, uint8_t ins)`

`JMP takes its target, ordinary instructions advance one byte`

The discovery pass handles conditional forks before calling this helper.

Internal C · [Implementation](../layer4/packed_loop.h#L27-L29) · [regions fixture](../tests/test_regions.c)

`make build/test_regions && ./build/test_regions`

### writes

Identify which register an instruction may change.

`static unsigned writes(uint8_t ins)`

`bit i set means Ri can change`

Both LD and LDI write R0. The set of writes across every arm constrains which entry constants survive.

Internal C · [Implementation](../layer4/packed_loop.h#L100-L105) · [regions fixture](../tests/test_regions.c)

`make build/test_regions && ./build/test_regions`

### loop_graph

Enumerate cyclic PCs from both outcomes of the padded ROM control graph.

`static LoopGraph loop_graph(const Id4Rom *rom)`

`reach(i,j) and reach(j,i) place distinct PCs in the same component`

Use nonempty paths and modulo-256 successors. Prioritize reachable component entries, joins, explicit targets and remaining cyclic PCs in that order. A reset trace breaks ties. Discovery proposes headers and every plan must pass its own certificate.

Internal C · [Implementation](../layer4/packed_loop.h#L37-L98) · [regions fixture](../tests/test_regions.c)

`make build/test_regions && ./build/test_regions`

### entry_constants

Propagate immediate loads and moves from reset to a possible loop header.

`static void entry_constants(Region *r, const Id4Rom *rom, unsigned head)`

`guard[i] = known digit or -1`

Follow the actual reset path for up to 256 instructions, including branches and address wraparound. A missing header or a write to the register invalidates the proposed constant. Runtime guards recheck the surviving values.

Internal C · [Implementation](../layer4/packed_loop.h#L107-L118) · [regions fixture](../tests/test_regions.c)

`make build/test_regions && ./build/test_regions`

### accessed_bits

Bound the RAM width needed for a memory access.

`static unsigned accessed_bits(uint8_t ins)`

`LD or ST uses 4 * (address + 1) bits`

Other operations return zero. The loop tracks the maximum over both sides of every fork.

Internal C · [Implementation](../layer4/packed_loop.h#L120-L122) · [regions fixture](../tests/test_regions.c)

`make build/test_regions && ./build/test_regions`

### discover

Trace one loop at matching instruction depths on both branch arms.

`static bool discover(Region *r, const Id4Rom *rom, uint8_t head)`

`4 <= length <= 256, forks >= 1`

Both arms must return to the header together. Early revisits and nested forks before a join reject the candidate. Ordinary JIT execution remains available.

Internal C · [Implementation](../layer4/packed_loop.h#L124-L157) · [regions fixture](../tests/test_regions.c)

`make build/test_regions && ./build/test_regions`

## Logic

### gate

Fold constants and share a pair of Boolean inputs.

`static Wire gate(Logic *l, char op, Wire a, Wire b)`

`a XOR a = 0, a AND a = a, a OR a = a`

Inputs use canonical order. Wires 0 and 1 represent constants. Exceeding the 2,048-slot limit marks the graph unusable.

Internal C · [Implementation](../layer4/packed_loop.h#L159-L178) · [logic fixture](../tests/test_logic.c)

`make build/test_logic && ./build/test_logic`

### lower_op

Apply one data instruction to the current bit expressions.

`static void lower_op(Logic *l, Wiring *s, uint8_t ins)`

`84 bits = 64 RAM + 16 registers + 4 flags`

Addition propagates a carry through four bits. Overflow is the XOR of the carry into and out of the sign bit. Subtraction complements its second operand and starts with carry one.

Internal C · [Implementation](../layer4/packed_loop.h#L180-L226) · [logic fixture](../tests/test_logic.c)

`make build/test_logic && ./build/test_logic`

### lower_region

Join the symbolic outcomes of equal-cost paths.

`static bool lower_region(const Region *r, const Id4Rom *rom, Logic *l, Wiring *s)`

`output = fallthrough XOR (predicate AND (taken XOR fallthrough))`

The predicate is the flag at the fork. Each arm can subsequently change the flags used at later forks.

Internal C · [Implementation](../layer4/packed_loop.h#L228-L257) · [logic fixture](../tests/test_logic.c)

`make build/test_logic && ./build/test_logic`

## Native emission

### simple_inputs

Recognize a constant, RAM wire or pairwise XOR of those inputs.

`static bool simple_inputs(const Logic *l, Wire w)`

`0 and 1 are constant wires`

Other sources retain their individual bit expressions.

Internal C · [Implementation](../layer4/packed_loop.h#L259-L262) · [codegen fixture](../tests/test_codegen.py)

`make codegen`

### scatter_input

Align one set of bit operands to their destination lanes.

`static void scatter_input(FILE *fp, const Logic *l, const Wire *lane, unsigned width)`

`shift = destination - source`

Build a mask per distance, including repeated sources and constant contributions.

Internal C · [Implementation](../layer4/packed_loop.h#L264-L279) · [codegen fixture](../tests/test_codegen.py)

`make codegen`

### map_flow

Compute control flow through the first return to the header.

`static bool map_flow(Flow *g, const Id4Rom *rom, unsigned head)`

`post(v) = {v} union the intersection of successor sets`

Node 256 terminates a trip. Every reachable node must have a route to it. The closest common postdominator supplies a branch join.

Internal C · [Implementation](../layer4/packed_loop.h#L336-L398) · [codegen fixture](../tests/test_codegen.py)

`make codegen`

### lower_span

Compile one interval between a fork and its join.

`static bool lower_span(Flow *g, const Id4Rom *rom, Wiring *s, unsigned pc, unsigned end, Wire active, unsigned depth, int *base, unsigned *bound)`

`debit = base + sum(weight × active predicate)`

Both paths begin with the same wiring. Join the effects of the selected path. Recursion, instruction growth and gate allocation have independent bounds.

Internal C · [Implementation](../layer4/packed_loop.h#L400-L440) · [codegen fixture](../tests/test_codegen.py)

`make codegen`

### compile_flow

Construct a bounded variable-cost round and its entry conditions.

`static bool compile_flow(Flow *g, const Id4Rom *rom, unsigned head, Wiring *s)`

`minimum available budget = largest compiled path bound`

A second lowering pass can specialize registers proven to leave a round with constant values. The emitter checks each such assumption on entry.

Internal C · [Implementation](../layer4/packed_loop.h#L442-L480) · [codegen fixture](../tests/test_codegen.py)

`make codegen`

### emit_cell

Reduce a complex function to one host constant.

`static bool emit_cell(FILE *fp, const Logic *l, const Wire *bits, const int *weight, unsigned id, unsigned size)`

`16 four-bit outputs or 64 single-bit outputs`

Compute every combination of the selected input bits. For debit functions, factor out a common scale and minimum. The result represents one nibble or the current trip cost.

Internal C · [Implementation](../layer4/packed_loop.h#L482-L550) · [codegen fixture](../tests/test_codegen.py)

`make codegen`

### emit_cost

Emit the signed branch contributions for one iteration.

`static void emit_cost(FILE *fp, const Flow *g)`

`cost = constant + sum(weight × bit)`

A population count combines RAM bits with an equal weight. All terms use the pre-update state.

Internal C · [Implementation](../layer4/packed_loop.h#L552-L569) · [codegen fixture](../tests/test_codegen.py)

`make codegen`

### emit_packed_ram

Combine wires that move the same distance into masked shifts.

`static void emit_packed_ram(FILE *fp, const Logic *l, const Wiring *s, unsigned width, bool pack)`

`displacement = destination bit - source bit`

A reused bit expands through unsigned subtraction from zero and a destination mask. XOR combines contributions to the new word.

Internal C · [Implementation](../layer4/packed_loop.h#L281-L326) · [codegen fixture](../tests/test_codegen.py)

`make codegen`

### emit_kernel

Emit a native loop that advances one complete guest round per pass.

`static void emit_kernel(FILE *fp, unsigned pc, const Region *r, const Logic *l, const Wiring *s, const Flow *flow)`

`cycles' = cycles - actual cost`

The 32-bit form preserves upper RAM on exit. The function returns a residual cycle count. Compiling with ID4_AUDIT adds per-round counters.

Internal C · [Implementation](../layer4/packed_loop.h#L571-L626) · [codegen fixture](../tests/test_codegen.py)

`make codegen`

### plan_regions

Find balanced first returns in closed strongly connected components.

`static LoopGraph plan_regions(FILE *fp, const Id4Rom *rom, Entry *plans, bool exact)`

`each component receives at most one plan`

Try candidate headers in graph order. Native mode emits the first certified balanced kernel. Exact mode keeps searching after an affine rejection.

Internal C · [Implementation](../layer4/packed_loop.h#L630-L648) · [codegen fixture](../tests/test_codegen.py)

`make codegen`

### emit_entry

Guard the fast path and return an exact partial-round state.

`static void emit_entry(FILE *fp, int pc, const Entry *r)`

`cycles >= length, flags <= 15, all register guards match`

An exact round boundary returns at the loop header. A residual budget enters single-step code. A failed guard keeps the ordinary block path.

Internal C · [Implementation](../layer4/packed_loop.h#L650-L658) · [codegen fixture](../tests/test_codegen.py)

`make codegen`

## Execution

### main

Load a single ROM and execute one or more reset runs.

`int main(int argc, char **argv)`

`one JSON line per successful run`

Exit codes are 0 for success, 1 for an execution failure and 2 for invalid arguments or ROM input. Repeats can reuse the compiled module.

Internal C · [Implementation](../src/hyper_cpu.c#L310-L359) · [dispatch fixture](../tests/test_all.py)

`make engine-test`

### engine_run

Dispatch one execution and reconcile its cycle counts.

`static int run(const Id4Rom *image, const Config *cfg, Id4JitModule *module, unsigned run_id, unsigned remaining)`

`cycles = scalar_cycles + spec_committed + l4_jit_cycles + skipped_cycles`

Hyper tries cache dispatch and cycle checks before the JIT handoff. The automatic JIT threshold is 4,096 completed cycles with at least 500,000 left. In exact_state mode, skipped_cycles records mathematical evaluation and l4_jit_cycles records the remaining execution. eff_ghz and speedup_vs_3ghz both report zero.

Internal C · [Implementation](../src/hyper_cpu.c#L110-L300) · [dispatch fixture](../tests/test_all.py)

`make engine-test`

### engine_time

Read the host clock for one execution.

`static double now_sec(void)`

`seconds = tv_sec + tv_nsec * 1e-9`

The wall interval includes cache load and save, verification and compilation when needed. Argument parsing and printing occur outside this interval.

Internal C · [Implementation](../src/hyper_cpu.c#L16-L20) · [dispatch fixture](../tests/test_all.py)

`make engine-test`

### number

Validate a positive decimal command-line quantity.

`static uint64_t number(const char *s, uint64_t max)`

`accepted values = 1 through max`

The zero result marks invalid input. Each caller chooses its field limit.

Internal C · [Implementation](../src/hyper_cpu.c#L302-L308) · [dispatch fixture](../tests/test_all.py)

`make engine-test`

### hex_nibble

Decode one case-insensitive hexadecimal digit.

`static int hex_nibble(char c)`

`digit = 0 through 15`

A negative result signals a character outside the alphabet.

Internal C · [Implementation](../src/hyper_cpu.c#L22-L27) · [dispatch fixture](../tests/test_all.py)

`make engine-test`

### parse_hex

Load a ROM from pairs of hexadecimal digits.

`static size_t parse_hex(const char *s, uint8_t *out, size_t max_len)`

`two digits per byte, most significant first`

Whitespace may separate digits. A trailing half-byte, an illegal character or excess data causes rejection.

Internal C · [Implementation](../src/hyper_cpu.c#L29-L44) · [dispatch fixture](../tests/test_all.py)

`make engine-test`

### read_rom_file

Copy ROM bytes from a file or standard input.

`static size_t read_rom_file(const char *path, uint8_t *out, size_t max_len)`

`1 <= size <= 256`

The path - selects standard input. Oversize input, empty input and read failures produce zero length.

Internal C · [Implementation](../src/hyper_cpu.c#L46-L53) · [dispatch fixture](../tests/test_all.py)

`make engine-test`

### feed_hashlife

Store verified adjacent transitions and their compositions.

`static void feed_hashlife(SpacetimeCache *cache, const Id4Rom *rom, const Id4State *states, uint32_t count)`

`states needed = count + 1`

The driver also records slices of 4, 8 or 16 steps at the start of a batch and at backward transfers when enough steps remain.

Internal C · [Implementation](../src/hyper_cpu.c#L55-L69) · [dispatch fixture](../tests/test_all.py)

`make engine-test`

### seed_hashlife_from_cycle

Populate cache entries from a certified periodic orbit.

`static void seed_hashlife_from_cycle(SpacetimeCache *cache, const Id4Rom *rom, Id4State entry, uint64_t period)`

`exit index = 2^k mod period, k = 1 through 50`

The replay buffer holds one period of at most 65,536 states. Failure to allocate the buffer leaves the cache unchanged.

Internal C · [Implementation](../src/hyper_cpu.c#L71-L85) · [dispatch fixture](../tests/test_all.py)

`make engine-test`

### check_jit

Validate the generated module at its actual handoff state.

`static bool check_jit(const Id4Rom *rom, Id4JitFn fn, Id4State start)`

`stops = 1, 15, 16, 31, 32, 33, 47, 64, 65, 127, 256, 4097`

A scalar replay provides the expected state at each stop. This is a finite sample. Separate tests cover other starting states and ROMs.

Internal C · [Implementation](../src/hyper_cpu.c#L87-L101) · [dispatch fixture](../tests/test_all.py)

`make engine-test`

## Programming

### assemble

Translate assembly into one binary ROM.

`sdk.isa.assemble(source)`

`one emitted instruction = one byte`

Relative labels use the branch address as the origin. The assembler checks register numbers, nibble ranges and branch reach.

Python · [Implementation](../sdk/isa.py#L110-L141) · [python fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk`

### decode

Render a single byte as lossless assembly.

`sdk.isa.decode(byte)`

`assemble(decode(b)) = bytes([b])`

Ignored operand bits are preserved through explicit operands when needed.

Python · [Implementation](../sdk/isa.py#L43-L57) · [python fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk`

### disassemble

Render all supplied bytes in address order.

`sdk.isa.disassemble(image)`

`assemble(disassemble(image)) = image`

The output uses one instruction per line. It includes every byte, even those skipped by jumps.

Python · [Implementation](../sdk/isa.py#L60-L61) · [python fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk`

### trace

Yield independent instruction records starting from reset.

`sdk.runtime.trace(image, cycles)`

`one TraceStep per guest cycle`

The address and instruction describe the fetch. PC, registers, flags and RAM describe the state after the instruction. Use short traces for debugging.

Python · [Implementation](../sdk/runtime.py#L51-L52) · [python fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk`

### run

Launch the native engine with a checked ROM and cycle count.

`sdk.runtime.run(image, cycles, *, mode="strict", verify=False, executable=None)`

`default mode = strict`

Choose mode='exact' for a state query. The wrapper checks state ranges and accounts for all cycles. Request verify=True for an independent instruction-by-instruction replay and final-state comparison.

Python · [Implementation](../sdk/runtime.py#L114-L139) · [python fixture](../tests/test_sdk.py)

`make all && python3 -B -m unittest tests.test_sdk`

## Checks

Use `make sdk-check` to validate this page and its index. The commands below run the corresponding executable tests. The electrical and code generation checks require additional time. The [catalog tests](../tests/test_catalog.py) also cover the API fingerprint and reference adapter.

| Fixture | Coverage | Command |
|---|---|---|
| [components](../tests/test_components.c) | State packing and the lifetime of C objects | `make build/test_components && ./build/test_components` |
| [adapter](../tests/test_catalog.py) | State and energy fields in the electrical adapter | `python3 -B -m unittest tests.test_catalog` |
| [anchors](../tests/test_anchors.py) | Reference instruction traces, electrical samples and the switch contract | `make anchors` |
| [dispatch](../tests/test_all.py) | CLI options, validation, loop regressions and end states | `make engine-test` |
| [affine](../tests/check_affine.c) | Loop certificates and exact period accounting | `make build/check_affine && ./build/check_affine` |
| [batch](../tests/check_batch.c) | Batch lengths and rollback boundaries | `make build/check_batch && ./build/check_batch` |
| [simd](../tests/test_avx512.c) | Scalar agreement for all 256 instruction bytes | `make build/test_avx512 && ./build/test_avx512` |
| [cache](../tests/test_cache.c) | File integrity, composition and accounting | `make stress` |
| [slices](../tests/test_slices.c) | Trace reuse with changed input bits | `make build/test_slices && ./build/test_slices` |
| [jit](../tests/test_jit.c) | Generated code against the scalar evaluator | `make build/test_jit && ./build/test_jit` |
| [exact](../tests/test_exact.py) | Exact state queries, entry guards and accounting for evaluated clocks | `make all && python3 -B -m unittest tests.test_exact` |
| [weighted](../tests/test_sdk.py) | Sixteen published images, independent replay, exact debits, native and exact C calls, split execution and thread-local counters | `make all && python3 -B -m unittest tests.test_sdk.WeightedTests` |
| [logic](../tests/test_logic.c) | Boolean operators, arithmetic and branch joins | `make build/test_logic && ./build/test_logic` |
| [regions](../tests/test_regions.c) | Branch shapes, register guards and resuming at arbitrary stops | `make build/test_regions && ./build/test_regions` |
| [codegen](../tests/test_codegen.py) | Native and counted kernels with altered ROMs and exact cycle budgets | `make codegen` |
| [python](../tests/test_sdk.py) | Assembly, disassembly, tracing and native execution | `make all && python3 -B -m unittest tests.test_sdk` |

The [release guide](Release.md) covers refreshing and packaging the catalog.
