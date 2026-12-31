# A uniform limit on the clock search

This corollary follows from the [frozen derivation](Proof.md). The search it bounds converts a requested clock deadline to a count of complete quiet rounds. The compiler can then execute any residual instructions. The argument applies to every accepted configuration, including those with noninvertible local maps and permanently unreachable stages.

Write rᵢ = aᵢ/D for the rational rate at stage i and Mᵢ for the certified maximum length of the suffix starting at i. The terminal successor has rate zero. Every local row charges a positive integer c and emits h in {0, 1}. Backward induction gives

    1 ≤ c + h rᵢ₊₁ ≤ Mᵢ ≤ 256.

The compiler's rate rᵢ is the mean of these effective charges over one local cycle, so it lies in the same interval. A step in the normalized residual Rᵢ/D changes it by c + h rᵢ₊₁ − rᵢ. The absolute size of this difference is at most Mᵢ − 1. The entire set of extrema occurs among the first μᵢ + λᵢ prefix positions, starting at zero. There are at most sixteen positions. Any two are separated by at most fifteen steps.

Consequently the local residual range divided by D is at most 15(Mᵢ − 1). There are at most sixteen owners. The total normalized range is at most 16 × 15 × 255 = 61,200. The initial round-count bracket has integer width at most

    ceil((U − L) / a₀) ≤ ceil(61,200 / r₀) ≤ 61,200.

That gives at most 61,201 candidates. The upper-midpoint search shrinks the number of candidates to at most its previous size divided by two and rounded up. Since 61,201 is smaller than 65,536, **at most sixteen cumulative cost probes suffice for any supported horizon**. The first-public cap can only shrink the bracket.

This statement counts evaluations inside the inverse search. Setup, the final boundary reconstruction, first-event selection, big-integer arithmetic and any scalar suffix have their own costs. A quiet residual has at most 255 instructions. A public round can stop on instruction 256. A direct request in rounds needs zero inverse probes. The separate orbit-discovery method uses its own binary search to find the earliest recurrent boundary.

## Worked example

For the original dense program from its supplied starting state the compiler derives

    D  =  18,446,744,073,709,551,616
    a₀ = 140,479,051,022,494,182,864
    L  = −1,539,649,105,747,660,987,856
    U  =  1,834,467,774,764,886,632,896

The bracket width is bounded by 25, giving at most 26 candidates and at most five probes. At exactly 2^48 clocks the interval contains 25 candidates. The answer is 36,961,360,578,265 complete rounds and five more instructions. The extra store has occurred by this point. It counts toward the wire totals.

## Reproduction

The [supplemental test](tests/bound.py) recomputes rates and extrema using rational arithmetic from the earlier Python reference. It constructs transitions from generator semantics and independently supplies long endpoints by doubling lookup tables. [The engine driver](tests/bound.js) receives the program, state and budgets. The two implementations must agree on all three rational quantities, full states, elapsed clocks, publication vectors, wire totals, rounds and partial clocks. The driver also checks the per-query bracket and proof limit. The [record](tests/bound.json) summarizes these checks on the two disclosed samples. These extra queries reuse their programs and are supplemental evidence.
