# C17 witness and endpoint audit

Run `make check` here with Python 3, Node 24, GNU Make and GCC with AddressSanitizer and UndefinedBehaviorSanitizer. This supplemental audit follows the [frozen draw](../lab/Protocol.md). It reuses the same inputs and replies. [Emission](emit.py) regenerates every ROM, pair and request in both publication modes and reruns the frozen JavaScript driver. The ROM, input and answer digests must match the retained [lab record](../lab/results.json) before any board is emitted.

The [C verifier](verify.c) executes both initial states independently with [id4_step](../../../include/id4_state.h). Watch sampling and simultaneous delivery follow the C routines in [Quotient](../../quotient/native/check.c). Watch 63 identifies the terminal store on these generated programs. The verifier records each positive return to the full entry PC, with a marker on a return following that store. The initial state is also a candidate. It stops at a repeated marked state or at the delivered public tick. Each marked state comparison covers full RAM, all four registers, flags and PC.

The verifier finds the first crossing in source order, using the earliest matching donor position. It checks the reported common state, both elapsed clock and return offsets, and every ordered count. It then answers every original budget directly on that input's own scalar history, independently of the link. Complete laps contribute their exact increments. A partial return runs one instruction at a time. The endpoint comparison covers all state fields, clocks, returns, partial clocks, hits, wire counts and the build, join, sharing and restoration receipts.

## Results

Both builds produced the [same totals](checks.txt) on all 32 ROMs and 512 pairs. They found 448 links, including 64 immediate interior matches, and 64 isolated pairs. All 10,682 replies passed, including 4,096 targets at least 10^18, 5,824 shared answers, 2,816 public endpoints and 5,858 partial returns. The verifier executed 1,299,499 scalar ticks per build, including replayed suffixes. The Python and C references share the digital ISA and the full-state repetition principle.

## Integer bounds and controls

The scalar walk allows 1,023 returns of at most 256 ticks each. Local clocks and individual firing totals fit in 261,888. Larger targets use 40 base-billion limbs, up to 360 decimal digits. For a quiet target past the transient, subtract its prefix and divide by the positive lap length. Multiply the quotient by each lap's increment and add the residual prefix total. Each product with carry and each division numerator stays below 10^18 since both factors and the carry stay below the radix. Borrow beyond the top limb and a final carry both fail. The largest test target is less than 2^1025. Multiplying by 256 gives a bound below 2^1033, which fits comfortably.

[Controls](damage.py) compare both builds to Python integers on 3,513 cases including full-length carry and borrow paths. Seven additional cases require rejection, covering overflow, overlength, underflow, zero divisor, wrong remainder, wrong result and malformed decimal text. The release checker must also reject 207 individually damaged witness or endpoint fields at the affected board, pair and query. Untouched truncated copies must progress to a later query, guarding against accidental credit for EOF detection.
