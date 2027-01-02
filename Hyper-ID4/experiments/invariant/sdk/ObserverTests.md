# Moving observations

Run `node lab/observers.js "$seed"` in the Invariant directory with Node 24 and the native worker built. Use 32 lowercase hexadecimal digits. Reserve 32 zeroes for development. Retain all 18 records on the evaluation key. The [driver](../lab/observers.js) draws the first unsigned big-endian 32 bits of SHA-256 of the compact JSON array containing `invariant-observers-v1`, seed, graph index and draw index. Both indices start at zero. Each draw reduces modulo its range.

The experiment tests complete states and first watched pulses on constructed networks. The compiler receives the physical rows, wires and entering state. The reference uses the change of coordinates and rotating frame saved by the generator.

## Graphs and simultaneous events

Each even index uses four machines. Each odd index uses five. Every source sends one wire to every destination including itself. Each machine has a shuffled cycle of four to six rows with unequal delays. Two or three rows emit, including the last in cycle order. The period \(P_i\) is a distinct prime between 17 and 37. The \(e_i\) emissions per lap feed a selector of stride \(D_i\), either a distinct prime \(p_i\) between 43 and 73 or \(e_i p_i\).

Choose \(H\) between 6000 and 11999. Each machine starts at offset \(-H\) modulo its period with a large pulse count. Set the wire phase to the additive inverse of its source pulse count at H modulo the stride. Every row cycle therefore finishes and every wire delivers at H. The clock and selector return period is

\[
L=\prod_i P_i p_i .
\]

Each row and age return takes whole laps. A selector return requires a lap count divisible by \(D_i/\gcd(e_i,D_i)=p_i\). All factors are pairwise coprime. The second designated tie is \(T=H+L(b+u)\), with \(0\le u<65536\). For graph \(i<15\), \(b=2^{256+101i}\). For the last three graphs, \(b=1+\lfloor 2^{4095}/L\rfloor\).

## Physical machine construction

Use the integers modulo 16. Graphs 0 through 5 have k = 2 persistent coordinates. Graphs 6 through 11 have k = 3. Graphs 12 through 17 alternate k = 2 and k = 3 by node. Each machine has d = 2, 3 or 4 additional coordinates. Its physical width is k + d.

At each row q an invertible chart \(F_q\) takes physical digits x to \((y,z)\) of dimensions k and d. The first k rows start with an identity block. The next two columns have multiples of eight and four respectively, each with a nonzero prescribed entry. The remaining entries are random. Begin the bottom d rows with the last d identity rows. Apply invertible row additions among the top rows and into the bottom rows, then one common physical column permutation at all phases. The generator checks each inverse by multiplication. The distinguished XOR targets are the two scaled columns. The first identity column after transformation has an odd entry among its first k components.

Write \(A=5C^8\). For k = 2 and 3 the respective matrices C are

\[
\begin{pmatrix}0&15\\1&15\end{pmatrix},
\qquad
\begin{pmatrix}0&0&1\\1&0&1\\0&1&0\end{pmatrix}.
\]

The generator multiplies A until it returns to identity and checks that the first return has order m equal to 12 or 28. Choose exponents \(a_q\) summing to one modulo m over a lap. With successor r the physical row applies

\[
x' = F_r^{-1}\left(
\begin{pmatrix} A^{a_q} & 0 \\ V_q & B_q\end{pmatrix}
F_q x + h_q \right).
\]

The bias \(h_q\) and coupling \(V_q\) vary by row. Modulo two, \(B_q\) is the identity except at one designated row whose matrix has ones on the superdiagonal and zero elsewhere. Independent even lifts fill out the entries.

Each receiver gets an odd XOR and an odd ADD on the column scaled by eight, XOR by twice an odd number on the column scaled by four, and an odd ADD on the transformed identity column. A fifth input adds on the column scaled by four. Wire order and source assignments vary. Every write of h on column j adds h times the top of that column of the active chart to y. For XOR the physical increment on v is \(h-2(v\mathbin{\&}h)\). The column scale annihilates the second term for each permitted mask. This holds after every earlier write in the same batch. All persistent differences therefore propagate by an invertible matrix.

## Independent reference

Use local tick u measured from the origin of the entering cycle. Let E(u) be the number of complete laps plus the sum of row exponents already completed in the residual lap. Track \(A^{-E(u)}y(u)\). A row contributes its top bias multiplied by \(A^{-E(u)}\) at completion. Every selected wire contributes its projected increment times the same matrix, using the post-row chart. Initialize this sum from the actual entering observation and rotate back by \(A^{E(u)}\) at the endpoint.

Each bias recurs once per receiver lap. For one source emission slot, let j be its one-based pulse ordinal in the first period after entry, c the entering pulse count and f the wire phase. Selected occurrences solve

\[
c+f+j+n e\equiv0\pmod D .
\]

Scan \(0\le n<D/\gcd(e,D)\) for a solution. An occupied slot gives one progression of step \(s=P_{source}D/\gcd(e,D)\). The rotating receiver contribution repeats after \(mP/\gcd(mP,s)\) samples. Count all occurrences through the deadline by integer division. Add the complete cycle sum times the cycle quotient modulo sixteen, then the remaining prefix. This calculation visits each source slot separately.

For two histories with equal y and a physical difference divisible by \(2^j\), divide their difference by \(2^j\) and reduce modulo two. Shared ADD and XOR commands preserve this binary vector. At every row the hidden top difference vanishes, so the bottom difference evolves by the binary reduction of \(B_q\). In d whole laps the d shifts kill this difference. The invertible chart then gives agreement modulo \(2^{j+1}\) in physical coordinates. The argument applies from any entering age. Four repetitions establish exact equality.

Set \(W=\max_i 4d_i P_i\). Cap the deadline at the first watched emission if present. At the cut W ticks before that stop, use the rotating sum for y, zero for z and the inverse chart to construct a physical representative. For stops through W use the entered state. Locate each row and age by division by its period, adding the complete and partial lap rounds and pulses relative to the entering offset. For entering and cut pulse totals c and b, add \(\lfloor(b+f)/D\rfloor-\lfloor(c+f)/D\rfloor\) to the wire count. Replay the remaining ticks with simultaneous physical rows followed by selected commands in declaration order. Check the resulting observation and control fields against their independent endpoint calculations.

## Queries and scoring

Each initial law gets fifteen queries.

1. Zero, W minus one, W, W plus one, H minus one, H, H plus one, and H plus a draw between 150 and 650.
2. A watch ending one tick before the first pulse and the same watch with deadline H.
3. \(10^{18}\), T minus one, T, T plus one, and the duration reaching absolute time \(2^{4096}-1\).

Check that every wire count increases by one at H and T. Compare native execution on the first ten queries, at H after flipping the low bit of the transformed identity digit of node zero, and on a one-tick watch from the reference predecessor of T. The watch must include the entire joint batch. Two further native comparisons change the first wire value by XOR with eight and reverse the declaration order, each starting from that predecessor. The first edit must change the result. Reversal changes every shared odd target by two modulo four because an odd XOR acts as a reflection modulo four and the addition is odd.

Run frozen Residue and Invariant under their default feedback grants on the original input. For each accepted build, reconstruct the proof, check both guards and compare every answer from the reconstructed law. For each Observer proof check rank k, order m, depth d and the sequence of residual dimensions from d down to zero. Count feedback routes with zero cuts. Require a null proof on refusal. The Invariant law also owes the edited payload at H and \(10^{18}\), including a lasting digit difference. Both guards must reject an incremented pulse counter. Verification must reject a changed receiver period, an altered projection in the first Observer receiver and the original proof on the changed program. Rebuild at the predecessor of T and check the one-tick watch and a further \(10^{18}\) ticks.

A graph earns one point for a complete Invariant pass including the restart and all edits. Keep refusals and delegations in the denominators. The primary totals are 270 original queries per implementation including 90 wide queries, 36 Invariant restart queries, 216 native comparisons plus 36 native mutation comparisons. Unexpected exceptions or mismatches set a failing exit status. The single JSON line records per-graph charges, outcomes and SHA-256 digests of compact JSON with sorted object keys. BigInts encode as two-element arrays containing decimal text and the string `n`. The aggregate input digest binds the ordered input digests and the output digest binds the ordered records. Timing stays outside both digests.
