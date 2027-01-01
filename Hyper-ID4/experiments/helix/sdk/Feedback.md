# Compiling timed feedback

The [compiler](../web/feedback.js) targets closed networks of Mosaic timed machines. A row waits a positive number of ticks, transforms its own vector of digits affinely over the ring of integers modulo sixteen, changes row and may emit a pulse. Every wire has a source, divisor, phase, destination and constant command. Commands can jump to a row, set a digit, add to it or XOR it. A jump starts a fresh timer. Overlapping writes are legal. See the [parent machine](../../mosaic/sdk/Machine.md) and [Strata observation contract](../../strata/sdk/Hierarchy.md).

An interval ends at the deadline or the first strictly later watched mark, including its entire batch of simultaneous commands. A query asks for the absolute time, rows, ages, all payloads, round and pulse totals, every wire total, ID4 charges and the hit record. Timed machines preserve the caller's existing ID4 charges. Programs with sorter cells use the original Strata paths. An external intervention begins a new interval.

## 1. Reduce the schedule to a finite machine

Partition the graph into weakly connected components using every declared link. Treat each component independently. Different components can have incommensurate schedules over a short observation window. Their combined least common multiple is unnecessary here.

At each occupied tick remember each row index, remaining time and the source pulse residue for each outgoing divisor. The initial remaining time is row delay minus initial age. The next occupied time is determined by the least positive remaining time. Advance all due rows on that tick, collect their pulse marks, increment the associated residues and execute qualifying commands in declaration order. A command qualifies when the new source pulse total plus phase is divisible by the divisor. A jump updates the row and future timer after the current row's pulse has already been sampled. Constant digit writes cannot affect timing.

Therefore equal control records have equal next gaps, row completions, ordered wire lists and next records. Induction proves recurrence of the complete future schedule. Let B be the first matched boundary and P the positive tick distance to its second appearance. Every record in the interval (B,B+P] repeats, translated in time. This implication also holds when the two payloads differ. Empty ticks increment the ages of all machines. Repeating an end row while ignoring a timer or selector residue would be insufficient.

[Discovery](../web/clock.js) uses absolute due times relative to entry, reduced phases, and complete delimited keys. A separate pass uses ages and unreduced BigInt totals for wire selection. It checks that each positive gap reaches a due row, that every completed row and wire matches the ordered claim, and that control closes exactly. It records the resulting changes per node. This pass also checks the absent-event gaps. An idempotent write or jump still counts as a delivery.

For a requested stop T compute n=0 and U=T if T≤B. Otherwise use

$$
n=\lfloor(T-B)/P\rfloor,\qquad U=T-nP.
$$

A binary search over a node's changes finds its control position, rounds and pulses through U. The terminal age is U minus the last row start. Its initial start can be negative. Repetition adds n times the increments over one complete lap. For a link of divisor d and phase h and source pulse totals a and b at the start and stop, the delivery increment is

$$
\lfloor(b+h)/d\rfloor-\lfloor(a+h)/d\rfloor .
$$

This counts exactly the selected multiples in the shifted interval. For a watch, the first pulse in the stored prefix and one period is the first future hit. Absence proves perpetual silence under the guard. Every island uses the same stop. Completing all selected deliveries through that tick preserves the post-batch observation.

## 2. Remove the payload from the clock problem

In the checked trace every payload has a prefix, an ordered lap function F and an ordered partial lap ending at U. Each operation reads only the local payload. Even when one timer repeatedly restarts another, the payload map for a fixed schedule factors over machines. A node can therefore have its own representation and period. [fiber.js](../web/fiber.js) picks a representation for the operations actually occurring in its lap.

For an affine lap, composition of x ↦ Ax+b followed by y ↦ Cy+d gives CAx+Cb+d. Row updates, additions and assignments have this form, including singular matrices. A digit XOR qualifies as affine exactly when its sixteen table entries lie on the line determined by entries zero and one. The compiler extracts the lap matrix from zero and the unit vectors. A second implementation executes the ordered operations at a translated origin and the corresponding translated basis. Subtraction recovers each column over this ring. The assumption of affinity comes from the primitive laws. Basis samples alone would supply insufficient evidence for arbitrary code.

For w digits the image of a lap shrinks at most 4w times. Each image is a coset of a subgroup of a group of order 2 raised to 4w. A strict inclusion at least halves its cardinality. Once images agree, the function permutes the stable image. See [the complete argument and sharp example](../../strata/review/Anchors.md).

## 3. A nonlinear XOR can still carry a linear difference

For an arbitrary constant b write a digit x=u+4v and b=l+4h with u,v,l,h in 0 through 3. The low result is u XOR l. The high result is v XOR h. On two-bit words, XOR by h is exactly

$$
v\mathbin{\mathrm{xor}}h = h+(-1)^{h\bmod 2}v \pmod4.
$$

This follows by enumerating the four masks. Thus changing the high part by any z leaves the low result unchanged and changes the high result by a fixed signed multiple of z. Equivalently, the modulo-sixteen output difference on changing x by 4z is independent of x. The proof checker exhausts the sixteen possible digits for a change of four. Repeating that change gives all differences in the same residue class.

Affine primitives send a difference of 4z to 4Az. Composing the difference laws in the actual order proves for the entire lap

$$
F(x+4z)=F(x)+4Dz \pmod {16}
$$

for a fixed matrix D over integers modulo four. In particular the low two bits per coordinate form a closed machine. To identify D, evaluate F at zero and at four times each unit vector. Subtract in the ring, choose the representative from zero through fifteen, and divide by four. The result is determined modulo four. Another evaluation checks every high column from a translated origin. The compiler can use any integer representatives for D since the vectors it multiplies are divisible by four.

This yields a direct evaluator. Let q be the coordinatewise residue of the actual post-prefix entry modulo four, and record y_j=F^j(q) using full digit arithmetic. Find the first duplicate **low** vector, at indices a and a+p. The one-step law implies, for any entry x in the same class,

$$
F^j(x)=y_j + D^j(x-q) \pmod {16}.
$$

Here powers of D act on differences already divisible by four. At the repeated low class define

$$
G(z)=D^p z + y_{a+p} - D^p y_a .
$$

For z congruent to y_a modulo four, G agrees with p applications of F. The image remains in that class. This justifies powering G even when another entry would have a different sequence of low classes. If n=a+kp+r with 0≤r<p, apply the displayed difference formula at a, then apply G to the power k, then use y_{a+r} plus the remaining difference transported by D to the power r. For n<a the first formula suffices. Finish with the exact partial lap. This construction enumerates one orbit of low classes per affected node. It never forms their Cartesian product.

On the repeated class the high coordinates are an affine system modulo four. Its images stabilize by 2w applications of G by the same coset argument. The dynamic payload therefore lies on a periodic orbit by lap a+2wp. For affine laps use 4w. A lap with no payload operations needs zero. The maximum over local entry ticks B plus P times these local lap bounds gives the reported transient in ticks for the entire network. The eventual joint period can be very large. This argument concerns dynamic state. Absolute time and cumulative totals continue increasing.

## 4. Exact reduction of large exponents

For small exponents the code uses ordinary repeated squaring. For larger inputs it first reduces the exponent. Here is a sufficient period for the powers of an arbitrary augmented d by d integer matrix M modulo sixteen. Set

$$
E=2^{\lceil\log_2 d\rceil}\operatorname{lcm}_{1\leq j\leq d}(2^j-1).
$$

Modulo two, every nonzero root of the characteristic polynomial has degree j≤d over the two-element field and multiplicative order dividing 2 raised to j minus one. The power of two in E gives each of these roots multiplicity at least d in X^E−1 by repeated squaring in characteristic two. The polynomial X^d covers the zero roots. Cayley-Hamilton therefore makes every entry of M^d(M^E−I) even. The fourth power is zero modulo sixteen. In the binomial expansion of M^(32E)−I in powers of M^E−I, coefficients for powers one through three are 32, 496 and 4,960, all divisible by sixteen. Multiplying the higher terms by M^(4d) annihilates them by the fourth-power result. Consequently 32E is a valid eventual period.

On an already periodic trajectory any eventual period works immediately. Translate both compared times forward by sufficiently many copies of its own positive period to reach the range of that identity. For an affine map of w digits represented with d=w+1, use the 4w starting index. For G on its proved high class use 2w. For D acting on the full modulo-sixteen space use 4w. The code starts its least common multiple with the entire power of two, including the factor 32. Every 2^j−1 is odd. All reductions preserve counter increments separately.

## 5. Scope and checks

The entry guard requires row, age and each pulse selector residue. For nonlinear laps it also binds the originating machine's low digits. The same low entry gives the same post-prefix low digits by compatibility of every primitive. High digits, whole selector multiples, prior counts and absolute dates may change. The runner validates the snapshot and requested time before using a matching proof. A guard miss delegates to frozen Strata. A caller may also build again from the edited origin.

Detached import reconstructs the bounded trace, rechecks the lap and compares the complete certificate with its own result. Trusted parts include the declaration schema, arithmetic runtime, base instruction semantics and the checker code itself. The independent [campaign](Campaign.md) and [test code](../tests/fiber.js) exercise other evaluation procedures. These are mathematical proofs and executable checks under explicit assumptions. The JavaScript runtime and compiler implementation have no machine-checked end-to-end proof.

Default bounds are 32,768 occupied batches across islands, 131,072 visited low vectors, 4,000,000 units for stored control keys and 48,000,000 estimated arithmetic units for verification and lifting. The key allowance charges two fields per node and one per wire per boundary. All jumps in event discovery are at most one billion ticks, so discovery times stay below the safe integer ceiling. Width is at most sixteen and base-four keys fit in 32 bits. The runtime stores actual times, totals and exponent arithmetic as BigInts. A long joint control orbit or expensive low orbit may trigger a bounded refusal. Prefix and partial lap application can require work proportional to the number of local operations in a stored lap. Compilation and repeated squaring also have finite costs.
