# Discovering executable coordinates over the integers modulo sixteen

[The coordinate solver](../web/basis.js) takes the actual affine rows and incoming port sets. It keeps [Axis's paired search](../../axis/sdk/Coordinates.md) as the first attempt. Spectrum adds a simultaneous matrix equation solver, a separate construction for shared input histories, and a way to reconstruct signed responses. All three preserve exact state at intermediate positions.

## Conditions for reduction

Work in R = ℤ/16ℤ with physical columns x of width w. Each autonomous step is x ↦ Mx+b. A command on port d adds a scalar multiple of e_d, determined by the current digit x_d. Each group gets its actual subsequence of commands, in the original order. Small coordinates y=Ox must obey

    OM = T O.

Then an autonomous step has the exact reduced rule y ↦ T y + O b. For a retained port d mapped to position j, require row j of O to be e_dᵀ and column d of O to be e_j. The current reduced digit therefore equals the physical digit. Applying the same unary command updates exactly the intended coordinate. Every omission must have a separate proof. In particular a proof for one of the constructions below need not suffice for another.

The inherited paired method grows mutually dual directions from physical ports. It needs odd pairings to enlarge the two bases simultaneously. An observable direction and an impulse direction can have even pairing over R, even when a compatible decomposition exists. In a two-digit machine, for instance, a coupling of 2 in one direction and 1 in the other gives an even product. An attempt to divide by that product would lose information. Spectrum searches for maps commuting with the dynamics.

## Simultaneous commuting maps

For disjoint port groups, seek an endomorphism for each group that commutes with all linear rows. Require its action on each port coordinate, in both the input and output directions, to be identity for the selected ports and zero for every excluded port. Conceptually order the physical ports first. For a given row write

    M = [ A U ]      P = [ D 0 ]
        [ V W ]          [ 0 X ]

D is diagonal with a one for each selected port and zero elsewhere. Each required equation MP=PM is precisely

    A D = D A,    U X = D U,    X V = V D,    X W = W X.

The first condition is a direct check. The rest form one linear congruence system with h² unknown entries for h private coordinates. Every group uses the same coefficient matrix with its own right hand side. Distinct rows add equations. Finding these maps requires no knowledge of the generator's construction, latent partition, mixing matrix, or even the dimensions of the eventual blocks.

### Solving over a ring with nonunits

At modulus m initially equal to 16, any odd pivot is invertible. Permute the unused columns and equations to put it next, multiply the pivot equation by its odd inverse, and eliminate that column from all later equations. Retain the pivot's modulus. If the remaining coefficients are all even, an odd right side makes that system inconsistent. Otherwise divide the remaining coefficients, right sides, and modulus by two. This step is exact since 2u ≡ 2v modulo m precisely when u ≡ v modulo m/2. Every solution modulo the smaller modulus lifts freely in those remaining variables for the divided subsystem.

The process terminates after at most h² pivots and four drops in modulus. Read the equations in reverse, using each stored modulus and the already selected lifts of later variables. Set any free variables to zero. Each pivot now gives a solution to its original congruence. This proves that a completed elimination succeeds precisely when every right side is solvable. A computation interrupted by budget exhaustion leaves this question open.

### From an arbitrary solution to orthogonal projections

The linear systems deliberately leave idempotence and cross-products unconstrained. Suppose a solution X on h private coordinates has been found. Its image modulo two is a linear endomorphism of a finite vector space. Its kernel and image chains stabilize after at most h powers, giving a nilpotent part and an invertible part. A positive power making the first zero and the second identity is

    E = 2^ceil(log₂ h) · lcm(2¹−1, 2²−1, …, 2ʰ−1).

To see this, factor the characteristic polynomial on the invertible part into powers of irreducibles over the two-element field. For a degree j irreducible, its nonzero root lies in the field with 2ʲ elements. The order of the root divides 2ʲ−1. Thus the odd part of E removes each distinct factor, and raising to the indicated power of two raises all root multiplicities to at least h in characteristic two. The characteristic polynomial identity gives the required identity matrix. The same exponent is at least h and kills the nilpotent part.

Consequently Y=Xᴱ is idempotent modulo two. The code can skip this power if X already has that property. Lift with f(Y)=3Y²−2Y³. The integer polynomial identity

    f(z)² − f(z) = (z²−z)² (4z²−4z−3)

also holds on matrices because every factor is a polynomial in one matrix. Each application doubles the guaranteed number of correct low bits of idempotence. Two applications suffice modulo sixteen. Both the power and f have zero constant term and fix one. Applied to the full solution they preserve all prescribed port conditions and commute with every M. The code works on the private block and leaves the prescribed port block intact.

Solutions for different groups can fail to commute with each other. After choosing projections P₁ through Pₖ, put F=I−ΣPᵢ and replace the next candidate P by FPF before extracting its idempotent. By induction F is a projection commuting with every M. FPF has zero products in both orders with each preceding projection. All positive powers and all zero-constant polynomials preserve these zero products. The remaining designated ports are fixed by F. This yields pairwise orthogonal projections in the algebraic sense PᵢPⱼ=0 for distinct indices. Their physical matrices can be oblique.

### Constructing the actual coordinates

Diagonalize the column module of each private projection P using the inherited modular basis algorithm. Its image is a direct summand since P²=P. Its nonzero diagonal divisors must be units. Indeed any direct summand S of Rʰ satisfies S ∩ 2Rʰ = 2S by applying its projection to a half-vector. A diagonal divisor 2, 4 or 8 would violate this identity at that position.

Let Q map the private image to the first r coordinates, with J the injection from those coordinates. The selected columns B=Q⁻¹J and rows O=JᵀQP give OB=I and BO=P. Restore the true port rows and columns at the front of each small machine. Orthogonality gives the stacked identity OB=I when O stacks all observations and B concatenates all reconstructions. A separate pass checks both OM=T O and MB=B T for every linear row and the true port identities. Every command in another block has zero image. For a proper subspace the complement evolves through the autonomous affine rows, and the baseline endpoint X₀ gives

    x(t) = B y(t) + (I−BO) X₀(t).

If the computed total rank equals w, the complement vanishes. No invertibility of any autonomous row is required.

## Overlapping observers for a shared driver

A driver can influence several followers. In that situation distinct small machines may need a copy of the same driver. Spectrum also constructs a bank of observations with a collective left inverse. Their individual reconstruction matrices have a different contract from the commuting projections.

For each physical input port j compute Vⱼ, the smallest submodule containing eⱼ and closed under every linear row M. The [Axis module proof](../../axis/sdk/Coordinates.md) gives termination and the containment check. Place a directed edge from j to d if a vector of Vⱼ has nonzero digit d. Recursively collect all predecessors of each observed port and retain the maximal distinct sets. This step uses unit impulses, which can demand a larger set than an earlier analysis using the actual command increments. It ensures equality of entire retained port values. Input command order is restored by sorting on the original wire indices.

For a selected set C, let S be the sum of the Vⱼ for omitted ports. Compute the row annihilator

    A = { r : r v = 0 for every v in S }.

Since MS ⊆ S, rM belongs to A for every r in A. Each retained port row belongs to A because C is closed under all predecessors. If Q transforms S to diagonal ideals dᵢR with dᵢ dividing sixteen, A is generated by rows (16/dᵢ)Qᵢ. This follows by multiplying a possible annihilator by Q⁻¹ on its right. Its ith coefficient must kill dᵢ and therefore be divisible by 16/dᵢ.

Take exact retained port rows first. Remove their entries from the remaining generators and diagonalize those residual rows. This gives O with all the required port identities. Its rows can include nonunit generators. A direct membership calculation expresses each row of OM in these generators, producing T and verifying OM=T O. O annihilates omitted input columns. Therefore y=Ox is maintained by the isolated receiver at every step. Any ambient digit restrictions on the compressed state are preserved automatically on valid trajectories by this identity.

Stack these observations across the maximal sets and solve for B with BO=I, using the same congruence solver. Reject this construction if no left inverse exists. Each local representation is an exact observation of the same trajectory, including copies of any shared input. Applying B to the stacked observations returns the complete physical state. In this method each stored Bᵢ is the corresponding column slice of B, and the checked identity is ΣBᵢOᵢ=I. This method requires no independent inverse per observer.

## Signed responses

Two or more independent histories can use the same digit. When the Axis closed-set analysis gives coefficients αᵢ, its [proof of superposition](../../axis/sdk/Coordinates.md) gives

    x(t) = X₀(t) + Σ αᵢ (X(Cᵢ,t) − X₀(t)).

Spectrum can seek a commuting projection separately for each nonempty Cᵢ. Since its complement receives no input from that set, the difference in parentheses equals Bᵢ(yᵢ(t)−OᵢX₀(t)). The [receiver](../web/receiver.js) applies the signed weights after this reconstruction. Different projections may overlap. The baseline contributes once overall even for repeated physical ports.

## Bounds and checks

The additional searches use a third of the remaining work and space counters per speculative attempt, returning the consumed charges to the caller's accounting. With q physical ports, h=w−q and g candidate groups, each distinct matrix supplies at most h(2w−h) linear equations of h²+g entries. The dense congruence solver can be expensive as h grows. Interrupted discoveries, nontrivial overlapping ports, observable row spaces failing to reconstruct the whole state, and time-varying coordinate needs can still lead to the inherited full-width treatment or a refusal. The method gives sufficient certificates. It makes no claim of globally minimal dimension.

[Fixed tests](../tests/basis.js) compare 65,536 two-variable systems against brute-force images and test all 65,536 two-dimensional endomorphisms over R. They check idempotence, commutation, preservation of the eighth image and rank modulo two. A larger example mixes a permutation and a nilpotent chain. The tests also exercise the four types of reduction on the earlier Axis programs with independently scheduled command subsets. Each physical update is compared to its reconstruction after individual rows and commands. Deliberately changing a port column must invalidate the paired basis check. The earlier cases are known development data.
