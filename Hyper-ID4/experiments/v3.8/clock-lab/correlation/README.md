# Two-component clock sums

This experiment asks whether a forward CPU trace can be priced exactly from shorter component traces. It uses the generator equations, published metadata and initial states from the frozen v3.7 study. It makes no claim about automatic discovery from ROM bytes, speedup, arbitrary register state, partial-instruction behavior or general coverage on unseen software. Every result here is post hoc. The v3.7 compiler remains unchanged.

## Reproduce

Run inside this directory. Pass the path to the frozen `Hyper-ID4` folder from the complete v3.7 distribution. The input includes the earlier study. The script checks the published bytes of `experiments/v3.7/unseen.json` and `reference/ID4-3G/verify/id4.py` before use.

```sh
OPENBLAS_NUM_THREADS=1 python3 -B study.py "$HYPER_ID4"
```

This compares the regenerated records byte for byte with [results.jsonl](results.jsonl). Add `--write fresh.jsonl` to produce a separate copy. A temporary shared library requires an executable temporary filesystem. The tested environment used CPython 3.12.16, NumPy 2.3.5, SymPy 1.14.0, GCC 14.2, GNU MP 6.3.0 with development headers and Linux x86-64. Keep assertions enabled. The exhaustive reference walks take time.

## Screening and evidence

The original v3.7 broad trial has 28 fixtures. The two nonlinear transitions are outside this model. Two linear programs have fixed prices and can use direct multiplication. Of the remaining 24 variable-price linear models, 19 split with each component period at most 131,071. This reporting threshold was chosen after looking at the period sizes. All 28 records remain in the output. Two variable-price cores had one primary component. Three others had larger splits. These are generator-level observations on a selected corpus.

Each accepted model underwent the following checks.

* A separate C loop directly advanced the recurrence and evaluated the stated clock predicates from reset through one complete core period and two additional returns. Across the 19 models the reference walked 3,692,650,027 returns. This cost belongs to verification.
* Across 37,733 sampled prefixes, both cumulative price and projected core word matched the direct model. The screen used the original case index plus 37 for the Python random seed, 2,048 draws per case with replacement, explicit edge and block positions, and duplicate removal. The script also checked 9,659 budget lookups at return boundaries and one clock before selected boundaries.
* During packaging an additional check ran the frozen ISA on the first 512 returns of each accepted ROM, comparing the projected word and cumulative clock at each header. These 9,728 returns consumed 1,195,806 guest clocks after setup. Both long-range models share the fixture metadata, transition definition and price assumptions. The ISA comparison covers a short prefix.
* The records preserve the polynomial as a coefficient bitset, its primary factors as triples of coefficient bitset, exponent and component period, the selected period pair, the price formula and counts. The SHA-256 fields cover compact JSON lists of sorted reference triples (return, price, word) and budget/return pairs in test order. They allow replay comparison.

The largest accepted example, `unt_25paired32`, had 3,612,185,689 core returns per orbit, consuming 543,633,946,192 clocks from its loop head. The two component lengths were 27,559 and 131,071. That gives 158,630 component words plus working arrays and a block-price table. The ratio of trajectory lengths is about 22,771. This is a count of words. Timing and total memory require separate measurements.

## Derivation

Write the forward word transition as a binary linear map A starting from known x. The first linear dependency among x, Ax, ... gives the monic polynomial p of least degree satisfying p(A)x = 0. The nonzero linear seeds here have p(0) = 1. Factor p into pairwise coprime powers of irreducibles over the binary field. For a degree-d factor f, the period of the shift modulo f divides 2^d − 1. Remove prime factors while the corresponding power still equals one. For a power f^e multiply the resulting odd period by the least power of two at least e. Indeed, the odd-power polynomial X^q − 1 has simple roots and squaring doubles each multiplicity. The least common multiple of the component periods is the seed period P. A separate forward check confirms A^P x = x and A^(P/r) x differs from x for every prime r dividing P.

Partition the primary factors into two nonempty sets. Among all partitions minimize the larger period and then the sum of the periods. Write m ≤ n for their periods, so P = lcm(m,n). The polynomial factorization implies a decomposition x = y XOR z where A^m y = y and A^n z = z. Bézout's identity for the two coprime polynomial parts gives existence. The implementation obtains a solution by ordinary binary elimination of these forward equations. Periods m and n may share factors. Linearity then gives the core word at any return by XORing one word from each of the two component trajectories.

For a lagged price, charge the first return using the supplied zero history. At every subsequent return, the two inputs are A x_t and the saved field of x_t. Their linear price masks are pulled back to x_t. Thus the periodic price sequence starts one step later for these models. The records distinguish the first P prices from a full lap of the steady price function. The CPU setup cost remains separate.

The price here is an integer linear combination of parity observations after doubling. For a two-bit masked zero test with bits a,b the identity is

$$
2 [a=b=0] = 2-a-b-(a\mathbin{\mathrm{XOR}}b).
$$

Each linear observation generates component bits u and v, with periods dividing m and n respectively. For a block of m returns starting at j m, let s = j m mod n. The number of set bits in the combined observation is

$$
\sum_{i=0}^{m-1}u_i+\sum_{i=0}^{m-1}v_{(i+s)\bmod n}
-2\sum_{i=0}^{m-1}u_i v_{(i+s)\bmod n}.
$$

The first sum is constant. The second uses a prefix over two copies of v. The third is a cyclic correlation. Multiply reversed u and forward v as coefficient arrays, fold coefficients at distance n and read the coefficient at (m−1+s) mod n. [walk.c](walk.c) uses exact positive integer multiplication with radix 2^32, which exceeds the maximum coefficient m. This prevents carries between coefficients. Signed pricing uses bounded integer arrays. The reference and the component equations use separate code paths.

A table of cumulative block prices in traversal order has n/gcd(m,n) blocks. Count complete price periods and blocks with integer arithmetic. At most one partial block remains. Strictly positive prices allow binary search in cumulative block totals and a direct scan of one block for a guest-clock budget. [kernel.py](kernel.py) evaluates the model. [study.py](study.py) translates the generator metadata, computes checks and writes the records.

For h parity terms and fixed machine width, construction uses component traces of length m+n, h exact integer products of at most 32n bits per operand, and O(h(m+n)) further work after factor selection. Stored arrays use O(h(m+n)) words. A budget lookup requires O(log n + hm) operations after preprocessing. Screening also enumerates partitions of the primary factors. On a single irreducible component this particular construction offers no split. A component period comparable to P may erase the advantage. This study leaves the published three maximal 32-bit recurrence programs outside its useful split domain.
