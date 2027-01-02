# Arithmetic checks

Run `node tests/algebra.js` from the Invariant directory under Node 24. The [fixed suite](../tests/algebra.js) imports four functions from [floors.js](../web/floors.js). It uses deterministic integer inputs and requires no native worker. A successful run prints one JSON record. Every comparison uses an independent expected value.

## Scalar and weighted sums

For positive integers a and m, let k(i) = max(0, floor((ai + b)/m)). The scalar result is the sum of k(i) for 0 ≤ i < n, reduced modulo sixteen. The weighted result starts with x = 0 and applies x ← Ax + v k(i) in increasing order, with every coordinate reduced modulo sixteen.

The scalar loop exhausts 1 ≤ m,a ≤ 16, −32 ≤ b ≤ 32 and 0 ≤ n ≤ 33. The weighted loop uses five fixed matrices, 1 ≤ m ≤ 7, 1 ≤ a ≤ 8, −9 ≤ b ≤ 9 and seven lengths from zero through 31. Both loops evaluate literal terms. Additional cases cover long Euclidean recursions using consecutive Fibonacci numbers, large quotients, exact thresholds and their two neighbors.

For longer scalar checks, write i = r + jm with 0 ≤ r < m. The terms for one residue r are a clipped arithmetic progression with initial value floor((ar+b)/m) and increment a. The reference locates its first positive term and sums the remaining progression by multiplying its length by the mean of the first and last terms. It tests lengths around 32m and parameters on both sides of the small-integer implementation limits.

For longer weighted checks, the reference stores the literal vector, running scalar sum and (ai+b) mod 16m once ai+b is nonnegative. This residue fixes the current coefficient modulo sixteen and the next residue. A repeated triple therefore repeats all future updates. The reference skips whole returns and executes the residual steps. Another family puts the first nonnegative numerator at index 2^8192 + 2^4095 + 809 and checks 35 adjacent endpoints. These tests exercise the internal arithmetic directly. The public machine time limit remains 2^4096 − 1.

## Matrix powers and projections

For each of the 65,536 two-by-two matrices with entries from zero through fifteen, the reference multiplies from the identity until a full matrix repeats. Write h for the first index of the repeated matrix and p for the distance to its next occurrence. The first multiple of p at least h selects the eventual idempotent. Its square has an exponent in the same orbit position. The determinant and entry parities determine its binary rank. The suite compares both fields from `stable`, then uses the enumerated orbit to check `power` at an 8,193-bit exponent for each matrix.

The suite also reads the full binary expansion of each exponent from left to right, squaring the accumulator and multiplying by the original matrix for each set bit. This reference uses its own matrix product and omits exponent reduction. The eight matrices include singular and non-diagonal examples, a width-sixteen shift with a factor of two on wraparound, and dense inputs of dimensions sixteen and eighteen. The nine exponents per matrix cover zero, one, the three values around 4d for dimension d, both sides of the 32-bit cutoff, 2^4096 − 1 and an 8,193-bit value.

## Expected counts

| Comparison | Total | Length above 2^32 − 1 |
| --- | ---: | ---: |
| Scalar sum | 603,456 | 128 |
| Weighted sum | 37,850 | 306 |
| Stable projection and binary rank | 65,536 | n/a |
| Matrix power from enumerated orbit | 65,536 | 65,536 |
| Matrix power from unreduced exponent | 72 | 24 |

The exhaustive two-by-two enumeration gives 16,384 rank-zero, 24,576 rank-one and 24,576 rank-two projections. The largest observed lead is eight and the largest period is 24. The tests sample higher dimensions.
