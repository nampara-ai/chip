# Independent variable-price ROMs

Run `python3 domain.py` in this directory with assertions enabled to regenerate `domain.json`. The generator uses the ID4 instruction definitions in `include/id4_state.h` and the scalar CPU in `reference/ID4-3G/verify/id4.py`. It seeds Python's Random with the big-endian integer SHA-256 digest of the ASCII blind seed from `seeds.json` concatenated with `/domain`. Generation and validation use no compiler input or feedback.

The design fixes 12 cases. For each case the generator draws feedback masks until the first distinct full-period mask at its width. The 181 mask draws produced 12 assembled ROMs. All 12 passed and appear below. The family and shift direction vary together, so this sample cannot isolate their individual effects.

| ROM | Bits | Shift | Return | Mask | Price input bits | Distinct prices | Scalar returns checked |
| --- | ---: | --- | --- | --- | ---: | ---: | ---: |
| dom_01 | 16 | right | wrap | 0xe67a | 1 | 2 | 130 |
| dom_02 | 20 | left | wrap | 0x5a021 | 4 | 10 | 148 |
| dom_03 | 24 | right | reverse | 0xeee7a3 | 8 | 28 | 392 |
| dom_04 | 16 | left | reverse | 0xa321 | 6 | 8 | 192 |
| dom_05 | 20 | right | wrap | 0xa3f42 | 5 | 8 | 164 |
| dom_06 | 24 | left | wrap | 0x52c313 | 3 | 5 | 144 |
| dom_07 | 16 | right | reverse | 0x8ad0 | 7 | 14 | 256 |
| dom_08 | 20 | left | reverse | 0xaf2e3 | 2 | 4 | 136 |
| dom_09 | 24 | right | wrap | 0xb41332 | 4 | 6 | 152 |
| dom_10 | 16 | left | wrap | 0x7997 | 8 | 9 | 384 |
| dom_11 | 20 | right | reverse | 0xa0aa9 | 6 | 20 | 196 |
| dom_12 | 24 | left | reverse | 0xf9a8a7 | 5 | 6 | 168 |

## State and period

Pack RAM nibbles in the order of `cells`, least significant first, to obtain x. At the first visit to `head`, x equals the nonzero `initial`. At every visit all registers are zero, flags equal 1 and remaining RAM cells are zero. Initialization takes exactly `head` instructions.

Let b be the outgoing bit of a one-place logical shift. The return map T shifts x within its width, then XORs the result with b times `mask`. Both terms are homogeneous linear maps over GF(2). The ROM saves b replicated in all four bits of R1 and traverses cells from the receiving end toward the source of cross-cell bits. Each neighbor therefore still holds its original value when read. Right shifts store the shifted nibble, then conditionally overwrite it with the tapped value for b equal to one. Left shifts AND each tap nibble with R1 before XOR. The final instructions clear all registers and set flags by adding zero to zero.

For width n let P = 2ⁿ − 1. Repeated squaring of the basis columns verifies T raised to P sends 1 to 1. For each distinct prime divisor p of P, `witnesses[p]` records T raised to P/p applied to 1. Every witness differs from 1. The least period divides P and every proper divisor of P divides some P/p. The period is therefore P. Zero is fixed, so this orbit contains every nonzero vector including the initial state.

## Price and scalar checks

Wrap returns use forward jumps through address 255. Reverse returns use a chain of short backward jumps. Short conditional branches test carry or masked zero, including paths that jump backward and rejoin via an unconditional jump. In `terms`, each triple [m, z, d] adds d instructions to `base` when the truth value of ((x AND m) == 0) equals z. The generator derives the expression from instruction counts. Each entry in `prices` is a possible first-return cost in instructions.

The scalar CPU checked reset and 2,462 first returns across the suite, including 878 assignments covering every price input combination, all basis vectors, 48 pseudorandom vectors per ROM, and 64 successive returns from each initial state. For each return the checker verifies the absence of earlier head visits, the predicted cost, and the entire machine state. The period proof applies to the mathematical map. Scalar execution checks sampled transitions and all price inputs.

## Independent long-stop checks on the six certified cases

After fixing all 12 fixtures, we selected the six with certified acceleration for a supplemental correctness check. All six used the reverse return layout. Run `python3 domain_verify.py` with the frozen release binary at `build/hyper_cpu`. The script checks the executable digest in `FROZEN.json` and records the results in `results/domain_verify.jsonl`.

For each ROM, `domain_verify.c` starts from the initial vector and visits every nonzero vector once using the shift and feedback mask. A bitmap checks uniqueness. The program checks that the next vector equals the initial one and integrates each return price into a running instruction clock. Independently, `domain_verify.py` counts the states activating each price term. For a mask testing k bits, exactly 2ⁿ⁻ᵏ − 1 nonzero inputs have those bits all zero. Both calculations agreed on each full clock period.

The script subtracts the setup length, reduces the remaining budget modulo the clock period, and locates the last head at or before the stop in the integrated clock. It unpacks that head's vector into RAM, restores the fixed register and flag values, and executes the remaining instructions with the reference Python CPU. The four budgets per ROM are one billion, 2⁶⁴ − 1, the first eight SHA-256 bytes of the ROM interpreted as a big-endian integer, and one instruction before the first complete orbit returns to its initial head.

| ROM | Instructions per orbit | Tail at one billion | Tail at 2⁶⁴ − 1 | Tail at hash budget | Tail before closure |
| --- | ---: | ---: | ---: | ---: | ---: |
| dom_03 | 3,263,168,334 | 84 | 111 | 32 | 177 |
| dom_04 | 8,486,784 | 83 | 77 | 0 | 124 |
| dom_07 | 8,699,778 | 64 | 36 | 47 | 126 |
| dom_08 | 147,324,788 | 89 | 100 | 89 | 137 |
| dom_11 | 158,334,832 | 100 | 105 | 3 | 141 |
| dom_12 | 3,070,230,349 | 152 | 94 | 103 | 178 |

All 24 frozen `--exact` runs matched the predicted PC, registers, flags and entire RAM. Each reported positive skipped cycles and accounted for the full budget as skipped cycles plus JIT cycles. One stop landed exactly at a head and 23 stopped within a return. These checks cover the listed budgets on the six selected ROMs.
