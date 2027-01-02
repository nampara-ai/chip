# Pair calculations and certified full recovery

Consider one machine with affine rows on w four-bit digits. Incoming commands are additions and constant XORs. Exactly as in [Memory](Memory.md), all schedules are determined by the control network with the entered phases. We can change which payload wires actually write while keeping their emission, selection and delivery clocks fixed. The following statements hold at every integer prefix, including the inside of a control lap. The public observation follows the complete simultaneous batch.

## A quotient with bounded interaction order

Give each of n incoming wires a switch θ_i, either 0 or 1, held fixed across every occurrence. Work over the ring of integers modulo 16. For a mask b put s = −1 for odd XOR masks, +1 otherwise. Replace a selected write by the affine action z ↦ sz+b on the destination. This is exact modulo four. On the low two bits, XOR by 0, 1, 2, 3 is respectively z, 1−z, z+2, 3−z. An ADD always uses the positive sign.

With the switches, a write adds to coordinate j

    θ_i ( b + (s−1) z ).

The proxy vector X has a unique multilinear expansion in the switches with θ_i² = θ_i. For a subset U its coefficient is the alternating sum of evaluations on subsets of U with all other switches off. This follows by summing over the subset lattice, since all strict subset contributions cancel in pairs. It requires no division in the ring.

**Valuation bound.** For every nonempty U the coefficient is divisible by 2^(|U|−1), with divisibility by 16 meaning zero. Initially all such coefficients vanish. Affine rows preserve the bound. A new constant contributes to a singleton. A slope contribution sends a coefficient on V to the set V union {i}, increasing cardinality by at most one and multiplying by an even factor. This proves the bound by induction including repeated switches and coincident deliveries.

At all switches enabled, sum the coefficients of order zero through two. Write X(S) for the proxy evaluated with exactly S enabled. Expanding the alternating sums gives

    Y = ((n−1)(n−2)/2) X(∅) + (2−n) Σ_i X({i}) + Σ_(i<j) X({i,j}).

The integer weight on the empty subset includes its one original copy, n subtractions and one copy from each pair. The formula includes n = 0 and n = 1. Every omitted coefficient is divisible by four. The proxy agrees with the physical machine modulo four under every switch assignment, by induction on instructions. Hence Y modulo four gives exactly the low two bits of the true answer. This theorem concerns a projection of a state. The full-state method below needs another proof.

## Where the missing bits can travel

Compute Y in the ring modulo 16. Define V as the least submodule containing 4e_j on every XOR destination whose mask has a nonzero low three-bit part, closed under every actual row linear part, including transient rows. Its elements have entries divisible by four. The compiler extends the generating list by images outside the current span. Termination follows since each extension at least doubles its size and the maximum size is 4^w. Testing a generating list suffices by linearity. Sign changes on those XOR coordinates preserve V because each coordinate correction is a multiple of 4e_j.

The true enabled state minus Y belongs to V for two reasons.

1. Replacing a physical XOR with its proxy introduces a multiple of four on that digit. Masks zero and eight already agree with addition modulo 16. Propagate old error through the proxy and evaluate this new discrepancy on the actual input. Closure proves membership for all prefixes.
2. Every omitted coefficient of the proxy is itself in V. At a write any new contribution of order at least three is an even multiple of a coefficient of order at least two. Thus it is a multiple of four on an odd XOR destination. Previous high coefficients persist through identity and are transported by the row matrices. This proves the second claim even where a switch was already present.

Consequently a surviving accumulator can hold exact information outside V while some higher interactions remain large within V. This reasoning places no bound of two on the actual four-bit function.

## Eliminate precisely the possible error

For two inputs differing by 4h on one digit, a shared XOR changes the difference to 4h if mask bit two is clear and −4h otherwise. Hold the common low two bits fixed and apply the two-bit identity above to the high pair. ADD preserves the difference. A row transports it linearly. Starting with V, map generators through each recurring row, then close under arbitrary signs on all destinations with bit two set. The span is obtained by adjoining 8e_j whenever a current generator has bit two set at j. Indeed the difference of its negated and original coordinates equals eight there. Every possible combination of signs lies in this enlarged module. Optional signs also cover writes just before the first retained row because V is sign invariant.

The [module routine](../../axis/web/module.js) picks a nonzero entry of least power-of-two divisibility, swaps it to the pivot, scales its odd part to one and clears its column. The pivot divides every residual entry, so column additions clear the remaining pivot row without changing lower entries. All operations are invertible. For the tracked row change Q and diagonal divisors d_j with 16 representing a missing generator, membership of x is divisibility of each (Qx)_j by d_j. The base-two logarithm of size is the sum of 4−log₂(d_j).

The ordered lap operation is monotone. Its first output lies in V, so successive whole-lap modules are nested. Equality of sizes proves equality and termination. At most 2w strict decreases occur. If it reaches zero after d rows, even the last optional signs can be omitted since the unsigned images were included. At the [aligned cut](Memory.md) with K = d compute Y modulo 16 from the entering state. Replay the true suffix. Its error is exactly zero. Short requests use the true entering state. Failure of this sufficient condition leaves the other solver paths available, subject to budget. The exposed two-bit API never supplies a continuation to the scheduler.

## Evaluating the small terms

For each retained term in [series.js](../web/series.js) use the largest participating head and the least common multiple of the receiver period and each selected source period l multiplied by a/gcd(a,P), for stride a and P pulses per lap. A zero-pulse recurring source makes no period demand. The control cycle and every selected pulse residue then repeat. Count and merge that term's deliveries through the head and one joint lap. Evaluate each gap using the ordered row range. A range of length n splits at floor(n/2), with the second matrix acting on the first. Recurring ordinals reduce relative to the first recurring row. This is valid because only the row sequence enters that product. Caches use length and start ordinal. Process rows before deliveries on tied ticks and order payload writes by declaration index. Store the head product, recurring product and intermediate products every ceil(√m) deliveries for m entries, at least one. Apply the head, power the lap, then use the last applicable mark and remaining writes and rows. When several writes share a marked tick the stored next index retains all later writes at that tick.

The affine power routine homogenizes with a last coordinate of one. Over the ring modulo 2^b, d = w+1, successive images of the entire linear map stabilize after at most bw powers. Each strict decrease halves cardinality or better and projection to the last coordinate remains surjective. On the stable module M the map acts invertibly. The quotient M/2M has binary dimension at most d by diagonal reduction. Every irreducible factor of degree j of the characteristic polynomial there has nonzero roots in the field of size 2^j, hence contributes order dividing 2^j−1. Raising to their common multiple then to the smallest power of two at least d kills all repeated factors by the characteristic polynomial identity. The resulting map differs from identity by an operator sending M into 2M. Squaring gains at least one further bit by expanding (I+D)². The implementation includes a spare factor 32, sufficient for b ≤ 4. Exponents over 2^32−1 can therefore be reduced after bw powers. Intermediate products computed modulo 16 also project correctly to modulo four. Applying this reasoning term by term at a common period gives the conservative additional 4w joint periods in the Tail settling bound. This bound describes entry into eventual periodicity. Its period may include a further automorphism order.

For four-bit matrix multiplication, pack four lanes in base 4096. Each lane has at most 16 products of at most 225, so a sum fits without carry and the whole integer is below 2^48. Add the affine bias separately. Two-bit multiplication uses two bitplanes. Low-plane addition uses XOR and contributes its carry by AND to the high plane. High times high vanishes. The 17 possible columns fit in 32 bits.

At most 1+n+n(n−1)/2 terms survive before zero-weight removal. Building them can still be expensive, particularly for large pair periods. The structural ceilings limit tape and estimated work. They provide no uniform wall-time or heap guarantee. This algorithm avoids enumerating the global schedule on qualifying graphs.
