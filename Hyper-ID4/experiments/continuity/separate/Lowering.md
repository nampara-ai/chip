# The eight-level post-decrement nest

[Input C](nested.c) · [Lowering and clock calculation](lower.py) · [Independent scalar checks](check.c) · [Recorded runs](measurements.json) · [Replay](report.py)

## Scope

This is a hand-designed lowering for the supplied form of nested loops. The extractor accepts one through eight distinct local byte variables, decimal byte constants, a post-decrement condition on each and an empty innermost body. It verifies the remaining source structure. The generator uses the bounds to emit individual initializations. The instruction stream includes every successful and unsuccessful test. It contains no total clock constant or precomputed answer.

The source test reads the old unsigned byte, writes the old value minus one modulo 256 and enters the body exactly when the old value was positive. Every initialized byte eventually crosses zero and receives 255 on its last failing test. The guest representation maintains the logical value at each completed initialization and condition. The C locals have distinct lifetimes. The final RAM snapshot preserves their last stored values even after scope exit. Each guest byte occupies two nibbles, so an intermediate guest clock can expose a partially updated byte. An unchanged upper nibble needs no guest store. The comparison concerns the logical reads, writes and loop control of this closed program. Device-specific bus transactions, external volatile interactions and the host C ABI fall outside the model.

## Guest layout

The reset state is all zero. Two instructions set R1 to one. R0 is scratch. The low and high nibbles of rj are RAM digits 2j and 2j+1. The block for depth d from the outside starts at B = 2 + 19d. Each branch displacement is relative to its own instruction. The 155-byte ROM ends with a trampoline for the empty body.

| Offset from B | Operation |
| --- | --- |
| 0, 1, 3, 4, 5 | Load low constant, jump over the return lane, store low, load high constant, store high |
| 6, 7, 8, 9, 11 | Load low, subtract R1, store low, jump to the carry test, branch to 17 if no borrow |
| 12, 14, 15, 16 | Jump over the return lane, load high, subtract R1, store high |
| 17 | On no borrow, branch to the next block at offset 19. Otherwise continue to 18 |
| 18, 10, 2, parent 13 | A failed inner test follows four jumps back to the parent test at parent offset 6 |
| 18 in the outermost block | Terminal PC 20, represented by a self-jump |
| 19 after the deepest block, then 13 | Two jumps back to the deepest test |

Stores and unconditional jumps preserve flags. Subtracting one sets carry exactly when the operand was nonzero. The first branch skips the upper update exactly when the lower nibble was positive. Otherwise the upper subtraction decides whether the old byte was positive. Storing both nibbles before the final branch on a borrow implements the failing write of 255. The unused lane at offset 2 in the outer block is unreachable from reset.

## Counting clocks

For bound b, let I be the number of initializations. The outermost I is one. Each child receives the number of successful body entries of its parent. Thus P = Ib is the number of positive tests, T = P + I the number of all tests, and H = I (1 + floor(b/16)) the number of high-nibble decrements. The high path executes once for each positive multiple of sixteen and once at zero per initialization. The number of byte underflows is I.

Each level costs 5I + 6T + 4H clocks. Add 4I on each inner level for the failed-test return lane. Add 2P at the deepest level for empty-body jumps. Finally include two reset instructions. The endpoint is the first arrival at PC 20. The measured interval executes zero terminal self-jumps.

| Byte | Initializations | Post-decrements | Successful tests | Writes of 255 on failure | High decrements | Guest clocks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| r7 | 1 | 7 | 6 | 1 | 1 | 51 |
| r6 | 6 | 96 | 90 | 6 | 6 | 654 |
| r5 | 90 | 1,530 | 1,440 | 90 | 180 | 10,710 |
| r4 | 1,440 | 24,480 | 23,040 | 1,440 | 2,880 | 171,360 |
| r3 | 23,040 | 391,680 | 368,640 | 23,040 | 46,080 | 2,741,760 |
| r2 | 368,640 | 6,266,880 | 5,898,240 | 368,640 | 737,280 | 43,868,160 |
| r1 | 5,898,240 | 100,270,080 | 94,371,840 | 5,898,240 | 11,796,480 | 701,890,560 |
| r0 | 94,371,840 | 1,604,321,280 | 1,509,949,440 | 94,371,840 | 188,743,680 | 14,250,147,840 |
| Total before reset cost | 100,663,297 | 1,711,276,033 | 1,610,612,736 | 100,663,297 | 201,326,587 | 14,998,831,095 |

**The first terminal arrival occurs at clock 14,998,831,097.** The final packed registers are 31, flags 4 and all sixty-four RAM bits are set. At two clocks before arrival PC is 18 and the top RAM nibble is zero. One clock before arrival PC is 19 and the high store has completed. One further clock after arrival leaves the entire state unchanged. Separate native runs checked all three neighboring deadlines.

## Independent checks

The C checker starts from the emitted bytes and the scalar ID4 instruction semantics. It verifies every input byte with each of sixteen initial flag values at every test, for 32,768 cases. It checks control destinations, packed registers, updated byte, neighboring memory, arithmetic flags, high-load visits and terminal stability. It measures actual block lengths while stepping. For a level with bound b the cost of a complete invocation is its measured initialization length, plus the sum of those measured test lengths for inputs zero through b, plus b times the child cost. Accumulating this recurrence from the inside out also checks the top-down invocation counts. The C and Python procedures share the proposed block entry addresses. The full native endpoint probes check the production run from reset.

Further checks step 260 smaller nests from reset to first terminal arrival, including all 256 single-byte constants and cases with zero-trip loops. They cover 346,723 individual guest clocks. Changing one low or high subtraction, destination or branch per block gives 48 independent faulty images. Each must fail the scalar checker.

## Measurements and replay

One thread on AMD EPYC 9V74 logical CPU 7, GCC 14.2.0. Each mode ran once cold and three more times using the same JIT module. The native command used --jit-only --no-skip. The exact command used --exact. The driver measured wall time within the process. The two modes ran successively. This small sample has no statistical claim about relative speed.

| v3.8 mode | First wall seconds | Median warm wall seconds | Guest clocks through JIT | Analytically evaluated clocks |
| --- | ---: | ---: | ---: | ---: |
| Native | 6.933212018 | 7.400389311 | 14,998,831,097 | 0 |
| Exact requested | 7.420135763 | 6.930099985 | 14,998,831,097 | 0 |

The native median corresponds to approximately 2.027 billion guest clocks per host second. The v3.8 exact route delegated the entire interval to its JIT. The guest clock rate counts emulated ID4 instructions. A C condition spans multiple such instructions.

From this directory run `python3 -B report.py check` to regenerate the ROM, run the scalar checks and verify all recorded states, counters and timing arithmetic. Replay uses the recorded wall samples. Run `python3 -B report.py race 7` on Linux with an available logical CPU to collect fresh samples. Generated files live under `../../../build/continuity/separate/`. Run `python3 -B lower.py` for just the ROM and the per-level clock calculation. The output file is `../../../build/continuity/separate/nested.rom`.
