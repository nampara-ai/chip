# Native verification and exact queries

This supplemental study uses the six [original nonlinear ROMs](../../weighted/nonlinear/cases.js) after the portable compiler freeze at c9cbb63. The hard program is zero-based case 4. The independent C17 evaluation uses binary lifting. Each of its fifteen gates can send three events per sixteen visits in that program.

## Verification boundary

[emit.js](emit.js) passes the actual ROM, wiring and the JavaScript compiler's proposed stage tables into [test.c](test.c). The driver serializes only one-device boards with no publications, opcode-only watches and one trigger bit per link. [The C verifier](cascade.c) requires exact store predicates and self links applying an Add or XOR payload that is identically zero modulo sixteen. A firing still increments its own ordered count. Any active writes or additional observations need the portable path.

[The interface](cascade.h) accepts one through sixteen stages starting at distinct RAM loads. Supply a CnBoard, a CnImage and call cn_build. A null result denotes refusal. The plan owns its copy of the board and validated tables. The caller must bind the intended ROM and observation contract. A plan can be reused with arbitrary RAM, R0 and flags at the exact certified entry PC with the certified upper registers. Use cn_measure for at most 2^40 complete returns, cn_run for at most 2^48 shared clocks and cn_power for 2^e returns with 0 ≤ e ≤ 64. All return false on an invalid query. Use cn_free to release the plan. The fixture reader expects the trusted generated test stream.

The verifier checks each of the sixteen possible input digits at every stage with all 256 combinations of incoming R0 and flags. It executes the original [C scalar instruction function](../../../include/id4_state.h), disallows loads and stores addressing any other RAM cell, checks that R1 through R3 are restored and verifies the exit PC, local value, scratch register, flags, store count and wire totals. Each segment has positive cost. It must stop at the indicated next load or its first exact return to the entry PC. The loader rejects a chain if the maximum possible cost from the first stage exceeds 256 clocks. These checks make the segment independent of every unspecified RAM value. They also make its successor and event independent of incoming scratch state. The narrower C domain requires a fixed flag output and exact PC returns. The portable engine also supports other domains.

## Independent mathematics

Each local block of 2^k visits stores its ending digit, the input digit of its last visit, its continuation count, its store count and its clock cost. A double block concatenates the block from the initial digit and the block from its successor. Add the two charges and counts and keep the second block's terminal information. Inductively this formula exactly describes every power of two. The 49 resident levels cover arbitrary counts up to 2^48. They consume 411,848 bytes per full sixteen-stage plan including the board and validated rows on the measured ABI.

A requested visit count is a sum of powers of two. Consume the selected blocks in ascending bit order, starting each at the preceding block's ending digit. The number of continuations emitted becomes the next digit's visit count. The last traversal reaches the next stage if and only if the last visit of the current stage continues and the traversal reached that stage. Follow that condition from the first stage to recover terminal R0 and flags. This avoids guessing which stage produced the last scratch state from the total visit counts.

The inverse clock query greedily tests adding 2^k more rounds for k descending from 48 through zero. The candidate cost evaluates the chain from the digits left by the already accepted prefix. On a fit, update those digits and subtract the exact cost. Because each completed traversal has strictly positive cost, failure excludes every longer extension, so descending induction gives the maximal affordable prefix. One final evaluation recovers all field and count outputs. The remaining clocks execute with the original scalar instruction function. A full traversal costs at most 256, so the residual takes at most 255 instructions. Intermediate candidate sums fit unsigned 64 bits even with a loose bound of sixteen stages × 256 clocks × 2^48 visits.

For the large power check, cn_power builds successive levels on demand in two alternating buffers. It uses a pair of unsigned 64-bit limbs per accumulator and propagates carry on addition. Each stage receives at most 2^64 visits, one event per visit, and at most 256 clocks per visit. Even the loose bound on total clocks stays below 2^77. This check never uses floating-point arithmetic or a predeclared period.

## Whole-orbit check

All 390 power endpoints, exponents zero through 64 inclusive on each board, agree on state, individual links and clocks among C lifting, the portable evaluator and the previous independent digit-table oracle. C also verifies that RAM returns at 2^64 and differs at 2^63. Its closed RAM boundary map is deterministic, so its least period divides 2^64. Every proper divisor would divide 2^63. This proves the exact RAM period. The first complete state may carry transient scratch fields. The single traversal after closure gives the same full state as the original first traversal on every board.

A separate [integer check](periods.py) traverses every local table, requires a sixteen-element orbit with an odd number of continuation events at each nonterminal stage, and confirms one store per visit. Starting from 2^64 visits, the per-stage number of cycles is the visit count divided by sixteen. Multiply that by the sum of the sixteen row charges and accumulate. Multiplying the same cycle count by the number of continuation rows gives the next visit count. The [result](periods.json) includes the full wire vector, initial and terminal RAM, and full clock sum in decimal.

**Case 4 took exactly 140,479,051,022,494,182,864 guest clocks for 18,446,744,073,709,551,616 completed rounds.** Its last stage ran 229,582,512 times. The 64-bit boundary count and the larger clock total are both carried as two limbs in C.

[Release and sanitizer checks](checks.txt) cover 1,536 rows, 393,216 old scratch-state combinations, 9,990 standard replies including 768 independently executed C scalar cases, and 168 tamper or input rejections. A separate two-stage nonbijective image exercises a transient ending in a fixed point on 8,224 calls. The 390 large-power comparisons are additional. The sanitizer build enables AddressSanitizer and UndefinedBehaviorSanitizer. Leak detection is disabled in this traced environment.

## Timing

Both runs used logical CPU 2, GCC 14.2.0 at -O3 and Node 24.24.0 on an AMD EPYC 9V74. This is a shared host. A short Node inspection on CPU 2 may have overlapped the [first timing run](samples.csv). The [repetition](repeat/samples.csv) ran without another task of ours launched on that CPU. Both sets and all outliers are retained.

Each batch has 32 varying input states, one request at the upper budget and 31 budgets in the upper half of the range. The scalar and indexed methods alternate order across seven pairs at the two smaller scales. The large cases exercise the indexed path alone. Each timed reply is checked against the independently calculated answer outside the timer. The scalar baseline performs each instruction with direct C execution and a prepared map from store opcodes to count destinations. Both methods receive prepared inputs and output storage. The table gives case 4 medians over the last six batch means, in microseconds per reply. The largest budgets appear once per batch and their individual latencies are unmeasured.

| Unit and upper budget | Scalar first | Indexed first | Scalar repeat | Indexed repeat |
| --- | ---: | ---: | ---: | ---: |
| Clocks 2^12 | 16.23 | 0.394 | 16.16 | 0.386 |
| Clocks 2^16 | 263.89 | 1.049 | 260.59 | 1.088 |
| Clocks 2^48 | unmeasured | 7.936 | unmeasured | 7.706 |
| Rounds 2^12 | 129.70 | 0.324 | 124.04 | 0.456 |
| Rounds 2^16 | 2,046.28 | 1.229 | 2,031.12 | 0.952 |
| Rounds 2^40 | unmeasured | 1.178 | unmeasured | 1.162 |

For the 2^16 round group, the slowest repeated indexed batch took 18.63 µs per call. Timing is sensitive to scheduling. The native verification and plan construction only, measured once per case and run, took 3.78 and 3.71 ms for case 4. The separate fresh deployment measurement starts Node, creates the compiler and certificate, serializes the board, transfers those bytes via Python, starts the native process, loads and verifies the image and builds the lifting tables. It excludes the initial compilation of the C executable, query execution and startup of the Python launcher. Medians over three fresh deployments were 138.74 and 121.74 ms. At the 2^16 round group, dividing those costs by the per-call median savings and rounding up estimates 68 and 60 qualifying uses to repay full deployment. This assumes stable rates, a resident plan and matching guards. The two studies' [first](summary.json) and [repeat](repeat/summary.json) ledgers keep these estimates separate from the cost of a plan built from an already loaded certificate.

Run `make check` for the oracle stream, release, sanitizer, whole-period and measurement checks. Run `make race CPU=2` on an available logical CPU for fresh results in the build directory. Timing values never gate correctness.
