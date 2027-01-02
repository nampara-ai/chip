# Choosing work

A session validates options through Residue. It keeps a guarded list of previously accepted feedback laws and at most one program-wide Trajectory. Guard misses, short horizons and discovery refusals can reach the parent's session. Cells and unwired programs use that session directly. The reported top-level counts for wired machine graphs include requests, elapsed time, routes, number of resident feedback laws, retained-law uses, Trajectory and feedback attempts, their build time and refusals. The fallback subrecord gives the parent's own counters. Sparse initialization is charged to elapsed time. No price affects the mathematical acceptance conditions.

[Policy](../web/policy.js) uses a row-count estimate from duration times the sum of reciprocal minimum delays. For an autonomous one-row system it separately predicts traffic using the sum of emitting wire rates. It discounts compilation for a small declared remaining use count and considers no more than four future uses including this call. The memory hint preserves the inherited cheap suffix opportunity. Light traffic can use the direct path below for at most a billion ticks. A retained Trajectory works for changed inputs, including a changed phase. Feedback entries require a match. The published compiler fixes all thresholds before the evaluation key. These are development heuristics. On long horizons the selector tries Trajectory on autonomous systems, then guarded receiver compilation. It can still be expensive to decline. Very large integer to Number conversions for pricing may saturate to infinity. Exact time and arithmetic stay in the selected evaluator.

## Sparse deliveries

[Source](../web/sparse.js) · [Independent comparisons](../tests/sparse.js)

For a machine with one fixed row of delay D and no incoming control command, exactly $\lfloor(u+t)/D\rfloor$ rows have completed by t from age u. Every completing row either always emits or always stays silent. The source payload cannot change this count. Each active wire therefore has a first delivery

$$
f=(a-((p+h)\bmod a))D-u
$$

and subsequent spacing aD, from source pulse count p, selector phase h and stride a. Given the shortened duration T the wire contributes zero if $f>T$, otherwise $1+\lfloor(T-f)/(aD)\rfloor$. The first watched pulse is at D−u for an emitting source. At each receiver merge its wires by earliest current delivery, taking the first declared on ties. Advance the row transformation by the difference between cumulative row counts at successive deliveries, apply the actual action and finally apply all remaining rows. This preserves the row at a simultaneous tick before all tied actions. Induction over the sorted deliveries proves the receiver payload. Independent control makes the collection of receiver results the full state.

For $0\le T\le10^9$ the test on the first product compares against $T+u<2\cdot10^9$. Integer multiplication is exact for products near that threshold. Any rounded product above $2^{53}$ is still well above the threshold. A stride above the time cap can be clipped to one past the cap. Each stored next time is at most $2\cdot10^9+1$. All relevant integer division numerators stay below $2^{32}$ so the floor argument in [Floors](Floors.md) applies. The count p and cumulative state counters stay in BigInt.

Row jumps compose affine matrices, using byte reduction during product accumulation. Sixteen divides 256. Packing four output coefficients in distinct byte positions enables one 32-bit multiply by an input nibble. Each byte is at most 15 beforehand. Each product byte is at most 225. Adding the prior masked byte gives at most 240. No carry crosses a byte and masking to four bits restores the invariant. All output digits are computed before the input is overwritten. The cache stores up to 128 short gap powers and logarithmically many squares per row, with scratch space proportional to width. Each delivery still costs one local minimum search and up to one jump plus a write. The direct implementation can take linear time in delivery count, including at small durations for dense graphs.
