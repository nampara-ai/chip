# Complete XOR translations inside one component

[Factorization](web/factor.js) · [Orbit index](web/orbits.js) · [Tests](tests/algebra.js) · [Prior proof](../prism/Proof.md)

Fix the PC, upper registers and chosen component partition. Let F denote the retained transition on one component and w its vector of local integer rewards and publication predicate. For shifts v over the binary field we seek the largest space V satisfying

$$w(x+v)=w(x),\qquad F(x+v)=F(x)+A v,\qquad A V\subseteq V$$

for every input x and every v in V. Addition here means XOR. A is the uniquely determined linear image of the displacement. This scope excludes state-dependent changes of coordinates, symmetries between separately indexed components and identities restricted to the reachable states of one seed.

## Matching two function diagrams

For integer-valued functions f,g consider the shifts for which f(x+v)=g(x) for all x. For Boolean functions allow one additional bit z with f(x+v)=g(x)+z. If there is a solution, adding any two solutions gives a self-symmetry of f. Conversely adding any self-symmetry to a solution gives another solution. Self-symmetries form a linear space by composition. Consequently the solution relation is empty or an affine coset. Swapping f and g preserves the relation because XOR is self-inverse.

A shift or complement preserves essential support. Unequal supports rule out a match. Equal nonempty supports give the same leading variable i in both reduced ordered diagrams. Write f0,f1 and g0,g1 for their children. The branch for shift bit zero intersects the relations of (f0,g0) and (f1,g1). For one it intersects (f0,g1) and (f1,g0). Each intersection uses one common complement variable when enabled. Constant terminals require equal integers or a Boolean sign equal to the difference of the terminal values.

Each relation is stored as a reduced system of binary linear equations with a right-hand side. Intersect by elimination. An inconsistent equation gives the empty relation. If one branch survives, append its selector constraint. When both survive, the fibers have the same direction space, the kernel of the selector restricted to the relation's direction space. Hence their reduced coefficient matrices coincide. For corresponding rows with right-hand sides a and b, append the selector with coefficient a XOR b to the left and keep right-hand side a. This interpolates exactly between the two branches. The code checks the common coefficients. Pivots prioritize the complement variable, then input variables in reverse diagram order, so each newly introduced selector has lower priority than existing pivots. This preserves reduced form. Induction over the variable order proves completeness of each returned relation.

For each reward and hazard intersect its self-relation. For each output bit obtain its signed self-relation. At each valid shift the output sign is unique. Eliminate this leading pivot by dropping its row. The other rows specify exactly which shifts allow some sign for that output. Intersecting all these restrictions yields every admissible one-step shift, including shifts of arbitrary Hamming weight. Recover each image as F(v) XOR F(0). The shift identity implies linearity by composition. Repeatedly restrict the space to shifts whose images lie in the current space. Each strict step reduces dimension and preserves every invariant subspace. At termination the result is the largest forward-invariant space inside the one-step space. Recheck every basis row against the original function roots, rewards and image closure before indexing. The prior lift, suffix and clock proofs then apply unchanged.

## Limits and fallback

The solver memoizes unordered node pairs separately for exact and signed relations. At most quadratically many pairs can arise in the number of visited nodes. There are at most 73 unknowns, including the sign. The implementation bounds each specialization to 32,768 new nonterminal pair visits and 2,097,152 charged work units across components. A stored pair costs one plus its row count and each nontrivial intersection costs the smaller row count times the sum of both counts. These counters govern algebra work. Other diagram, orbit and engine limits apply independently.

With symmetry enabled, the default tries the complete solver for components wider than two bits. Exhausting its budget discards the unfinished solve and uses the earlier single and paired bit construction for that component. Setting complete to true requires complete discovery or an explicit compiler refusal. Setting it to false selects the earlier construction. Its candidates cover all possible shifts for widths one and two. The component certificate reports whether completeness was established. Disabling symmetry bypasses both methods. All accepted bases receive the same root checks.

## Overlapping paths

A quotient key can occur on several resident profiles. The index stores a direct owner for a unique key and a set for overlaps. Admission adds the new path to each of its keys. Eviction removes that path from each key and collapses a singleton to a direct owner. By induction the owners are exactly the resident paths containing each key. A lookup chooses the earliest admitted surviving owner and refreshes that profile's eviction priority. Any such owner provides an exact lift because the difference between its representative and the requested state is a proven translation. Total key memberships equal the sum of resident profile lengths. Overlapping prefixes and tails can still occupy duplicate rows.

## How to check

Run `node tests/algebra.js` here. A separate truth-table procedure enumerates every possible shift, computes output differences at all inputs and repeatedly removes shifts with disallowed images. It compares the complete map of surviving masks and images to the span of the reported basis. The 1,345 tables include all 256 Boolean truth tables on three variables in each of four roles. A larger deterministic relation checks refusal and the bounded fallback.

The three-digit regression increments X,Y,Z and counts the high bits of X XOR Y and X XOR Z. A simultaneous high-bit flip preserves both counts and propagates unchanged. The tests check all 4,096 inputs with the dense interpreter and introduce an extra direct observation that breaks the symmetry. A generated extension covers three through sixteen changing digits. Each digit advances by one and each pair compares the first digit to another digit. Adding one carries into the high bit exactly when the low three bits are all set. No nonzero XOR shift of the low bits can preserve that singleton or interchange it with its complement. Therefore each digit permits only its high-bit flip. The observed comparisons force all those flips to agree. The one-dimensional joint shift folds a period of sixteen into eight.

The cache regression uses a counted right shift and starts at 8, 9, 8, 3, 4 and 8 with ten slots. The final two starts reuse rows from the first path after eviction of the second. A further 960 calls compare cache hits with a direct scan of surviving paths and answers with dense execution across six capacities.
