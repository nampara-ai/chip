# Long-order Observer trial

Run `node lab/long.js KEY` from the Invariant directory with one 32-hex-digit key. [The generator and independent reference](../lab/long.js) export `generate(seed,index)` and `oracle(g,t)` for unwatched relative BigInt deadlines. The command scores eight graphs, prints one JSON record and exits unsuccessfully on any missing credit. The development key is all zeroes.

## Construction

One receiver completes a row every D ticks. The generator reduces a 32-bit draw modulo 100,000,000 and adds 850,000,000 to obtain D. Four sources with empty payloads emit after each completion. Each sends an ADD to the receiver every d pulses with d between 2 and 20. Its row duration gives delivery stride B = D + δ, with 1 ≤ |δ| ≤ 40. Two strides are shorter and two longer than D. Source phases and ages ensure the first two wires deliver to the same digit on the first receiver completion. A shorter stride can also produce an earlier delivery. Half the graphs start the receiver at age zero. The others start close to completion. The remaining wire positions, payloads, additive constants, counters and affine biases vary with the key.

The linear row map A is a shuffled permutation with two cycles and a common multiplier drawn from 3, 5, 11 and 13 modulo sixteen. Each multiplier has order four. A power returns the identity exactly when both cycles return and the multiplier has returned to one. The cycle lengths are odd and coprime.

| Cycle lengths | Width | Order |
| --- | ---: | ---: |
| 3 and 7 | 10 | 84 |
| 5 and 7 | 12 | 140 |
| 3 and 11 | 14 | 132 |
| 5 and 9 | 14 | 180 |

Every digit survives in the invertible row dynamics. Each trial requires a full-rank Observer with four streams, a joint period exceeding 10^18 ticks and a zero reported order. Zero records exhaustion of the compiler's search through 64 powers. This exercises the general weighted summation path. The test computes the joint period independently as the least common multiple of D and all delivery strides. The frozen Residue feedback build contributes a separate acceptance flag and refusal reason.

## Independent impulse calculation

For entering receiver age u the number of completed rows at time t is N = floor((u+t)/D). The reference follows a digit along the permutation and tracks its scalar multiplier for a complete order P. The entering payload receives power N. The row bias receives powers zero through N−1, accumulated by complete groups of P and a remainder. All state counters and ages use direct integer quotients and remainders.

For a first future delivery f and a stride B, delivery k occurs at f+kB starting with k=0. The selector residue from the entering pulse count determines f. This addition sees all rows through its tick, including a simultaneous completion. Its remaining power is N−J(k), where

    J(k) = floor((u+f+kB)/D)
         = k + floor((u+f+kδ)/D).

The reference counts J(k) by residue modulo P. In a window of at most D consecutive indices starting at zero, the second term changes at most |δ| times. At index k put r = (u+f+kδ) mod D with 0 ≤ r < D. For positive δ the current run lasts ceil((D−r)/δ) indices. For negative δ it lasts floor(r/|δ|)+1. Clip each run at the window end. Within a run J increases by one per delivery, so the run contributes an equal count to every residue plus a contiguous remainder.

The identity J(k+D) = J(k)+B turns complete windows into cyclic shifts of one histogram. The shifts repeat after P windows. The algorithm sums those shifts by quotient and remainder, then rotates the last truncated window. Each histogram bin supplies its multiplicity times the ADD value transported by the corresponding permutation power. Reducing multiplicities modulo sixteen preserves the payload. The independent reference uses the declared permutation, integer divisions and residue histograms. Its work per wire is bounded by O(P² + P |δ|) arithmetic operations plus the cost of large integers.

## Scoring

Each graph needs eleven exact complete state and hit comparisons. Six have a native cross-check at zero, around the first receiver completion, at one billion ticks and at the watched completion. Five use 10^18 ticks, a late repetition of the joint batch and its two neighbors, and a 4095-bit deadline. Both selected wires must increment on the late batch. A separate native check shrinks D to 997, adjusts source delays and ages, and advances 3,971,203 ticks to cross multiple complete histogram windows.

The verifier must reject changed order, matrix and stream-count fields. The guard must reject a source counter edit that changes the selector phase. Input and output hashes accompany each completed graph. Full credit requires eight graphs, 88 complete comparisons, 48 native confirmations, eight rescaled native confirmations and 32 rejected mutations. The independent calculation specifically covers these permutation receivers and near-equal strides.
