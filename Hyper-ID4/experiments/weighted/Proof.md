# Exact execution of variable-length paths

## Observable contract

The machine model is the [Hyper-ID4 instruction interpreter](../../include/id4_state.h) with synchronous [Dispatch observations and deliveries](../dispatch/Portable.md). Each device has 8 PC bits, four 4-bit registers, four flag bits and sixteen RAM digits. An invocation takes an initial state vector and returns elapsed shared clocks, all final states, the public watch masks on the stopping clock and a counter per wire. At the earliest public observation the host gets control after delivery. An interaction at a known future time can be imposed by shortening the deadline. An application that needs each individual private signal must expose it or collect it separately. The theorem concerns the digital instruction-boundary state. Physical transistor trajectories, wall-clock rates, power and analog behavior are outside it.

Let X be the set of state vectors. A certified quiet segment denotes a partial map on X. For every input in its domain it executes a fixed positive number of clocks c, completes r returns, and contributes a nonnegative integer count vector v. It emits no public stop. Its successor is T(x). For adjacent segments A and B the composite is defined on inputs satisfying both A's domain and the preimage of B's domain under A. The successor is B(A(x)), the elapsed time is c_A + c_B, the return count is r_A + r_B, and each wire count adds. With state-dependent costs the equivalent expression is c_A(x) + c_B(A(x)). Both parenthesizations of three segments sum the charges of A at x, B at A(x), and C at B(A(x)). Functional composition supplies the same successor and preimage domain. This gives associativity.

## Translation of program counters

The compiler pads each ROM with zeros to 256 bytes and finds the least divisor P of 256 such that every byte at address i equals the byte at i modulo P. Active PC predicates and PC payloads force P = 256 on the source device. If two starting PCs differ by a multiple of P, identical non-PC inputs give the same fetch. Every PC update adds one or a displacement determined by that instruction and its predicate. Thus the difference stays the same modulo 256. All other observable outputs agree. Induction gives a fixed PC displacement for the segment on the entire residue class. This argument applies device by device, including independent PC phases on a shared clock.

A round ends on the first positive return of device zero to its entry residue. A query fixes that anchor from the supplied initial state. Every reusable return preserves the anchor. Every other device's starting PC residue appears in the cache key. Four separate anchor banks keep histories for different starting phases. A host can resume from the middle of a previous round. The new round count is relative to the new anchor. Shared elapsed clocks and state still compose across such a split.

## Primitive rule

Use one field per register, the complete flags nibble and each RAM nibble. A primitive records the reference PC residues, displacement vector, input requirements G, and final constants P for all fields written during the segment. Its domain fixes every field in G to the recorded value. Each field outside P passes through unchanged. The map does not depend on counts accumulated before entry.

To establish that domain, maintain two sets. R contains fields needed from entry. W contains fields written so far. For each operation with sources I and destinations O, update R with I minus W, then include O in W. Every write is retained, including a write of the value the field already held. An omitted equal-value write could silently preserve a changed input on replay.

| Instruction | Input fields | Output fields |
| --- | --- | --- |
| ADD, SUB | Both registers | Destination and flags |
| AND, OR, XOR | Both registers and flags | Destination and flags |
| Complement and shifts | Destination and flags | Destination and flags |
| Immediate load | None | R0 |
| Move | Source | Destination |
| RAM load | RAM digit and flags | R0 and flags |
| RAM store | R0 | RAM digit |
| Conditional jump | Flags | PC handled separately |
| Unconditional jump or idle | None | PC handled separately |

The flag reads are conservative. Keeping all four bits covers preservation of overflow and carry where relevant. For two legal inputs agreeing on the final R, induction over operations gives identical reads, branch outcomes, writes and displacements. At any read, an earlier write produced the same value in both executions or the field is fixed at entry. The induction also excludes an earlier return from one input alone.

For a network, perform every device instruction before deliveries. Tests use the fetched opcode and post-instruction fields. Include the fields of every opcode-compatible active predicate, including failed tests. Fixed inputs then imply identical active masks. Sample all firing payloads before committing any delivery. A set overwrites the target. XOR and addition also read its current value. Process sets in original order, then XORs, then additions, preserving order within each class. Count a multi-bit trigger once. Every payload transformation is an integer affine expression reduced modulo sixteen. The same induction covers each phase and wire count. Published hits terminate the query. A public segment is never cached.

## Composition by substitution

For each requirement of the second rule inspect the first patch. If the patch supplies that field, it must equal the required value. Otherwise retain the requirement, checking agreement with any existing requirement from the first rule. This implements the exact preimage in the partial-map definition. The composite output keeps the last write to each field and the sum of PC displacements modulo 256. The implementation composes rules actually traversed consecutively, so the intermediate PC residues agree. The separate [native verifier](native/weighted.c) explicitly checks those residues and every substituted requirement.

Finite induction now proves that a level k rule represents exactly 2^k complete quiet rounds, their precise cost and their wire totals. The proof only uses a shared round anchor. The actual path through the ROM can vary on every return. The compiler need not find a loop counter, know its initial value or infer the intended function.

## Lookup, stopping and recurrence

A group identifies the exact ordered field list by a comma-separated sequence of integer indices. Keys encode PC residues in eight bits each followed by the required nibbles. Keys of at most 52 bits use exact integer multiplication by powers of two and addition. Wider keys use one character per residue or nibble in fixed order. Each group's key is injective. There is no acceptance based on a hash alone. Eviction loses a potential optimization.

A stack merges adjacent equal-size blocks. The trailing zero count of the completed aligned prefix bounds the next power so the blocks remain aligned. Among matching blocks choose the largest allowed one whose clocks and returns both fit. If none fits, run the decoded instructions through the first return, stop or residual budget. All clocks are positive. Thus a rule with too large a charge cannot fit. Materializing the next primitive can end at any instruction, including the last instruction before a return or a publication exactly at the deadline. For any specified complete-return count, the cumulative sum C(n) is strictly increasing up to termination. The resulting greedy traversal reaches the same prefix as choosing the greatest n with C(n) at most the deadline and executing the residual suffix. No approximate inversion enters the process.

An optional doubling checkpoint compares all nibbles and PC residues. A repeated projected state certifies another copy of the intervening quiet path, with the same cost and count vector. The PC offsets add by translation. Multiply counts by the number of copies that fit both budgets, retain the PC product modulo 256 and restart alignment. Equality on the entire projected state is sufficient for this separate shortcut. The primary 64-bit examples never used it.

A missing first return after 256 clocks ends a round measurement with a partial result. A clock request hands the unspent budget to Dispatch. The same handoff occurs at a quiet boundary if new primitive builds reach twice the per-level capacity while folded work remains below materialized work. Neither handoff crosses a public stop. The prefix counts and time add to the suffix. The suffix's public masks and final state determine the reply. When a handoff occurs, the weighted round count ends at the prefix. The partial field includes the suffix. This metadata does not assert an inverse round count through the delegated segment.

## Arithmetic limits

For n devices the clock bound is the smaller of 2^48 and floor((2^53 − 1)/(2n)). Each wire fires at most once per shared clock. Its cumulative sum, the elapsed clock and the return count remain exactly representable. The direct round bound is the clock bound divided by 256, rounded down. Each full rule and each intermediate merge is contained in a valid request. Products for repeated costs and wire counts never exceed the remaining budget or total. PC multiplication uses only the low byte of the multiplier. A nonintegral quotient of nonnegative integers a/b with a at most 2^48 is at least 1/b from an integer. Binary64 rounding error is smaller than 1/b at that magnitude, so rounding cannot raise the floored copy count. All schedule decisions may use floating-point measurements. No predicted value enters the architectural transition or its charge.

## Independent 64-bit calculation

[The long study](tests/deep.js) writes a logical 16-digit integer in shuffled physical RAM locations. For increment let x be the starting integer. For decrement take the digitwise complement 2^64 − 1 − x as the increasing coordinate. Call that coordinate z. The number of visits to stage j in n updates is

    V_j(n) = floor((z + n) / 16^j) − floor(z / 16^j).

Every crossing of a lower-digit boundary emits exactly one visit to that stage. V_0(n) = n. A shallow update costs five clocks. In the increment image propagation skips two instruction slots, costs six clocks to reach the next digit and requires one extra hop on the return ladder. For decrement propagation skips one slot, costs seven clocks to reach the next digit and also adds one return hop. Hence

    C(n) = 5n + d Σ V_j(n),  j = 1 through 15,  d = 7 or 8.

These are the costs of the generated images in this study. The compiler contains none of this arithmetic. A separate BigInt implementation inverts C by binary search, calculates every digit, derives flags and R0 from the highest visited stage of the final update and delegates a residual fragment to dense execution. A second ledger check recomputes the digit counts, including a store already reached inside a partial round. The full RAM return period is 2^64 completed updates. Every measured 2^48-clock run lies strictly before a complete return. Skipping on identical RAM alone could not produce these savings.

## Scope of the argument

The proof gives sufficient conditions for valid summaries. The C verifier checks concrete emitted single-device graphs with an independent description of operand effects. Portable network execution has separate differential, metamorphic and mutation checks. All three depend on the stated architectural semantics. The running time may still be linear in the requested horizon for a workload with little reuse. Expanding the set of touched fields can multiply the number of distinct guards. The per-level capacities bound retained entries in each bank. They do not bound work needed to answer an arbitrary request.
