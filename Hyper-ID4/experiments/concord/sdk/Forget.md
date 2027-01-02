# Finite payload memory on fixed clocks

[Compiler](../web/forget.js) · [Checks](../tests/forget.js) · [Ordered sparse execution](../../invariant/sdk/Policy.md)

For a one-row machine with affine row $x\mapsto Ax+b$ modulo sixteen and fixed delay D, define d as the least positive integer with $A^d=0$ modulo two. For width zero use d equal to zero. The compiler tests each positive power through the width using binary row masks. Each set position selects a row of the previous power for XOR. This is exact matrix multiplication over the binary field. The images form a descending chain. Once two consecutive images are equal, applying A to each shows they stay equal. A nilpotent matrix therefore reaches zero within its width. A nonzero last image declines this route. All machines require this property and every wire must perform ADD or XOR.

## Proof of reconstruction

Consider two possible payloads at the same schedule position, with equal control and future inputs. Suppose they agree modulo $2^k$ for $0\le k<4$. This agreement persists through affine rows, modular additions and XOR. The next bit of their difference is the vector

$$
u=(x-y)/2^k \pmod 2.
$$

This vector is defined independently of the chosen representatives. A row sends u to $(A\bmod 2)u$ because the common bias cancels. An addition leaves u unchanged. An XOR flips the corresponding bit equally in both inputs and leaves the disagreement bit unchanged, with all lower bits still equal. Any number of such writes in declaration order therefore preserves u. After d row completions the vector is zero. The payloads agree modulo $2^{k+1}$. Applying the argument four times starting with k equal to zero proves full equality after 4d rows. Interleaved SET actions could delete a coordinate of u during transport, so they are excluded.

Let B be the maximum of one tick and all $4dD$ across the graph. A suffix of B ticks from any legal age includes at least 4d completions in each machine. No payload influences an emission, selector or clock. For a requested duration T, first validate the complete time sum and shorten T to the first watched pulse if due. An emitting machine with age a first fires after $D-a$ ticks. Silent watches leave T unchanged. For $T\le B$ use direct ordered sparse execution. Otherwise let $P=T-B$. Reconstruct the time, age and counters at P. For each machine the quotient and remainder of $(a+P)/D$ give completed rows and new age. Emitting machines add their quotient to their pulse count. For a wire with phase h and divisor m the count increment between source counts p and q is

$$
\lfloor(q+h)/m\rfloor-\lfloor(p+h)/m\rfloor.
$$

Keep arbitrary payloads at the cut, here the entering values, and run the actual suffix. The reconstruction result proves every final digit. The cut is strictly earlier than any watched pulse in the interval since B is positive. This includes a watched zero-width emitter whose first pulse may be much later than B. The retained sparse call returns the original first hit with its full simultaneous batch and absolute time. The input stays unchanged. The work route is `clockwork`.

## Price and checks

The attempt declines if B exceeds one billion ticks. Active wire deliveries have spacing $mD$ for source delay D. In B ticks at most $1+\lfloor(B-1)/(mD)\rfloor$ deliveries occur. A product above one billion can be clipped to one past the time cap. Integer products near the cap are exact as Numbers. A product large enough to round remains above the threshold. The total delivery bound must fit 32768. The local number of active ports times one plus the local delivery bound prices minimum searches. The sum must fit 1048576. The shift uses BigInt clock arithmetic. These are resource criteria, with no universal latency guarantee.

Run `node tests/forget.js`. It checks every binary matrix of width one through three by applying powers to every binary vector, and a family attaining the uniform row bound at widths one through sixteen. In the latter, a shift rotates the leading unit back with coefficient two every w rows, so the unit survives through row $4w-1$. For wide requests the independent reference runs two whole 9090-tick windows in the direct native worker. This period restores every age and pulse selector residue on that test network. Equality of both observed boundary payloads permits extrapolation of whole-window counter increments and direct execution of the remaining prefix. Additional cases cover simultaneous writes, edits, legal maximum time, active and silent watches, overflow and all resource refusals.
