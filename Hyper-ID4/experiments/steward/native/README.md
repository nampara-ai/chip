# Scalar C17 endpoint audit

[Campaign](../lab/Protocol.md) · [Reference ISA](../../../include/id4_state.h) · [Audit](verify.c) · [Controls](damage.py) · [Recorded counts](checks.txt)

Run `make check` here with Node 24, Python 3 and GCC with address and undefined-behavior sanitizers. The [emitter](emit.py) rebuilds each input from the recorded campaign seed, executes the JavaScript program again and compares the input and response digests with [the retained records](../lab/results.json). Both C builds receive those JavaScript answers. The comparison covers PC, all flags, all registers, all sixteen RAM digits, the public hit mask, clocks, completed returns, partial clocks and every wire count. The [separate Python check](../lab/study.py) covers graph receipts and policy counters.

## Reconstructing an answer

Each scalar tick calls `id4_step` with the actual byte from the ROM. The checker tests watches against that instruction and the post-instruction state. For each triggered wire it counts one transfer and samples a value from that same state. On each target digit the final SET wins, the XOR contributions combine by parity, and the ADD contributions combine by modular addition. This single traversal of the wire list implements simultaneous delivery, including the last transfers at a public stop.

Every query whose budget is at most 512 ticks or 24 returns runs directly from the original input until its deadline or the first public hit. The other queries use a separate history for each input. The checker walks all ticks to the first public hit or the first recurrence of a complete state at entry PC. Entry PC is the exact return convention for this panel. The comparison scans every previous return, including the input. State equality makes the subsequent instruction trace, clock intervals and transfer increments equal by determinism.

Let A and B be the two identical states in a quiet history, a and b their coordinates in the requested units, and T the target. For T at least a, divide T minus a by b minus a. Execute through a plus the remainder, using a stored return and any final individual clocks. Add the quotient times the vector difference between the two prefixes to clocks, returns and wire counts. Partial clocks, the architectural state and hits come directly from the resolved position. A public stop mid-return is reachable at the exact stopping clock or on a request for the next complete return. A request for the preceding count of complete returns ends at the prior entry.

The histories are independent of candidate retention, matching and arithmetic. The two checkers share the generated ROMs, request schedules and actual candidate answers. The C verifier derives its own cycle boundaries, instruction results and transfer counts.

## Bounds and negative controls

Histories reserve 511 returns plus the start, with a guard of 256 ticks per return. The generator bounds each walk by 272 returns. The largest target allowed by the emitter is 2^1025. Each complete return takes at most 256 ticks and each wire fires at most once per tick, so the totals fit in 1,034 bits. The checker uses 34 unsigned 32-bit words. Single-word products with an incoming carry fit in 64 bits. In long division the incoming remainder is less than the one-word divisor, so concatenating a word to the remainder also fits in 64 bits. A final carry, underflow, zero divisor or malformed decimal fails the check.

Each build must reproduce 3,566 integer examples derived by Python at word boundaries and reject eight malformed or inconsistent examples. Five independently accepted single-reply controls span direct clocks and returns, distant clocks and returns and a public stop. The harness then changes each of the 92 state bits separately, changes the low and high hit bits, and perturbs clocks, returns, partial clocks and individual wire counts. Wide totals also receive bit 1,024 mutations. Each of the 627 altered packets must fail at the expected query in both builds. The audit counts scalar ticks across history construction, direct queries and residual execution. Replayed complete laps contribute zero scalar ticks.

## Direct instruction coverage

`make opcodes` independently exercises the forced scalar route. The [C generator](opcodes.c) enumerates all 256 instruction bytes, sixteen incoming flag settings and 256 starting PC values, yielding 1,048,576 one-tick comparisons. The PC nibbles also supply the operands, covering all ordered pairs when the instruction addresses two distinct registers or a RAM digit and R0. Aliased registers necessarily use one value. The PC and operands vary together. Unrelated registers and RAM carry deterministic values. An inactive PC watch forces full-byte return coordinates.

Release and instrumented C binaries must emit identical input and output bytes. The [JavaScript driver](opcodes.js) verifies operand coverage and order, executes the scalar method, checks that its input survives, compares the architectural output and checks elapsed time, return and partial position, public mask and wire counts. On one transition per opcode the driver flips each architectural bit of the expected state individually and requires all 23,552 changes to register as differences.
