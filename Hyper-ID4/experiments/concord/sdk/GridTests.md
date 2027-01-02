# Ordered grid tests

Run `node lab/grid.js KEY` in Concord. Use 32 lowercase hexadecimal digits and reserve the all-zero key for development. Fix the driver and compiler before selecting the blind key. The [driver](../lab/grid.js) evaluates 24 indexed cases and writes deterministic JSON. It records refused cases in full and aborts on any failed comparison. The [price driver](../lab/price.js) handles timing separately.

Each draw uses the first big-endian unsigned 32 bits of SHA-256 on the UTF-8 string `grid|KEY|index|serial`, reduced modulo the requested range. Each index starts at serial zero. These choices have a small modulo bias. Digests use the generated JSON field order and decimal BigInts suffixed by n. The input digest binds each physical program, initial state and hidden partition. The answer digest also includes the scaled companion and an order reversal.

## Networks

One or two nonlinear components each have one or two shuffled physical digits. Each pair has odd cross-coefficients, and the diagonal and bias are arbitrary. One to three additional digits integrate affine combinations of every component at each receiver completion. Each integrator has its own unit diagonal and sends no data back into a component. Every source and the receiver have a single emitting row. The receiver delay D starts between 30,000,000 and 159,999,999 inclusive. Increase it to the first value coprime to the chosen absolute drift. Source delay B differs from D by one through five ticks in either direction.

Each component receives three independent streams in declaration order. The first two operations in its bundle are an odd addition and an XOR with 1 or 9, in a sampled order, targeting the same digit. One runs every source pulse and the other runs every second through fifth pulse. Both start at the first pulse. The third arrives at a positive offset modulo its own divisor, targeting the final digit with a different XOR or, for some singletons, SET. The two nonunit selector divisors exchange roles between components. Their least common multiple P is 4, 6, 10 or 12. The initialization uses common source age, independent large pulse counts and matching selector phases.

Reversing the first two wires must change their destination by exactly two modulo sixteen in one direction. XOR with one changes an even input by one and an odd input by negative one. XOR with nine adds eight modulo sixteen to this result. Odd addition exchanges the two parities. Reversing the order therefore exchanges the signs of the same unit change. Every other state field must agree at that arrival because the third wire starts later, the row comes first, and other bundles use different digits.

## Reference construction

The reference sees the generated partition. For each component it uses every possible full-precision state, 16 or 256 entries, and records sums of the digit values entering receiver rows. After n rows an integrator with bias c and coefficients a has value

$$
z_n=z_0+nc+\sum_i a_i\sum_{r=1}^n x_{i,r}^{\rm in} \pmod {16}.
$$

The sums suffice by linearity. Receiver updates always precede coincident deliveries. A table entry packs the next component state in the low byte and each accumulated residue in a separate byte. Adding corresponding residues produces at most thirty, so masking each sum modulo sixteen prevents interference. To append two tables, look up the second at the first ending state and add the two recorded sums.

Let f denote time to first source pulse, v the receiver age and $a=v+f$. Write $\delta=B-D$. The count of completed receiver rows through source pulse j, numbering from zero, is

$$
u_j=\left\lfloor\frac{a+jB}{D}\right\rfloor
=j+\left\lfloor\frac{a+j\delta}{D}\right\rfloor.
$$

The code handles pulse zero separately. For $N=PD$, advancing j by N advances the rank by PB and restores all selector phases. The gaps and ordered bundles at pulses 1 through N consequently repeat. This period suffices for the reference even when a shorter period exists.

Put $q=\lfloor a/D\rfloor$. Inside these N steps, most gaps contain one receiver row. The exceptions occur at the following indices for k from 1 through $P|\delta|$.

$$
j_k=\begin{cases}
\left\lceil ((q+k)D-a)/\delta\right\rceil & \delta>0, \\
1+\left\lfloor (a-(q-k+1)D)/|\delta|\right\rfloor & \delta<0.
\end{cases}
$$

For positive drift each index is the first reaching the next multiple of D. For negative drift it is the first strictly below the previous multiple. Since the drift magnitude is less than D, the gap at each exception contains exactly two rows for positive drift and zero for negative drift. This gives at most sixty exceptional steps. The numerators in this computation are below $2^{34}$ in magnitude. Division by at most five leaves nonintegral quotients at least one fifth from integer boundaries. Remaining table indices and finite lengths also lie in the exact binary64 integer range.

The driver tabulates the one-row step at every phase and squares these tables with phase offsets to handle the ordinary runs. Exceptional steps use separate zero-row or two-row tables. Given the state immediately after the first source pulse, this procedure computes one N-step transition and its digit sums. At period boundaries the finite component state repeats within 256 transitions. Each further traversal of the same cycle has the same effect on the sums. For a cycle of length m beginning at h, the state after $h+km+r$ periods equals the state after $h+r$ periods. Its accumulated sums equal the sums there plus k copies of the difference between the sums at $h+m$ and h. All sums use exact residues. The driver evaluates any remaining partial period and trailing rows directly from the tables. Unbounded times and repetition counts use BigInts.

Each clock advances by integer quotient and remainder of elapsed time plus its own age by its delay. Each row emits. Wire counts increase by the difference of the final and initial integer quotients of phase plus pulse count by selector divisor. A watch shortens the request to the first firing of the observed machine, including its entire simultaneous batch.

## Coverage and controls

Each admitted law answers 22 queries. The deadlines include the initial instant, bounded requests, the first tie and neighboring ticks, a quintillion ticks, a 3073-bit duration and the maximum legal absolute time. Three deadlines straddle a common phase return after $2^{637}+17$ blocks of N steps. A separate integer bisection finds the first anomalous gap. Four queries probe the preceding source pulse and both sides of the anomalous pulse including its arrival. Source and receiver watches run immediately before, at and long after the first firing.

Concord runs the reconstructed proof and the automatic session on these same queries. A split check starts again one tick after the first source pulse and continues to the deep deadline. Each word must report the calculated first time, grid spacing, phase count and least common multiple of P and D. Coprimality of B and D makes D grid steps the receiver alignment period. The driver perturbs each of the four fields independently and requires rejection. Further controls change the entering selector phase and the executable wire order. Reconstruction uses the compiler builder. The separate arithmetic reference and bounded native checks provide independent evidence.

Frozen Invariant native execution must skip zero ticks on the bounded comparisons, the first reversed delivery, and one scaled companion per graph. The companion substitutes D equal to 61 with the same signed drift and recomputed valid ages. Each runs 4,100,039 ticks, covering at least eighty complete N-step blocks. All 24 primary draws stay in the admission denominator.
