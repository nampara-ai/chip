# Forgetting an arbitrary prefix

The [solver](../web/memory.js) uses machines whose control decisions depend on the clock and pulse network. Payloads never drive a row choice or an emission. Freeze the declaration and the entry controls, ages and source counts modulo all outgoing selectors. The [clock compiler](../../lattice/web/clocks.js) retains every goto edge, including cycles. It proves each control schedule from the transition rule by checking a repeated control state including phases. Consequently every allowed payload at this entry sees identical rows and deliveries. A new phase requires another check. The local test below assumes the receiver completes at least one row per recurrent lap.

## One bit of agreement

Work with w digits in the integers modulo 16. Suppose two histories differ by multiples of 2^j with j in 0 through 3. Divide the difference by 2^j and reduce modulo two. This vector records exactly the disagreements at bit j. A shared affine row acts on it by the binary reduction of the linear part. Shared additions cancel. A fixed XOR complements the same subset of bits on both inputs, preserving disagreement at bit j. SET deletes a coordinate. Each operation preserves the already established agreement on all lower bits.

Take a phase boundary just before the first recurring row completion. Group each row with all payload writes from that tick through the tick before the next row completion. This grouping includes same-tick deliveries after the row. For a digit targeted by SET, permit deletion at each such gap. Require deletion when a checked periodic source guarantees a selected SET in the gap.

In detail, let H,L denote the receiver's control head and period, and h,l,P the source's head, period and pulse increment per period. For stride a the sufficient conditions are h ≤ H, l divides L, and a divides P(L/l). For a recurring row at t and its successor at u, compare the source pulse quotients at u−1 and t−1, including the entering count and phase in the numerator. A strict increase proves delivery in [t,u). Both endpoints are at least H before translation by L. Translation increases both quotients by the same integer, so this decision holds forever. Other SETs retain the optional classification. No statistical inference enters the test.

For a subspace U compute the span after a row by mapping its generators and deleting the mandatory coordinates. Keep these images. For each optional digit j active in any image y, also keep the unit e_j. Indeed y and y with j erased sum to e_j over the binary field. Every subset of deletions lies in the resulting span. This gives equality for the relaxed family of independent deletions. Taking spans between stages preserves the answer by linearity of each choice. Correlations omitted by the relaxation can cause a missed proof.

## An ordered test over a complete period

Let R denote the number of completions per recurring lap. Compose the ordered R span maps to obtain F. Every map preserves inclusion and zero. Starting at the whole space U, F(U) lies in U. Inductively the successive whole-lap spaces form a descending chain. Equal consecutive dimensions imply a fixed space. At most w strict decreases occur. Record the first vanishing row d, including its gap, or decline. The argument allows matrices to vary with phase, even when a single row admits an indefinitely surviving input under repetition.

After d groups every pair agrees on bit zero. Pad to the next lap boundary with operations that preserve this agreement. Repeat from that phase for bits one through three. With m equal to the ceiling of d/R, a sufficient number of grouped rows is

    D = 3mR + d.

If the last group uses any mandatory deletion, retain one additional completion. The extra completion certifies that the last required delivery has already happened at the observation. Otherwise the zero subspace holds directly after the last row, since choosing no optional deletions was included. Denote the resulting requirement by K. This bound is sufficient. The tests include sharp examples and explicit failures of prematurely cutting a gap.

## Exact reconstruction and costs

Write p for the number of transient rows, n for the number of completions through the stop. For n below p+K use the original input. Otherwise the cut is after completion

    r = p + R floor((n−p−K)/R).

Use the original input when r is zero. For a positive r, initialize the receiver to zero after the whole batch at its completion time. Skip exactly the pulses through this cut. The first retained row begins at the certified phase. Any leading writes before its completion preserve the one-bit premise at j=0. At least K and fewer than K+R completions remain. The proof shows that every possible value at the cut has identical observed output. The same replay algorithm accepts a certified prefix estimate for [Tail](Series.md), which starts with a narrower error set.

The maximum rows charged are p+K+R. A safe interval length is H plus (ceil((K+R)/R)+1)L. The extra period covers a partial start or end, since any whole recurring period has R completions. For each source an interval of length T contains at most its entire head pulse count plus ceil(T/l)P recurring pulses. Taking the ceiling after division by the stride covers every selector phase. The sum and row count must fit the tape grant. The runtime checks both bounds. Sorting the retained deliveries by tick and wire index and merging them after rows preserves ties. For b retained rows and e deliveries the payload work includes O(bw²+e log(e+1)) small operations plus event location and integer arithmetic.

The watched endpoint uses the earliest pulse time of the requested machine when present. Every component advances to the same stop including that entire batch. Controls, absolute counters and delivery totals come from full elapsed time, independently of where payload replay starts. For later stops at least H' plus the interval bound, where H' is the largest relevant head, a translation by a joint schedule period translates the retained suffix and its cut together. This explains the reported settling bound for the payload. Cumulative counters continue advancing.
