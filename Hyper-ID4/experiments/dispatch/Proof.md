# Correctness of adaptive dispatch

This argument concerns the digital Hyper-ID4 instruction model, immutable ROMs, deterministic synchronous links and a host that accepts the declared observation contract. It assumes successful allocation and conventional integer arithmetic within the documented limits. The [native derivation](native/README.md) covers the C-specific watch reductions, execution costs and saturating diagnostics. The [fabric proof](../fabric/Proof.md) covers the native scheduler. The steps below establish the portable contract and explain the common scheduling invariant. The implementation is tested against independent models. The argument has no machine-checked formalization.

## One clock and one request

Let each processor carry an eight-bit PC, four four-bit registers, four flags and sixteen four-bit RAM digits. The network state is the ordered product of these states. A shared clock executes the fetched instruction on each processor. Denote the resulting states by Z and the unfiltered observation masks by H. An observation is a conjunction of masked equalities on the opcode and post-instruction fields. A wire fires once when its trigger and the source mask share any bit. Its payload is the low nibble of scale times a field of Z plus bias.

Freeze every payload before writing any destination. For each target digit, start from the final firing SET in declaration order, or from the old digit if there was none. XOR in all firing XOR values. Add all firing ADD values modulo sixteen. Sorting by operation and original wire position implements exactly this rule. Every firing counts, including coincident triggers on distinct wires, overwritten assignments and zero changes. A wire matching two bits still fires once.

For a positive budget B, return at the minimum of B and the first clock at which any H intersects its publication mask. Return every public bit at that clock, all deliveries through that clock and all final processor states. Zero budget gives the input states and cleared reports. The empty trace is an identity. For each output measure, concatenating two successive traces adds their counters. This holds for traces of unequal duration. It also holds across changes in execution strategy. The native receipt aggregates routes. The portable result retains each wire's count.

## Safe lowering

The portable plan pads the image with zero bytes and creates one operation descriptor per initial PC. It considers all 256 possible entry locations, so external PC edits require no reachability assumption. The opcode, register locations, branch flag, signed offset and successor addresses follow the ISA. Sign extension of a nibble x is (x XOR 8) minus 8. Successor PCs wrap modulo 256.

A watch candidate can be deleted at a site if the fetched opcode violates its mask or if every possible next PC violates the post-PC constraint. An immediate load fixes the low four register bits. A store makes the selected post-RAM digit equal to the low register. Disagreement on any bit constrained in both places precludes a match. Every true hit therefore survives the site filter. Runtime evaluation of all remaining constraints on the actual Z eliminates any false positives. A bit with no candidate site is globally impossible and can be cleared from every trigger. The optimizer treats unused or unknown dependencies conservatively. Discovery of independent groups depends on the supplied wiring, observations and ROM. The host supplies the topology.

For subtraction the portable ALU computes a plus the four-bit complement of b plus one. Bit four is the no-borrow bit. Equal-sign addition of the two effective operands changes sign on signed overflow. For subtraction their effective sign agreement is disagreement of the original signs. The low result nibble supplies the sign and zero flags on flag-writing instructions. The remaining operations and flag preservation follow the [scalar ISA](../../include/id4_state.h). The [encoding audit](lab/isa.py) checks sampled arithmetic, branch, register, RAM and observation behavior with a separate interpreter.

## Why components can run ahead

For each live state-changing wire, join its endpoints whenever any trigger bit is private. These undirected components overapproximate the possible dependencies before a public stop. A crossing wire has either a fully public trigger or an identically zero effect. Portable lowering recognizes the latter for ADD and XOR when both coefficients are zero modulo sixteen. Count such a wire inside its source group. Its destination never needs the value. An assignment of zero still changes a nonzero digit.

Until a public hit, every state-changing communication stays within one component. By induction on the number of internal clocks, each component evolving from the shared entry state therefore has exactly its projection of the synchronous history. Its internal counts also agree. A source can have a public bit and a private bit on the same wire. The private bit forces the join.

Within a window each group returns at its first public clock or its assigned cap. Hold the final delivery open, even for a quiet deadline. Shorten the cap for later groups using each answer. The minimum is the earliest global stop in this window. For an earlier group that overshot, restore its entry state and the corresponding wire counts, then repeat through the minimum. Different groups own disjoint internal count indices. The last instruction regenerates the raw masks. Any earlier public hit would contradict the recorded minimum. This gives exactly Z and H on a common final clock. Commit every final wire together, once, before filtering notifications. This handles simultaneous internal and crossing writes to the same digit. A quiet window permits concatenation with the next window.

## Exact repetition and integer bounds

At a component boundary after delivery, save every PC, register, flag and RAM digit. Counts have no feedback. During a quiet prefix, equality at clocks a and b with a less than b gives a period p equal to b minus a. The transition is deterministic and no external state change has occurred. Each additional repetition returns the same state, produces no public signal and adds the same per-wire count difference. For cap L skip exactly

$$
k=\left\lfloor\frac{L-b-1}{p}\right\rfloor
$$

additional periods. The final explicit instruction supplies the raw masks and pending deliveries. A doubling checkpoint schedule changes how soon equality is found. Full comparison establishes equality independently of that schedule. Failure to find a repeat leaves ordinary execution available. Repetition requires immutable inputs throughout the request. This explains the cost of visible interventions.

Portable requests cap L at the smaller of two to the forty-eighth power and the integer part of the largest safe JavaScript integer divided by twice the device count. Each wire can fire at most L times. Each added product is bounded by the corresponding number of skipped shared clocks. All count and time additions are exact. The quotient used above cannot round up across an integer boundary. A nonintegral ratio of integers with denominator p lies at least 1/p below the next integer, and binary64 rounding error times p is at most the numerator times two to the negative fifty-second power, below one. Watch sets use 64-bit masks represented by BigInt.

Every finished quiet window advances by its full cap. Only the window ending in a public stop can need a replay. Within that window each group can overshoot once and repeat once. Thus at most twice the original budget times the device count can be charged as actual steps. Committed folded work excludes speculative repetitions discarded by rollback. Executed steps plus committed folds equal elapsed shared clocks times device count when there is no replay. Extra executed speculative work is retained when there is a replay. A workload with no short period can still take linear time. A large architectural limit conveys no latency guarantee.

## The controller

The direct path applies the synchronous rule one instruction at a time. The sparse path satisfies the same first-hit contract by the preceding argument. A dense prefix can be followed by a sparse suffix exactly when its public masks remained empty and time remains. Induction over completed spans gives the same first stop, result states, hit masks and route counts for every policy. Changing the group's trial order can change speculative work. Post-delivery host edits supply a new valid boundary.

For portable automatic selection the smaller of deadline and estimated time to a public stop determines a horizon. Horizons below 128 shared clocks use dense execution and horizons of 4,096 and above use sparse execution. Between them, sample both paths, compare exponentially smoothed host time per committed clock with hysteresis and occasionally try the other path. Recheck a dense prefix after at most 4,096 clocks. Multiple publishing groups start sparse speculation with a 1,024-clock bound that grows with quiet elapsed time. The separately implemented [C controller](native/README.md) uses a model of executed work, queries, transfers and replay. These thresholds are engineering choices. The proof holds for arbitrary choices of valid paths and positive window lengths.

## The railway ROM

The [station image](web/model.js) repeats a 32-byte tile eight times. At beat boundaries R1 is one, R3 is zero, and RAM digits zero through three contain queue q, remaining cooldown c, dwell minus one and open bit o. The tile has four conditional decisions. Follow the offsets in the table to check path length manually.

| Relative PCs | Clocks | Operation |
| --- | ---: | --- |
| 0 through 3 | 4 | Copy open into R2, load c and subtract one |
| 4 then 5,6 or 7,8 | 3 | Clamp underflow to zero or clear R2 during cooldown |
| 9,10 | 2 | Store the reduced cooldown, load q |
| 11 then 12 or 13 | 2 | Clear R2 on an empty queue |
| 14 | 1 | Add zero to R2 and set the zero flag |
| 15 then 16,17 or 18,19 | 3 | Select dwell minus one on departure or the reduced cooldown |
| 20 through 23 | 4 | Store cooldown, load q, subtract R2, store local queue |
| 24 through 31 | 8 | Advance to the next tile |

The departure indicator s is one precisely when o is one, c is zero and q is positive. The post-store observation is opcode 192 with R2 equal to one. The first nineteen clocks end at relative PC 24. At that boundary the wire adds one to the selected destination. All arrivals use the post-subtraction state and become eligible on the next beat. A held station still accepts arrivals and reduces its cooldown. The outgoing contribution cannot exceed q. Summing queues after delivery cancels every departure against one arrival. Starting from a fleet of at most fifteen and respecting the edit limit on fleet size keeps every digit in range, including converging arrivals.

Write u for q minus s. R0 contains u even after arrivals. Packed registers equal 16 plus 256 times s plus u. Carry is set since the subtraction succeeds. Zero is set exactly when u vanishes. Sign equals bit three of u. Signed overflow occurs precisely for q equal to eight and s equal to one. No subsequent instruction changes these fields in the tile. After b complete beats the PC is 32 times b modulo 256. These identities give the [independent yard model](tests/yard.js) at each departure and beat boundary.

An intervention completes at a beat boundary. A route, hold or visibility edit invalidates the current plan. A dwell change clamps remaining cooldown. A train edit changes the queue and enforces fleet bounds. Replay applies recorded operations in order at their original beats. Editing the past truncates future operations and invalidates affected checkpoints. Seeking may suppress public notifications because this application makes them passive and records every actual edit separately. A callback with external effects would require a separate event log or explicit execution at each event. The save checksum detects accidental corruption. Replay reconstructs state from the validated history.
