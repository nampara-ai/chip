# Independent event chains and exact clock inversion

## Contract and discovery

The input is an ordinary Hyper-ID4 device image with synchronous observations and deliveries, plus an initial architectural state. A clock is one instruction of that device. Take the [frozen Weighted](../weighted/Proof.md) first-return convention. An active PC mask or a PC payload fixes the PC period to 256. Otherwise use the shortest period of the padded circular byte image. The program counter may be translated by a multiple of this period because an identical instruction adds an identical displacement given identical control bits. A round ends upon the first positive return to the entry residue. Full PC displacements remain observable.

Here is a sufficient structural certificate. Each stage begins in a known PC residue and owns one RAM digit, distinct from the owners of other stages. R1, R2 and R3 have fixed entry values. R0 and every flag are initially unknown at every stage. For all sixteen local values a terminating local execution produces

* the new digit f(u), R0, and a flag patch that leaves some incoming bits untouched,
* a continuation bit h(u), either zero for return or one for entry to the unique next stage,
* a positive clock cost c(u), a PC displacement, a count for each wire and a flag for the presence of a public observation.

The compiler finds the first load through a restricted deterministic prefix. Then it traces each local input until first return or the next different load. All continuing rows of a stage must agree on the next PC residue. An exit includes all instructions on its way back to the entry. Every other register must regain its entry value at a stage boundary. The owner digit may change repeatedly within a stage. Multiple local writes and branches are allowed. A repeated owner, a second RAM dependency, a data-dependent continuation address outside this model or an unbounded local path fails certification. Bottom-up minimum and maximum round lengths follow by taking extrema of each local cost plus the corresponding successor bound when h is one. The maximum must fit the inherited 256-clock limit.

### Why the sixteen rows suffice

Induct on the traced instruction clock. Mark R0 unknown, the other registers known and the four flags unknown. Constants, moves and the instruction arithmetic supply known register values from known sources. Unresolved register uses fail the trace. ADD and SUB define every flag. Logic and RAM loads define Z and N and preserve C and V. Shifts additionally define C. Thus any unresolved flag bit equals its original input bit. A branch must test a known bit. Every store must use the owner and a known value. Instructions cannot secretly change a different digit.

At an active observation the opcode and new PC are known. A mismatched known condition excludes the predicate. All remaining tests must use known fields of the stage. Count every firing wire once. Sample every payload before committing changes. An identically zero XOR or addition needs no source or target dependency. Other deliveries must address the owner and use only known sources or a constant. Apply the final set in declaration order, the combined XOR and the sum of additions, reduced modulo sixteen. This preserves the induction. The rows are valid for every setting of incoming scratch and unrelated digits. The argument is about the specified digital instructions and synchronous interface.

For analysis continue the deterministic machine through a hypothetical public observation. Only the prefix strictly before the first public round is committed by the summary. Actual execution of the stopping round uses the reference engine and ends at the first public clock, after all simultaneous deliveries.

## Event counts and costs

For stage i, let u be its starting digit. Define Hᵢ(m) and Cᵢ(m) as the sums of continuation bits and local costs over the first m applications of fᵢ. Use the identical sum construction for PC displacements and each wire. Set V₀(n) = n and Vᵢ₊₁(n) = Hᵢ(Vᵢ(n)). Each invocation makes at most one call to the next stage. That call is the only way the next digit can change, and its behavior depends only on its own local state and the invariant parameters. Induction over stages proves that Vᵢ is the exact visit count. Therefore

    digitᵢ(n) = fᵢ raised to Vᵢ(n), applied to its initial digit
    T(n) = Σᵢ Cᵢ(Vᵢ(n)).

The sum includes every instruction once. Distinct stage invocations partition each traversal. Every round has positive integer length, so T is strictly increasing. The same partition justifies summing PC displacements modulo 256 and wire counts without loss.

Every sixteen-state local orbit consists of a tail of length μ followed by a cycle of length λ with μ + λ ≤ 16. For m ≥ μ write m = qλ + j with μ ≤ j < μ + λ. Then a prefix sum A(m) equals q times the cycle sum plus A(j). Before μ read the prefix directly. This handles arbitrary transient behavior, zero continuation frequency, multiple pulses per cycle and fixed points. The construction never enumerates a Cartesian product of digit states.

## Deadline inversion with bounded uncertainty

Use the integer scale D = ∏ᵢ λᵢ. Let wᵢ and eᵢ be the sums of costs and events in a full local cycle. Give the nonexistent successor rate zero. Compute backwards

    aᵢ = (D wᵢ + aᵢ₊₁ eᵢ) / λᵢ
    Rᵢ(m) = D Cᵢ(m) + aᵢ₊₁ Hᵢ(m) − aᵢ m.

By backward induction the denominator needed for aᵢ/D divides the product of cycle lengths from i onward. Every displayed division is exact. Since a full local cycle changes Rᵢ by zero, its exact extrema occur among m = 0 through μᵢ + λᵢ − 1. This includes all transient positions. Let L be the sum of minima and U the sum of maxima. The cross terms cancel when m = Vᵢ(n) because Hᵢ(Vᵢ(n)) = Vᵢ₊₁(n). Hence

    L ≤ D T(n) − a₀ n ≤ U.

The individual extrema can occur at different global times. Their sum supplies a rigorous bound with no independence assumption on the phases. For clock deadline t, the largest affordable n lies in the inclusive interval

    lower = max(0, floor((D t − U) / a₀))
    upper = floor((D t − L) / a₀).

The lower endpoint is affordable by the upper cost inequality or by T(0) = 0. The upper endpoint follows from the lower cost inequality. Integer division truncating toward zero gives the same clamped lower endpoint when the numerator is negative. Since L ≤ 0 the upper numerator is nonnegative. The interval width is at most ceil((U − L) / a₀), independent of the requested horizon. A binary search takes at most ceil(log₂(width + 1)) cost evaluations. The engine materializes the exact boundary once and executes a residual fragment of at most 255 instructions on quiet calls. This theorem bounds the number of prefix evaluations. Arithmetic on arbitrarily long integers still has a bit cost.

## Public hits and the exact last writer

Define selectᵢ(k) as the local visit on which the kth continuation occurs, or infinity if it never occurs. Store one-based pulse positions over the tail and one cycle. For a later pulse subtract the tail pulse count and one, divide by the number of pulses per cycle, and use the quotient as a whole-cycle offset and the remainder as an index into the cycle's pulse list. When a cycle has zero pulses all later requests are unreachable.

Let Bᵢ be the earliest local visit with a public hit, possibly infinite. Working backward, the first visit to stage i containing any public hit at i or below is min(Bᵢ, selectᵢ(Pᵢ₊₁)), where Pᵢ₊₁ is the corresponding first visit of the next stage. This follows from the order-preserving one-to-one correspondence between emitted events and successor invocations. Clamp the complete quiet prefix to at most P₀ − 1. A budget reaching that round is settled by exact scalar execution. A public event on the final instruction counts the return.

For positive n the last visit to stage zero is in round n. If that visit continued, the last visit to the next stage is in round n as well. The first terminating row in this walk supplies R0 and every flag it defines. For a preserved bit, find the latest local visit that defined it in each stage by inspecting the final partial cycle, at most one whole preceding cycle, and the tail. Lift the winner from each suffix through select, comparing with the local candidate. A descendant wins a tie because it executes later in the same invocation. If nobody wrote the bit it retains its initial value. At n = 0 the entire input is unchanged.

## Exact eventual return period

For a quiet orbit, assume the lower stages have a steady boundary after B rounds and least eventual RAM period P. Suppose m visits have reached the next stage by B, with E more visits per P rounds. Initially B = 0, P = 1, m = 0, E = 1. If E is positive and m < μ, advance B by enough periods to enter the local cycle and increment m accordingly. If E is zero, the local digit has frozen even if it is still in a transient.

Every return of the expanded RAM projection requires an integer number k of lower periods. For E positive, the next digit returns precisely when λ divides kE. The least such k is λ/gcd(λ,E). For E zero this same formula gives one. Replace P by kP, m by H(m) and E by (kE/λ)e. This induction gives the exact least eventual period at return boundaries. An initially transient digit can delay the start.

Let Δ be the summed PC displacement over this steady period. Multiply the RAM period by 256/gcd(256,Δ) to restore the full PC. At steady RAM boundaries, the succession of row patches repeats every RAM period. The composite scratch update for one period is a constant assignment to R0 and independent constant or identity operations on flag bits. It is idempotent. One additional RAM period therefore suffices to reach the steady full state. For the resulting full period Q, equality of states at n and n + Q implies equality for all later boundary pairs by determinism. Binary search finds the earliest such n. Subtracting the two exact costs gives the period in guest clocks. The guarantee concerns return-boundary states. Public execution reports the first visible round instead of extrapolating interactions.

## Resource bounds and fallback

There are at most 16 stages and 16 rows each. Tracing a row takes at most 256 clocks. Each stage caches a local profile for each seed digit it encounters. The compiler bounds the number of resident entry and invariant-register configurations. Prefix evaluation uses one quotient and remainder per visited stage and accounts separately for wire-vector operations. The work is independent of the global orbit size except for integer lengths. Unsupported configurations use the frozen Weighted implementation for ordinary requests. Explicit wide calls require a certificate. No assumption of a universal acceleration applies.
