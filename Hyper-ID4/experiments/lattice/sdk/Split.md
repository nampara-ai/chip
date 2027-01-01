# Recursive compilation of nonlinear laps

[split.js](../web/split.js) receives the exact ordered payload operations for one repeating local schedule and the digit vector at local lap entry. The caller handles any prefix, incomplete lap, counters and watches. A full lap acts on w digits in the ring of integers modulo 16. At most 16 digits are supported. The allowed operations are an affine matrix row update, a constant assignment, addition of a constant and XOR by a constant. All coordinates of a matrix update read the old vector. The schedule must be independent of these digits.

Two results address different costs. The first bounds the start of periodic behavior for every supported lap. The second evaluates the payload from periodic observations, which can have much shorter periods than the whole machine.

## 1. A sharp bound from binary rank

Number the four bit planes 0 through 3, starting at the least significant bit. Let K be the product in execution order of the following binary linear maps.

* A matrix update contributes its linear part reduced modulo two.
* An assignment contributes the identity with the assigned row zeroed.
* A constant addition or XOR contributes the identity.

For each plane k, a lap F satisfies

$$
F(x+2^k z) = F(x)+2^k Kz \pmod {2^{k+1}}.
$$

Take z binary. For an affine update, reducing the difference leaves the stated parity matrix. Adding a multiple of the modulus to any input preserves the result modulo that modulus. For XOR, the perturbation toggles exactly the selected bits at plane k in this quotient. The same toggles survive XOR by a fixed mask. These identities compose, proving the formula even with carries, singular maps and repeated writes.

Consequently the update of plane k takes the form

$$
b'_k = K b_k \oplus f_k(b_0,\ldots,b_{k-1}).
$$

The lower planes determine the additive term. The coefficient of the current plane is identical on all four planes.

Define d as the least nonnegative j with equal ranks of K raised to powers j and j+1. The image spaces descend by inclusion. Equal dimension gives equality, after which K maps the stable image V bijectively onto itself. Thus d is at most w. In particular, invertible K gives d equal to zero.

### Periodic forcing lemma

Let a vector follow the recurrence

$$
y_{t+1}=K y_t \oplus c_t
$$

with the inputs repeating from time a with any positive period p. At t = a + d, the difference between y at t+p and t is

$$
K^d(y_{a+p}\oplus y_a)\in V
$$

because all d pairs of intervening inputs cancel. The transformation over the next p steps is affine with linear part K raised to power p. It sends the coset of V containing y at t onto itself. Its linear part permutes V, so the transformation permutes that finite coset. Some positive number of p-step applications therefore returns y to its state at t. Repetition of the inputs then establishes periodicity at every intervening step.

Plane zero has constant forcing. It becomes periodic by d laps. If the lower planes together repeat by time a, their common period supplies the next forcing period. The lemma makes the joint system through the new plane periodic by a + d, with some multiple of that lower period. Induction yields

$$
\boxed{\text{payload transient}\ \leq 4d\leq 4w.}
$$

The bound measures laps, regardless of the forcing periods. Absolute time, pulse counts and other accumulated totals are accounted for separately. A local clock with prefix B and positive duration P per lap reaches its payload bound by tick B + 4dP relative to entry. Taking the maximum of such bounds works across finitely many receivers, since their dynamic periods admit a common multiple. This argument supplies no requirement to construct that multiple.

### Sharpness and verification

Take d digits. Shift entries toward index zero, replacing the last entry with twice the previous first digit. The parity matrix has stabilization index d. After d applications every digit has doubled. A one in the last digit becomes eight in the first at step 4d−1, followed by permanent zero. Conjugate this shift by the involution that XORs the first digit with one. Conjugation preserves the first periodic step. This gives a nonlinear lap attaining 4d. Additional untouched digits preserve d.

The standalone depth function composes the parity maps from operations. The compiler reads K from the parity of the full affine coefficient below or from the [Helix difference matrix](../../helix/sdk/Feedback.md) at a whole-state leaf. For that matrix, the change by four in a coordinate, divided by four and reduced modulo two, is precisely the plane-two identity above. Identity leaves use depth zero. Packed row elimination checks each successive rank, with at most w strict drops. The effect certificate records depth d and settle 4d.

## 2. Recursive law for a sequence of instructions

Write q for x reduced componentwise modulo four. A block carries three objects.

1. An affine quotient map U over integers modulo four.
2. A base affine map x ↦ Ax + c over integers modulo sixteen.
3. A finite list of affine scalar observations r on q, each with a four-entry table h of vectors modulo sixteen.

The exact represented function is

$$
q'=U(q),\qquad F(x)=Ax+c+\sum_j h_j(r_j(q)).
$$

Ordinary affine operations use their own maps and an empty list. For XOR by mask b, write a digit as u + 4v with u,v between zero and three. On two bits XOR by k is the map z ↦ k + (−1) raised to the parity of k times z, modulo four. Checking the four masks proves this identity. Thus the low digit evolves affinely. Set s to +1 when bit two of b is clear and −1 otherwise. The high pair changes by a signed multiple of its variation, so

$$
x\mathbin{\mathrm{xor}} b
= sx+b+g_b(x\bmod4)\pmod {16},\qquad
g_b(u)=(u\mathbin{\mathrm{xor}}b)-b-su.
$$

The leaf checks both identities for all sixteen digit inputs. Its table inserts this correction into the affected coordinate.

For blocks L followed by R, the quotient is the composition of their quotient maps. Their combined base is

$$
A_R A_L x + A_R c_L + c_R .
$$

Each earlier table vector passes through the linear part of the later base. Each later observation row passes backward through the earlier quotient map. Substitution into the two block identities proves these are all the required corrections. The compiler recursively halves the operation list, combines these summaries, adds tables with equal observation rows and discards zero contributions. This law permits dense high-digit coupling and overlapping low-digit dependencies. It needs no specified partition into physical register groups. A final direct evaluation on translated inputs checks the implementation. The composition identity supplies the general proof.

## 3. Finding independent periods

Represent the quotient map by its homogeneous matrix M of dimension w+1 modulo four. Each observable produces the scalar sequence

$$
u_t=r M^t (q_0,1)^T.
$$

The Cayley-Hamilton identity over this commutative ring supplies a monic recurrence of order w+1. It follows, for example, by reducing the integer identity for any integer lift of M modulo four. Equal windows of w+1 consecutive scalar outputs imply equal future outputs by induction. Shorter guesses can alias distinct futures.

The compiler keeps an exact base-four rolling key. At width sixteen the key uses 34 bits, within the exact integer range of a JavaScript Number. It searches each observation separately for a repeated window, recording its lead a and period p. Each search advances the quotient from its own initial copy. The cost of these searches depends on the sum of explored window counts. Several observations can share inputs or even the same period. The argument uses linear superposition and needs no statistical independence.

There is a useful early decision. Stack the first w observation rows on the variable coordinates modulo two. Full rank implies an odd determinant, giving an inverse modulo four. The constant coordinates cancel when comparing two windows. Thus any repeated window for this observation already determines a return of the entire low state. If the combined estimated processing of these full-rank observations costs at least as much per visit as the original loop, the compiler chooses the Helix whole-state leaf. This avoids a measured resource regression on a 16-digit development case.

## 4. Summing the responses exactly

Advance the base recurrence from x by ordinary affine powering. For each observation compute an independent response from zero,

$$
z_{t+1}=A z_t+h(u_t).
$$

Induction shows that adding all these responses to the base trajectory gives the original lap trajectory. The low observations are evaluated on the actual quotient trajectory from q at entry. Individual responses need no further evaluation of the nonlinear code.

Store the response through a+p. Once the forcing repeats, one full period acts on an arbitrary response y by

$$
J(y)=A^p y + z_{a+p}-A^p z_a.
$$

For n = a + kp + r and 0 ≤ r < p, return

$$
z_{a+r}+A^r\big(J^k(z_a)-z_a\big).
$$

Before a, use the stored prefix. This follows from applying k entire periods and transporting the difference from the stored starting value through the final r linear steps. The large exponent implementation inherits the [Helix proof of affine exponent reduction](../../helix/sdk/Feedback.md). Each base and response uses its own valid powering threshold. The global transient claim alone would be insufficient to reduce these exponents.

## 5. Guards, resources and tests

The observation trace is specific to the low entry vector. The outer runner binds initial low residues along with the timing guard. Every primitive preserves congruence modulo four, so a compatible initial edit also preserves the post-prefix low vector. The split evaluator checks this vector again. Changed high digits enter the base transformation directly.

The work budget prices recursive matrix and table combinations, verification probes, observability checks, and each pair of quotient and response updates. Each new projected window consumes one lift. Affine and small bounded cases can use the whole-state leaf. When its worst-case cost and all 4 raised to w candidate low states fit, the compiler reserves those resources during the split attempt. Unused allowance returns to the caller. A bounded refusal can trigger the reserved leaf. Exhausted unreserved attempts decline. Work units estimate algorithmic effort. Rank checks, allocation, guards and powering also cost physical time. Dense single observations or many long periods can consume the whole budget.

Run `node tests/split.js` from Lattice. [The tests](../tests/split.js) compare literal finite orbits, upper-digit edits and large exponents, include a delayed hidden observation and a full-rank 131,070-state low trajectory, and check every binary three-by-three matrix by direct image enumeration. Thirty-one singular examples test sharpness at every supported nonzero depth, with and without an invertible complement where space permits. A three-block test finds periods 14, 30 and 62 in 106 visits under a 300-lift cap. The same cap declines whole-state enumeration. This is a comparison of discovery budgets. Physical speed requires a separate measurement.
