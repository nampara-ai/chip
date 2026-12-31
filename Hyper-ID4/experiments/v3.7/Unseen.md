# Blind ROM set

I wrote the generator from the opcode definition in `include/id4_state.h`, the CPU in `reference/ID4-3G/verify/id4.py` and the blind seed in `seeds.json`. I designed and selected these cases without inspecting the compiler, benchmark programs or performance results.

Run `python -B unseen.py` in this directory. Each zero-based case index adds to the hexadecimal blind seed as an integer and initializes a separate Python random stream. The fixed plan generated 28 candidates. All 28 passed on the first run. There were zero duplicates, rejected cases, retries or substitutions. Regeneration reproduced the exact JSON bytes with SHA-256 `75a436cdf4c14c88c85dbda50bfc772b68a4c7128ae4bfdfc5d2c5f422679889`.

## Program design

| Family | Count | Core widths in bits | Primary clock condition |
| --- | ---: | --- | --- |
| serial_bit | 6 | 16, 19, 23, 26, 30, 32 | A selected bit is set |
| serial_parity | 6 | 17, 20, 22, 25, 28, 31 | XOR across two or three lanes |
| serial_lag | 6 | 18, 21, 24, 27, 29, 32 | A bit changed since the previous visit |
| serial_zero | 3 | 20, 25, 32 | All bits under a selected mask are zero |
| serial_fixed | 2 | 19, 30 | Fixed-price controls |
| paired_bit | 3 | 16, 24, 32 | A selected bit is set |
| coupled_parity | 2 | 21, 31 | XOR across two or three lanes |

The logical state x occupies RAM nibbles in the order given by `lanes`, least significant first. The 14 left-shifting images reverse the bits within each physical nibble. The other 14 shift right. The width counts the core bits. Lag cases save an additional nibble, initialized to zero. The initial core uses a single set bit every fifth case, starting at index zero. Other cases sample nonzero values. RAM placement cycles through shuffled, descending and circular ascending orders. Register roles and initialization order vary by case.

For serial programs, shift x right once and XOR the feedback mask M into the result when bit 0 of the old x was set. Paired programs shift right twice and conditionally XOR M shifted right once for old bit 0 and M for old bit 1. Coupled programs use the serial rule with the feedback selector changed to bit 0 XOR (bit 4 AND bit 8). These last two programs exercise nonlinear transitions. The feedback code balances the prices of its two paths by selecting either the XOR instruction or its operand with a branch.

Each probe lists its kind, lane indices, field mask and signed price delta. A true condition adds the delta to `price_base` in CPU steps. Variable-price cases with odd indices have a second bit probe. All probes refer to the incoming state. The generator uses skips and detours of differing lengths to realize the deltas. Fourteen images return through backward jumps interleaved with the body. Fourteen wrap through address 255 and use the zero flag to skip initialization. The return layout and probe count therefore covary. The set supports functional tests, with no independent estimate of either design factor's effect.

## Verification

The reference CPU starts at its zero reset state. The generator checks the first arrival at `head`, then executes 512 complete returns per case. It compares every decoded RAM core and lag value with the independent integer recurrence. It checks that subtracting the predicted probe deltas from each measured return price leaves one constant per case. It records the initial reset cost separately.

All 14,336 returns passed. Each case visited 512 distinct incoming core values in the sample. Thirteen images exhibited two prices, five exhibited three, eight exhibited four and the two fixed controls exhibited one each. The raw images span 68 to 256 bytes and remain distinct after zero padding to 256 bytes. These finite checks establish sampled behavior. Full periods and the complete set of possible prices remain unmeasured.
