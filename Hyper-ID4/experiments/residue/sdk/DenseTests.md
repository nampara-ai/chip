# Dense two-bit campaign

Run `node lab/dense.js "$seed"` from the Residue directory. Supply 32 lowercase hexadecimal digits. The development key consists of 32 zeroes. The driver calls the [Axis generator](../../axis/lab/campaign.js) for indices 40 through 47 on each of the archived Axis and Spectrum keys and the supplied key. It verifies each historical input digest and tape limit refusal against the corresponding campaign ledger. The compiler receives the physical machine declaration and starting state. The [reference](../lab/dense.js) uses the physical rows, selectors and state.

Each case has one cyclic machine with up to twelve digits and three rows. The last row emits once per lap. Four to six pulse wires apply odd XOR masks to distinct digits. The comparison covers the low two bits of every digit, the full time and counters, and the row and age. The upper two bits of each digit are outside this claim.

## Independent impulse calculation

Execute rows directly through the first emission, including its deliveries. Set aside the trailing partial lap. Let \(N\) be the number of complete laps between them. Write the free lap as \(x\mapsto Ax+c\) over the integers modulo four. Iterate the rows to record the free path \(B(t)\) from the current digits. With biases zero, record the impulse path \(H_i(t)=A^t e_i\) for each destination digit \(i\). Stop each path at the first exact repeat, keeping its transient and cycle.

For an odd mask \(b_i\), the increment on a digit \(v\) is \(b_i+2v\pmod 4\). Every delivery therefore adds a unit impulse modulo two. Let \(F_j(t)\) be the binary vector contributed by wire \(j\) immediately before deliveries at lap \(t\). It is the XOR of \(H_j(t-s)\bmod 2\) for its delivery times \(1\le s<t\). A lookup table for one bias-free binary lap advances the vector, and the reference saves the result before toggling the source bit. Simultaneous deliveries affect distinct digits.

The digits after the complete laps are

\[
 B(N)+\sum_i\sum_{t\in T_i}
 H_i(N-t)\left(b_i+2B_i(t)+2\sum_j F_j(t)_i\right)\pmod 4,
\]

where \(T_i\) lists the selected laps in \(1,\ldots,N\). The coefficient of two makes the pre-delivery parity sufficient. The reference accumulates the free and single-wire terms modulo four and combines the remaining binary vectors by XOR. It executes the trailing rows directly and counts each wire's deliveries by integer division.

## Finite work at a long deadline

For width \(n\), take \(U=2(n+1)\). Handle deliveries with \(t<U\) or \(N-t<U\) individually. Each stride exceeds \(U\), giving at most one delivery per wire at each end. In the middle, sample the free and single-wire terms at the wire stride. Four full cycles cancel modulo four.

Let \(P\) be the least common multiple of the binary impulse periods. For a source of stride \(d_j\), set \(D_j=2\operatorname{lcm}(P,d_j)\). For \(t\ge U\), shifting time and all prior deliveries by \(D_j\) preserves their ages. The extra deliveries in the first \(D_j\) laps pair at distance \(D_j/2\). Their ages at the new time are at least \(U\), and their binary responses cancel. This proves \(F_j(t+D_j)=F_j(t)\). The reverse impulse \(H_i(N-t)\bmod 2\) also repeats with this period in the middle. Sampling at stride \(d_i\) gives a cycle of \(D_j/\gcd(D_j,d_i)\) deliveries. If the complete cycle count is even, XOR the remaining prefix. If odd, XOR the complementary suffix.

To bound the search, a binary linear map of dimension \(m\) has a transient of at most \(m\) steps and an eventual common period \(q\le 2^m\). The zero factor of its minimal polynomial gives the transient. Each other irreducible factor of degree \(r\) and multiplicity \(e\) contributes an order dividing \((2^r-1)2^{\lceil\log_2 e\rceil}\le 2^{re}\). Multiplying the bounds gives the stated limit. For a lift \(L\) modulo four, \(L^m(L^q-I)\) has even entries, so its square vanishes and \(L^{2m}(L^{2q}-I)=0\pmod4\). Use \(m=n+1\) for the affine lap with a constant coordinate. Thus the binary impulse period is at most 4096 and each affine orbit takes at most 26 transient steps and 16384 cyclic steps. The source table reuses one 16-bit buffer with at most \(26+2\cdot4096\cdot2800\) entries. Each ordered wire pair visits at most one sampled cycle per query.

## Checks and scoring

The original state gets six projection requests. They cover zero, the ticks before, at and after the designated tie, a sample at pulse ordinal four times the largest stride plus the tie ordinal, and the generator's wide deadline. A second state flips bit zero of the first wire's target and bits two and three of the second target, then adds three to the pulse count. Every case checks the edited sample. Cases with all strides below 100 also build the edited projection and check both the sample and wide deadline.

Every bounded request compares the reference with native execution and requires zero skipped ticks. The Axis literal interpreter adds a check for deadlines through 5000 ticks. A complete pass records 24 graphs, 30 accepted builds, 144 native comparisons and 156 projection comparisons including 30 wide deadlines. The single JSON line includes panel keys, ordered graph records, input and answer digests, counts and any failures. Any graph failure sets a nonzero exit status.

A separate full build records its decision and any refusal for the original state of every graph. If accepted it owes every bounded native state. There is no credit in this panel for the upper bits at wide deadlines.
