# Branch workloads for Hyper-ID4

These four ROMs stress different control flows on the same four-bit instruction set. Each sample begins at reset. A round starts at the outer loop header and ends on its first return. The cycle count includes every return jump. A path can revisit an inner instruction several times within one round.

| ROM | Bytes | Setup cycles and header PC | Cycles per round | Rounds in period | Cycles in period |
|---|---:|---:|---|---:|---:|
| `shift8` | 26 | 6 | 13 or 17 | 255 | 3,827 |
| `ripple32` | 107 | 9 | 73 through 80 | 4,294,967,295 | 328,564,998,071 |
| `classify32` | 98 | 9 | 66, 67 or 68 | 4,294,967,295 | 286,689,066,942 |
| `scan32` | 101 | 9 | 71, 75, 79, 83 or 87 | 4,294,967,295 | 357,556,027,321 |

The period counts the recurring part of execution. Startup and the initial contents of auxiliary RAM can delay the first identical whole-machine state. The three long programs use the same deterministic source. Their branch histories are correlated. Each measures a different pattern of control flow under that source. Use the small `shift8` as a short-period control and enable the no-skip checks in every comparison.

## Programs

### Shift8

Two RAM nibbles hold an eight-bit word initially set to 2. The program shifts left by one, propagates the low nibble's carry into the high nibble and applies XOR mask `0x1D` to the truncated result if the original high bit was set. The feedback branch at PC 17 costs four extra cycles when taken. Direct execution first returns the projected word to 2 after 255 rounds. The 127 zero high bits and 128 set high bits give `127 × 13 + 128 × 17 = 3,827` cycles. The test checks identical full states after the first and second complete periods.

### Ripple32

RAM digits 0 through 7 hold a 32-bit shift register. Digit 0 is least significant. Digits 9 through 15 hold the last incoming-carry result for each destination digit 1 through 7, captured before the feedback XOR. For example, a carry into digit 5 causes a store to digit 13. If the carry is clear, the older sample remains in digit 13. Every incoming carry adds one executed store. The output depends on the history of earlier iterations.

The seven source bits are at positions 3, 7, 11, 15, 19, 23 and 27. Exactly k carries yield a length of 73 + k instructions. The number of 32-bit words with k of those bits set is the binomial coefficient C(7, k) times 2²⁵. Remove the all-zero word from the 73-cycle group.

### Classify32

After advancing the word, this ROM routes the low digit into one of three RAM slots based on a two-level branch. At PC 88 a clear low bit selects RAM digit 8. A set low bit leads to another shift and a second conditional branch at PC 93. That branch selects digit 9 or 10. Only the selected slot receives a write. All three paths join at PC 97.

| Low bits after feedback | Slot | Value stored | Round cycles | Rounds per period |
|---|---:|---|---:|---:|
| Ends in 0 | 8 | Low digit shifted right once | 66 | 2³¹ − 1 |
| Ends in 01 | 9 | Low digit shifted right twice | 68 | 2³⁰ |
| Ends in 11 | 10 | Low digit shifted right twice | 67 | 2³⁰ |

### Scan32

The inner loop at PC 89 counts the set bits in the new low digit. The shift places the next bit in carry. A set bit leads to an increment of R3 and a jump back to the shift. A clear bit leads to a zero test and either another iteration or an exit. The program stores the tally in RAM digit 8, restores the feedback constant in R3 and returns to the outer loop.

For a low digit with bit length b, the processor takes b productive passes through the scan and a final pass over zero. Each productive pass costs four cycles. The round length is 71 + 4b. Among the sixteen possible low digits the frequencies of bit lengths 0 through 4 are 1, 1, 2, 4 and 8. Multiply each by 2²⁸ and remove the omitted all-zero word from the shortest group.

## Why the long periods hold

All three 32-bit programs seed the low word with 2. At each outer return the new low word is the previous word shifted left and truncated to 32 bits, with `0x00400007` XORed in if bit 31 was set. The upper RAM digits serve as outputs. The next transition of the low word is independent of those digits.

The included `benchmarks.lfsr.verify_period()` verifies that the seed returns at P = 2³² − 1 and differs at P divided by each prime factor 3, 5, 17, 257 and 65,537. Hence the recurrence visits every nonzero word exactly once in P rounds. Every written auxiliary slot receives at least one write in that orbit. Its recurring contents follow from the preceding writes in the same cyclic stream. The input word identifies the round unambiguously at the header. The complete returning trajectory therefore repeats after P rounds, with the cycle totals given by the path histograms. These totals follow from the recurrence and instruction layout.

## Reproduce the reference checks

Place the SDK directory and `workloads.py` under the working directory. With Python assertions enabled, run the following command.

```sh
PYTHONPATH=Hyper-ID4 python3 -B workloads.py
```

The script imports the independent ID4-3G interpreter bundled in the SDK and runs 4,096 consecutive rounds per image. At every round it checks packed RAM against a separate word-level transition and verifies the first return to the header at the predicted cycle. It checks that every possible round length and both outcomes at every conditional branch occurred. The output includes the observed histogram and branch counts indexed by PC. Each pair gives fall-through count first and taken count second. The complete period distributions are available from `period_histograms()`.

For example, the first 4,096 rounds of `scan32` visited PC 90 a total of 16,116 times, with 8,345 fall-throughs and 7,771 taken branches. The subsequent zero test at PC 91 had 4,249 fall-throughs and 4,096 exits. The sample checks and period calculations are separate from timing the processor. Compare PC, packed registers, flags, RAM and total cycle debits at each timed stop, including partial rounds.
