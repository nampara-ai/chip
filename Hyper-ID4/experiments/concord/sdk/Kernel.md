# Short independent blocks

[Implementation](../web/kernel.js) · [Tests](KernelTests.md)

Consider one-row machines with autonomous clocks and payload updates $x\gets Ax+b$ modulo sixteen. At a pulse a wire writes a single digit by addition, XOR or assignment. Ignore wires from silent sources. Require each active incoming stride to be an integer multiple of the receiver delay.

## Discover and verify coordinates

For each physical target j take the row $e_j^T$ and the residual $u_j=e_j^T A-A_{jj} e_j^T$. Keep a nonzero residual as the second coordinate of that block. Require every residual to vanish on every target, and the stacked rows O to form a square invertible matrix. Eliminate using odd pivots, the units modulo sixteen. A column with no such remaining pivot is singular after reduction modulo two. Row operations on the identity produce the inverse B. Duplicate physical targets cannot satisfy the basis test.

Each first coordinate steps to $A_{jj}x_j+u_jx+b_j$. For each second coordinate express $u_j A=a e_j^T+c u_j$ and verify every coefficient modulo sixteen. Here a is the j-th coefficient and c comes from multiplying by the second inverse column. Its bias is $u_j b$. The zero residual case has one coordinate. Thus every row respects the partition. Each incoming write changes exactly the first coordinate of its own block because the other coordinates vanish on its target. Transforming back with B gives the entire state. Singular and dense A are both allowed. Untargeted machines use ordinary affine powering.

## Position in the event stream

A source with starting age a, delay D and emission on every row produces $n=\lfloor(a+t)/D\rfloor$ pulses. With selector divisor d and residue $r=(\text{pulses}+\text{phase})\bmod d$ the count is $\lfloor(n+r)/d\rfloor$. The first arrival is $f=(d-r)D-a$. On a receiver with starting age u and delay L, $\lfloor(f+u)/L\rfloor$ rows finish before that action, including a simultaneous row. Each subsequent gap contains $dD/L$ rows, an integer by admission. Advance to the first write, take the required number of complete gap and write steps, then finish the remaining rows. A zero count calls for the autonomous row power. Obtain the stop from the first watched pulse before doing any of this arithmetic. The original counters, watch timestamp and ages follow from the same floors.

With one or two coordinates there are at most 256 inputs to the repeated map. Until a repeated input, record each distinct one and its index. At index i matching an earlier index h all future outputs repeat with period i minus h by determinism. For a requested step m at or beyond i, return the stored input at $h+((m-h)\bmod(i-h))$. At the bound of 256 distinct previous inputs the next one must match. The transition cache belongs to a fixed declaration. Every request rederives the incoming coordinates and phase.

## Large exponents

For homogeneous dimension three the [singular power theorem](../../invariant/sdk/Floors.md) gives threshold $4\cdot3=12$ and valid period $16\cdot4\cdot\mathrm{lcm}(1,3,7)=1344$. A one-coordinate map uses a zero second coordinate. This is a uniform bound for a matrix dimension, independent of a program's actual orbit. Large row exponents are reduced only beyond the threshold. Remaining powers use binary composition. Duration arithmetic, selector products and counts use BigInt. Each map product uses small bounded integer intermediates. The first hardware digit occupies the low four bits of the temporary byte and the second occupies the high four.

A fixed nontrivial exponent check takes a two-coordinate Fibonacci step before the first delivery. Its matrix cubed is the identity modulo two. Squaring three times lifts this to the identity modulo sixteen, so 24 is a valid period. Deleting a required factor of three in the implementation's general exponent breaks the check.
