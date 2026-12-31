# Exact clock inversion for packed carry and borrow chains

[The compiler](../../layer4/carry.h) computes a counter's last affordable complete traversal from its current value and a 64-bit clock budget. A high-half multiplication gives a trial count. One evaluation of its total cost and a correction spanning at most one carry boundary give the exact count. This takes work linear in the number of digits with a fixed number of branches independent of the budget. The native kernel retains the v3.5 traversal loop.

## Contract

The existing classifier checks a chain of $w$ adjacent RAM nibbles, $4 \le w \le 16$. A traversal adds or subtracts a unit modulo $16^w$. Each stage loads, modifies and stores its own nibble. The source register must contain one at entry. The classifier checks each digit value, branch direction, return path, scratch result, and final flags. The positive integer $t_i \le 255$ is the full price of a traversal whose highest visited digit is $i$, counting the low digit as zero. These are total prices including the return path.

For budget $B$, let $C(k)$ be the clock cost of the first $k$ complete traversals. The inverse returns $l$ and $C(l)$ such that

$$
C(l) \le B < C(l+1).
$$

Strictly increasing $C$ makes this pair unique. The arithmetic works down to $B=0$. The region entry guard requires $B \ge \max_i t_i$, so a dispatched region completes at least one traversal. As in v3.5, the kernel updates the field by $\pm l$, undoes the last unit change in a temporary, and uses that traversal's depth and old digit to recover the scratch register and flags from the certified table. The residual clocks return to the dispatcher. A stop inside an instruction sequence retains the correct program counter. External interactions require a query boundary at the observation clock.

## Arbitrary starting value

Write $Q_i=16^i$ and $M=Q_{w-1}$. For field value $x$, use phase $b=x$ for addition and $b=-1-x$ for subtraction. All uses of the phase take residues modulo powers of sixteen dividing $2^{64}$. Both directions advance the phase by one per traversal.

Traversal $j$, starting at one, reaches digit $i$ exactly when $Q_i$ divides $b+j$. The number of visits within $k$ traversals is therefore

$$
N_i(k)=\left\lfloor \frac{k+(b\bmod Q_i)}{Q_i} \right\rfloor .
$$

Writing $\Delta_i=t_i-t_{i-1}$ and summing each visited stage's price difference gives

$$
C(k)=k t_0 + \sum_{i=1}^{w-1}\Delta_i N_i(k).
$$

This formula also covers decreasing prices. The general fallback uses the v3.5 upper-midpoint binary search on $[0,\lfloor B/\min_i t_i\rfloor]$. A constant table uses division by $t_0$.

## Direct inversion

The compiler selects this route for nonconstant nondecreasing prices with $t_{w-1}\le16t_0$. Put $T=t_{w-1}$. Every block of $M$ traversals has the same price $P$. The exact mean is

$$
\mu=\frac{P}{M}=t_0+\sum_{i=1}^{w-1}\frac{\Delta_i}{Q_i}.
$$

The compiler starts with $t_0$ and replaces the accumulator by $16p+\Delta_i$ in ascending digit order to obtain $P$. The whole calculation uses integers. For every $k$ and every phase, the floor in $N_i$ gives $|N_i(k)-k/Q_i|\le1-1/Q_i$. Nonnegative price differences yield

$$
|C(k)-\mu k|\le\sum_{i=1}^{w-1}\Delta_i(1-1/Q_i)=T-\mu.
$$

Let $D=2^{64}$. At compile time choose $m=\lceil DM/P\rceil$. At runtime use $k=\lfloor Bm/D\rfloor$. Define $a=mP-DM$ and $h=Bm-kD$. The bounds $0\le a<P$, $0\le h<D$, and $0\le B<D$ imply

$$
-DP < Ba-hP = D(kP-BM) < DP.
$$

Hence $|\mu k-B|<\mu$ and the exact trial debit obeys

$$
|B-C(k)| < T.
$$

The trial can land on either side of the answer. Its signed discrepancy controls the correction. For the 79-clock maximum with a five-clock first digit, a forward correction takes at most 15 traversals. The reverse calculation permits 16.

## Paying for the exceptional traversal

Set $z=b+k$. When $C(k)\le B$, look forward with $r=B-C(k)$ and $u=0$. When $C(k)>B$, look backward with $r=C(k)-B-1$ and $u=1$. The forward count maximizes the local charge at or below $r$. The reverse count minimizes the local refund strictly above $r$. The subtraction of one implements the strict comparison on integer budgets.

Ignoring higher digits gives a candidate $n=\lfloor r/t_0\rfloor+u$. Every traversal costs at least $t_0$, so the exact correction fits this bound. It is at most 15 forward or 16 backward. In either window there is at most one multiple of 16 among the event phases. There are $L=15-(z\bmod16)$ ordinary traversals before that event going forward, or $L=z\bmod16$ going backward. The boundary phase $y$ is $z+L+1$ forward and $z-L$ backward. Its cost is $e=t_d$, where

$$
d=\left\lfloor\frac{\operatorname{ctz}(y\mathbin{\mathrm{OR}} M)}4\right\rfloor .
$$

The sentinel $M$ saturates the depth at the last digit and guarantees a nonzero trailing-zero input, including wrap at zero. All other traversals in the window cost $t_0$.

1. If $n\le L$, take $n$ ordinary traversals.
2. If $n>L$ and $r<Lt_0+e$, take $L+u$ traversals. The exceptional price applies precisely when $u=1$.
3. Otherwise take $\lfloor(r-(e-t_0))/t_0\rfloor+u$. The exceptional price applies once.

These cases invert the two local price segments $jt_0$ for $j\le L$ and $jt_0+e-t_0$ for $j>L$. In the reverse case refunding all $k$ traversals would cover the deficit, so the minimum covering count cannot exceed $k$. In the forward case positive integer costs ensure the resulting count is at most $B$. Updating the trial count and its charge in the chosen direction gives the unique affordable endpoint.

## Width and overflow checks

- $M\le2^{60}$, $P\le255M$ and $DM\le2^{124}$. The compiler uses unsigned 128-bit arithmetic for the recurrence and reciprocal. A nonconstant eligible table has $P\ge M+1$, making $0<m<D$. The product $Bm$ fits 128 bits.
- The general price formula widens the numerator before adding a phase residue. Each term has magnitude bounded by $255(2^{64}-1)$. The sum of the absolute values of at most sixteen terms fits signed 128 bits.
- For the direct route with $t_0\ge2$, the estimate satisfies $k\le m-1<D/\mu\le D/t_0$. Adding a phase residue below $2^{60}$ fits 64 bits. The nonnegative surcharge has the upper bound $(T-t_0)(k+15)/16\le15t_0(k+15)/16<D$. This justifies accumulating its terms in a single unsigned word. The trial debit still uses signed 128 bits through the comparison and correction. It can exceed the largest unsigned 64-bit value.
- Wrapping unsigned phase arithmetic preserves the low bits required by the boundary test. The correction uses at most 16 prices of at most 255. The final debit is in $[0,B]$ before narrowing.

## Check the result

Run from the Hyper-ID4 directory with GCC, Python 3 and the shared Z3 library installed.

```sh
python3 -B experiments/v3.5/proof.py
python3 -B experiments/v3.6/inverse_proof.py
python3 -B experiments/v3.6/inverse.py
```

[Recorded output and source hashes](inverse.log) include the archived checks against the current emitter. [The new solver suite](inverse_proof.py) adds 558 obligations and 12 satisfiable faulty models. It checks premise satisfiability before each negated conclusion. The queries cover the period recurrence, word bounds, reciprocal estimate, phase error, residual, boundary, depth and local correction. The 510 local cases cover both directions and all first prices from 1 through 255 with symbolic event prices, distances and residual budgets. Pass `--emit` with a fresh directory to preserve the SMT-LIB queries.

[The C harness](inverse.py) feeds 154 artificial price tables through the production inverse emitter. It exercises 1,425,950 queries, including every initial phase modulo $16^3$ and budgets 0 through 127 for the four-digit historical prices in both directions. The independent Python checker counts the first occurrence and spacing of visits to each depth, then verifies debit and maximality at $l$ and $l+1$ using unbounded integers. It cross-checks that oracle against 59,136 individual digit transitions. The trial debit exceeded the unsigned word limit in 3,365 cases. All nine C mutations produced rejected answers. Both the emitter and emitted C ran under AddressSanitizer and UndefinedBehaviorSanitizer and matched the release build byte for byte. LeakSanitizer was disabled because its process tracing failed on this host.

The solver checks the stated arithmetic models. The C comparisons test the implementation on the listed finite corpus. Correctness at the processor level also depends on the ISA, classifier, guards, dispatch, host compiler and final-state reconstruction. The inverse checks measure arithmetic correctness. Native throughput and full state-query latency use the separate benchmark campaign.
