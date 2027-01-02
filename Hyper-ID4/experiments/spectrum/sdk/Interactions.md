# Nonlinear interactions between pulse streams

## Claim

Fix a validated controller trajectory, any entering payload and the list of m incoming payload wires. The [analysis](../web/interactions.js) can certify that particular subsets of wires have identically zero mixed effects for **every** tick prefix and every incoming payload. This permits exact evaluation by combining smaller executable programs. Even a single strongly connected influence graph can satisfy the criterion. All coefficients and payload calculations below live in R = Z/16Z.

The hypothesis about control is essential. The Mosaic machine rows decide delays, emissions and next states independently of the payload. All control wires remain present in every evaluation. Thus removing any subset of the payload commands leaves the same row sequence, clocks, order within a tick, wire phases and watch positions. A single variable labels every occurrence of one wire over the entire trajectory.

## Boolean interpolation over a ring

Introduce m switches θᵢ ∈ {0,1}. At each prefix let X(S) be the payload when precisely the wires in S are enabled. The unique expansion is

    X(θ) = Σ_U x_U θ_U,     θ_U = ∏_{i∈U} θᵢ
    x_U  = Σ_{S⊆U} (−1)^(|U|−|S|) X(S).

To prove it, evaluate the first line on each indicator of S. This gives a triangular system with unit diagonal, solved by subtracting all proper subsets. Substitution of the second line leaves coefficient (1−1)^k for a difference of k elements. This also proves validity over R, including its zero divisors. Multiplication of monomials corresponds to set union since θᵢ²=θᵢ.

A row is affine. It transports every nonempty coefficient by its linear part. At a command j applied to digit d define δ(z) = action(z) − z. The new vector equals the old one plus e_d θⱼ δ(z). Call the added scalar a shock. Every nonempty coefficient therefore equals the sum of earlier shock coefficients transported by the intervening linear rows. This follows by induction with the original state as constant term. All effects from intervening commands enter through their own shocks.

## Divisibility of each shock

Use ν(a) equal to the largest r ≤ 4 such that 2^r divides a. In particular ν(0)=4. The compiler computes Kᵢⱼ, a lower bound on the valuation of the entry through which a unit impulse at wire i reaches the observed digit of wire j. For this it uses the [phase-indexed invariant modules](../../axis/sdk/Coordinates.md). At every possible firing phase of j the ideal spanned by the observed components contains the true impulse response. Taking the minimum over these phases covers every occurrence, including a tie with zero intervening rows. Overestimation of reachability weakens the bound safely.

Let Vᵢ(U) be a proposed lower bound on the valuation of the U coefficient of any shock from i. With θⱼ fixed to one, terms for U and U∪{j} merge. For each nonempty U excluding j the observed input coefficient c_U then obeys

    ν(c_U) ≥ a_U = min(4, min_i [Kᵢⱼ + min(Vᵢ(U), Vᵢ(U∪{j}))]).

The empty coefficient can be arbitrary. Define the forward difference Δf(z)=f(z+1)−f(z) on the 16 residues. Store Wₖ = min_z ν(Δ^k δ(z)). The table ends when the difference is identically zero. This is directly checkable for every allowed scalar command. For XOR, δ is a sum of terms bᵣ 2^r (1−2 bitᵣ(z)). The top bit term is constant modulo 16. Each lower bit is periodic with power-of-two period h ≤ 8 and Δ^h is divisible by 2 on such functions. Repetition annihilates the weighted terms. SET and ADD give linear and constant differences. The implementation checks termination for every instance and the tests enumerate all 48 scalar commands.

For any nonnegative representative c of a residue, translation by c is (I+Δ)^c. Translation by c_U θ_U has the exact operator expression

    I + θ_U Σ_{k≥1} binom(c_U,k) Δ^k.

The factors commute since they are polynomials in Δ. Multiplying them and applying to δ at the arbitrary constant input produces the expansion at θⱼ=1. The identity k binom(c,k)=c binom(c−1,k−1) for c≥1 gives the guaranteed valuation max(0,a_U−ν₂(k)) of each binomial. For c=0 all positive orders vanish. The implementation uses the saturated valuation for k≤16 where it suffices.

The dynamic program starts at D(0,∅)=0 and all other values 4. For each input U and positive k it considers

    D(r+k,Z∪U) ≤ D(r,Z) + max(0,a_U−ν₂(k)).

Take the minimum over choices up to the last nonzero difference. Allowing repeated factors adds possible paths to the minimization. Each true term remains represented. Thus min_r [D(r,Z)+Wᵣ], capped at 4, bounds the shock coefficient Z∪{j}. The singleton bound W₀ holds for arbitrary input. The algorithm initializes every other entry to 4 and decreases entries until none needs a decrease. There are at most 4m2^m strict decreases. A fully populated interaction or exhausted budget can terminate the attempt early.

At a fixed point, the bounds hold for the initially empty shock history. Assuming them through a prefix gives the input bound above and then the shock bound for the next command. This induction proves the claim even with cyclic feedback and an unbounded number of events. The intermediate estimates during iteration have no authority to drop terms.

## Reconstruction and limits

Retain ∅ and every U with Vᵢ(U)<4 for some i. Every other coefficient is zero in every prefix. The desired answer at all switches on is the sum of the retained coefficients. Applying the transposed inclusion-exclusion transform to their indicator gives the factor of each X(S). The code implements one subtraction per missing bit and works modulo 16. Constant input has total weight one. Each nonzero factor receives its own exact clock program. A retained program with a restricted low-bit entry requires that guard on the full entry as well. Clock and event counters are computed once from the original schedule.

The cost of analysis includes exponential storage in the wire count. Pair interactions can survive on a fully connected graph with vanishing higher terms. Others can require the entire joint calendar. The solver caps storage, derivative work and term compilation. It can decline a solvable program. Discovery complexity and proof reconstruction count against the corresponding operations. [Tests](../tests/interactions.js) check binomial reconstruction, per-command divisibilities and the weighted sum against direct execution of all switch settings. [Mixed ring tests](MixedTests.md) use an independent bound on the recurrence to check long deadlines.
