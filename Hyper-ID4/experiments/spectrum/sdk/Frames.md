# Moving coordinates and independent clocks

## Coordinate changes within a lap

Consider one receiver whose controller has a pure period L from its entry, with R positive row completions per lap and a completion at L. Suppose the first k autonomous rows compose to x=Aₖz+bₖ for 0≤k<R with A₀=I and b₀=0. Require each Aₖ to have an inverse over the integers modulo sixteen. [Construction](../web/frames.js) uses odd pivots and checks the inverse product. If pivoting fails the construction declines. Write Hz+c for the composition of all R rows. H may be singular.

Define z by that coordinate equation at the current phase, including all effects of previous deliveries. A row changes k to k+1 and leaves z unchanged before the end of a lap. At the last completion replace z by Hz+c and k by zero. This is an identity by composition. A wire at port d acts after the row on that tick. If its scalar action is f, define δ(u)=f(u)−u. In the current frame the exact effect on z is

    z ← z + v δ(rz+b),    v=Aₖ⁻¹ e_d,    r=e_dᵀ Aₖ,    b=bₖ[d].

Multiplication by Aₖ proves the equality on every digit. The proof applies sequentially to any ordered batch. A tick at L uses the next lap's coordinates. Therefore even a wire that drifts across frames has a fixed action at each particular frame.

## Scheduling the actions

A source must have a pure controller period T with p emissions. Let u denote its entering pulse count plus wire phase and let d be its divisor. For each emission k from 1 through p in the source lap, solve pn ≡ −u−k modulo d. Dividing by gcd(p,d) either proves impossibility or gives the first nonnegative solution and the spacing d/gcd(p,d). Its first tick a and spacing D obey 1≤a≤D. A silent source needs no entries.

Split this progression into L/gcd(L,D) progressions. Each now has spacing divisible by L. Each first tick still lies in the first interval of its own spacing. It gives a unique pair (lap residue, offset), taking offsets from 1 through L. Every occurrence in that progression uses the same offset and frame and is due exactly in the specified residue class of laps. Sorting by offset then original wire index preserves every tie. This construction uses only event positions in one source period and arithmetic on integers.

## Closing observations

Start a bank with a candidate read row. Close its row module under right multiplication by H. Whenever a row o in the span sees a command, meaning ov≠0, include the corresponding read r as well. Testing a spanning set is sufficient by linearity. The queue processes each newly independent generating row. Each strict enlargement increases log₂ of the module size by at least one, and there are at most 4w such increases in width w. The current implementation permits at most two Smith generators per bank and may decline early.

For generator matrix O the resulting identities are OH=TO, and for each visible command r=aO. The code checks each expansion by multiplication, also for nonunit Smith entries. Each invisible command has Ov=0. Thus y=Oz evolves exactly using Ty+Oc and the projected actions y←y+(Ov)δ(ay+b). This proves the projection by induction in time. Different banks may share information. Select independent rows modulo two across banks until they form a square matrix U of full rank, hence a unit determinant over this ring. Check BU=I. Applying B to those selected observations returns z. Applying the phase frame returns x. An incomplete selection declines. Greedy seed selection gives a sufficient certificate without a minimality guarantee.

## Exact compressed words

A bank's schedule repeats after the least common multiple of its retained lap strides. Each [word](../web/words.js) covers an interval of whole laps. Its key gives the length and for each active letter its ID and first relative lap in the interval. Strides are immutable, so equal keys have identical ordered words. Recursively bisect the length at its floor half. Leaves execute letters before offset L, then H in the projected frame, then letters at offset L. Equal pairs of child IDs share one node. These two forms of sharing preserve the word, its length and its exact prefix semantics.

For a bank of d digits decompose an input into ℓ+4h with ℓ and h vectors of residues 0 to 3. Every leaf map F passes the **exhaustive** test

    F(ℓ+4h) = F(ℓ) + C_F(h),     C_F(h) = F(4h) − F(0) ∈ 4Rᵈ.

Each addition is digitwise modulo sixteen. This takes at most 256 evaluations per distinct leaf plus table checks. Store 2·4ᵈ values. The property extends to all base arguments because adding a multiple of four does not change ℓ and C is additive here. To justify the last assertion, an affine map transforms a change 4h by its linear part. ADD preserves it and SET erases it. In a digit XOR the upper two bits induce one of u, u+2, 1−u or 3−u modulo four, so differences receive a fixed sign. The scalar δ therefore induces a linear difference on high digits too. Projected commands multiply by fixed rows and columns, preserving this property. Composition preserves linearity of these differences.

For G following F, the stored low table is G(F(ℓ)). Its high correction is C_G(C_F(h)/4). This gives the exact internal node by induction. The packed adder adds the low three bits of each nibble, whose sum is at most fourteen, then toggles bit three by the XOR of the two high bits. Each carry remains in its digit.

For n full laps, apply the root for the whole words by finite orbit detection on at most 16ᵈ values. A repeated input has identical future outputs. Reducing subsequent applications modulo its observed cycle is exact. Descend the tree for the remaining whole laps. Apply the due letters through the requested offset in the final partial lap and transform back. The bound for each bank's transient is its word duration times its number of states. The maximum covers all banks. The reported local period describes the joint **schedule**. Payloads can require several repetitions. Work and space depend on the distinct words visited, the strides, and bank sizes. A 256-bit length limit, tape and accounting caps bound the construction. A schedule can still grow too large.

## Bounded intervals

[Window evaluation](../web/window.js) also works with transient controllers. For each incoming payload wire, count selected pulses with the difference of the two phase-adjusted integer quotients. Merge the actual selected pulse ticks in increasing order and break ties by wire index. The affine product between consecutive such ticks depends only on the starting row ordinal through the transient or its subsequent periodic residue, and the number of rows. The [range evaluator](../../lattice/web/gaps.js) composes prefix, full powers and suffix in temporal order. Reusing an identical range product for any incoming payload is valid by the affine law. Flush through tick t before applying its commands. Induction gives the exact state after every delivered command and the final affine suffix. A watch truncates the query at the end of its simultaneous batch. The controller computation includes all control commands and the counters include every wire. Cost grows with the number of actual deliveries and distinct ranges in the requested interval. A budget refusal returns no partial answer.
