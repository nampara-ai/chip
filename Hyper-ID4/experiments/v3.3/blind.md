# Held-out branch programs

The two fixtures were frozen before evaluating the compiler. The SHA-256 digests below cover the unpadded ROM images. Run `python3 -B blind.py Hyper-ID4` from this directory against the SDK's separate Python instruction model. This checks 4,096 histogram updates and the complete compact control orbit with independent arithmetic and cycle formulas. The long timed runs require their own full-state comparison.

## hist32

A three-bin histogram processes a stream of 32-bit words. Four setup instructions initialize two constants. Each trip from PC 4 adds `0x21221211` modulo 2³² to the low eight RAM digits. The upper seven additions choose between two operands according to the carry. The classifier XORs digits 4 and 7 of the new word. A high-bit test followed by a second test on the lower arm routes values 0 to 3, 4 to 7 and 8 to 15 into RAM digits 8, 9 and 10 respectively. Each bin wraps modulo 16. The loop also includes reverse jumps that return past each addition.

The odd stride visits all 2³² words before repeating. Each classifier value occurs 2²⁸ times per orbit, so the bins return to zero. A full trip takes 71 cycles minus one per propagated carry and a further cycle for the first bin. All nine lengths from 63 to 71 occur in the reference check. Across one orbit, boundary i propagates a carry exactly `(stride mod 16^i) * 2^32 / 16^i` times for i from 1 to 7. Subtract those counts and 2³⁰ first-bin events from 71 × 2³². The recurring period is **301,025,902,064 guest cycles**. The state at PC 4 after one update and its counterpart one orbit later have matching scratch registers and flags.

93 bytes. SHA-256 `e4a08dfe3807dd1ea4c215bdf04143349f5c6ea51e70bc5cb1c63e8f50a4158b`.

## fork16

This compact secondary control operates entirely in four registers. Starting at PC 5, add R1 into R0. A carry adds the new R0 into R3 and returns. Otherwise add R3 into R2. A second carry returns immediately. The remaining path XORs R2 into R1 and returns. Every operation wraps at four bits.

After the first update, the full state at the header repeats every 408 trips. The measured orbit contains 273 four-cycle trips, 63 five-cycle trips and 72 six-cycle trips for **1,839 guest cycles**. Use native JIT or strict Hyper and check all three skip counters. Keep this result separate from long-period throughput.

13 bytes. SHA-256 `772c88ccee38b47840be1e88dea0219044d65479680b0d8f16c47de9d8072eae`.
