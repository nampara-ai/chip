# Exact execution across interruptions and loops

[Continuity](web/continuity.js) · [Search](web/search.js) · [Segments](web/segments.js) · [Translation proof](Algebra.md) · [Reference semantics](../../include/id4_state.h)

## Contract and composition

A request supplies complete architectural state. The fixed ROM, watches and wires define a deterministic tick. A successful reply ends at the requested clock or return count, or on the first public observation, including delivery on its tick. Unknown future external inputs require separate requests. The guarantee concerns digital state, elapsed time, wire counts and the public mask. Electrical waveforms and externally observed bus activity require a richer model.

Suppose a silent prefix of length j gives state y and count vector a. If evaluating the remaining t minus j clocks from y gives z, time u, counts b and hit mask h, then the answer from the original state is z, time j+u, counts a+b and mask h. This follows by induction on the tick relation, including all ordered deliveries. A prefix hit ends the request immediately. Search advances an actual copy of the supplied state, including caller edits. A repeated PC and upper register tuple proposes a specialization. Reuse requires a certified relation applicable to the new state. The search never equates states based on that tuple. Changing the loop entry is restricted to clock requests. A return request keeps its incoming phase.

The phase bridge tries resident plans and a bounded set of repeated entry candidates. A failed attempt leaves the query state unchanged. Number and BigInt requests within the same range share automatic policy choices on the same history. Core clock arithmetic uses BigInt. The Number entry points allow at most 2^48 clocks or 2^40 returns. Direct fallback and bounded queries stay within exact integer range. Completion checks reject truncated return requests. A backend can describe local work in different units. Round and partial fields are null when unavailable for the caller's starting phase.

The [Prism proof](../prism/Proof.md) covers full symbolic returns, suffix reconstruction, independent charges, lifting, hazards and inversion. This version exposes the constant hazard in the certificate. Any positive request in an always-publishing certified return can run its first return directly because it must stop within 256 ticks. A zero request needs no orbit. The [algebra extension](Algebra.md) establishes a larger translation search and restores discoverability of overlapping resident histories. All applied translations still pass explicit diagram identities.

## Reusing a segment of a quiet program

For one device with no wires and no publication, treat every branch destination as a possible segment boundary. A frame begins at a visit to a destination and closes at a subsequent visit to the same PC. There can be several open frames for different PCs. A completed rule records the initial PC, register word and flags, a RAM read set R with initial values, a RAM write set W with final values, final registers and flags and positive elapsed length L. It requires equality on the three initial processor fields and on RAM in R. It leaves all RAM outside W untouched.

For a primitive instruction a RAM load at i contributes R={i}, a store contributes W={i}, and other sets are empty. The full register and flag guard accounts for arithmetic, address-independent branch choices and scratch values. Reading a digit after writing it depends on the earlier computation. A read of the old value before the first write requires guarding the incoming digit. For adjacent pieces A then B,

$$R_{AB}=R_A\cup(R_B\setminus W_A),\qquad W_{AB}=W_A\cup W_B,\qquad L_{AB}=L_A+L_B.$$

To prove this, consider two inputs satisfying the combined guard. The first piece takes the same path and agrees on its outputs. For each digit needed by B, either A supplies the same value by its output guarantee or the input guard fixes it. The second piece then agrees on all outputs and cost. The final writes outside the second write set retain the first piece's output. This induction holds when the second piece is itself an earlier rule. Every open frame incorporates both primitive instructions and applied rules with the same formula. A frame needs no predeclared nesting depth or knowledge of counter layout.

A hit is usable only if L fits. Oversized hits give way to smaller rules or individual steps. On a hit, if the result itself satisfies the same initial guard, a second application writes identical outputs to the same set and preserves everything else. The first result is therefore fixed under repeated application. An integral number of copies can be charged at once. All spans and budgets use exact integers. The implementation stores at most 8,192 rows, at most 32 per initial processor key. Eviction removes opportunities. It cannot authorize a transition.

This reasoning excludes observable external effects within a segment. The separate C example checks the logical local byte updates, control flow and endpoints of the translated program. Modeling an external consumer that observes every volatile access would require processing those observations as well.

## Fallback using a repeated complete state

The bounded direct search uses doubling checkpoint intervals. If the complete state recurs, determinism repeats all later ticks, charges and deliveries until the end of the query. A checkpoint interval ending in a public hit is never repeated. If clock distance is L and the number of returns to the original entry phase is d, skipping q copies adds qL clocks, qd returns and q times the measured count difference. For a return request with r returns remaining, q=floor((r-1)/d) leaves the final crossing to the direct interpreter. If d is zero no later return is possible. For a clock request, q=floor(remaining/L). The final partial count advances by qL only if the lap and remaining tail contain no entry crossing. The state comparison includes the full PC, all registers, all flags and all RAM.

## Native route and arbitrarily wide clock requests

For an unobserved single device the [native worker](native/lift.c) can reuse the [v3.8 exact compiler](../../sdk/Exact.md) from the actual input state. For large requests a 65,536-tick direct prefix is checked against the native callback and a coverage pilot rejects insufficient progress. A 64-bit target can go straight to that callback. For a target beyond 64 bits the worker needs a witnessed period at the end of the prefix.

A large sample suggests the mean clocks per evaluated return. Multiplying by powers of two yields candidate clock distances. Searching a bounded neighborhood can also catch nearby return periods, for example one traversal shorter. This is an incomplete heuristic. Its numerical accuracy has no role in acceptance. An accepted positive distance P requires equality of all 92 state bits at the two endpoints. The first test uses a native advance to a nearby lower bound followed by direct ticks. A second test splits P into two native calls and checks equality again. Both checks rely on the underlying digital implementation. The independent reference catalog and sanitizer tests probe that dependency.

Given the witnessed equality at x after P clocks, determinism gives F^(qP+r)(x)=F^r(x). The worker streams the decimal deadline through a 128-bit intermediate modulo P, accounts for the checked prefix and computes the remaining state. JavaScript independently rechecks the remainder with BigInt. The worker reports its probe count and scalar scan work separately. Only the represented interval contributes to elapsed guest clocks. The native route can decline on unavailable build, coverage, witness, timeout or resource limits. Arbitrary-period discovery for arbitrary programs remains open.

## Validation boundaries

The [legacy catalog](oracle/README.md), [interruption study](lab/Protocol.md), [segment study](segments/Protocol.md), [paired timing study](bench/Protocol.md) and [separate volatile loop](separate/Lowering.md) measure different questions. The implementation is sample-tested. The derivations are mathematical arguments, with no claim of a machine-checked end-to-end proof. The dynamic segment mechanism was developed after seeing the C workload. The post-freeze programs supply independent inputs to test transfer.
