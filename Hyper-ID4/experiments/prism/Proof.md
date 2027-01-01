# Exact return histories

[Implementation](web/prism.js) · [Oracle design](lab/Protocol.md) · [C reference](native/README.md)

## Statement

Take a valid single-device digital board and a state accepted by the Prism route. A clock request returns precisely the architectural state, elapsed clocks, per-wire delivery counts and first public mask of instruction-by-instruction execution up to the requested clock or first publication, whichever comes first. A return request has the same property with its deadline at a requested entry-phase crossing. This is a mathematical argument for the algorithm. The implementation and reference implementations are subject to testing. Analog waveforms, unreported intermediate observations and changes to the environment during a request lie outside this contract.

### One return

Fix entry PC and the twelve high register bits. The input vector has 72 Boolean coordinates, RAM little nibble first, R0, then flags. At every instruction use the ID4 operation, update the PC, sample the selected watches, count each triggered wire once, read all its sources from that snapshot and apply SET, XOR and ADD in mode order with original order within each mode. Publication includes the deliveries of the triggering instruction.

The entry phase is the whole PC except when ROM contents repeat with power-of-two period P and both selected tests and wire sources are insensitive to PC. Then equal offsets modulo P fetch identical opcodes, and relative branches and increments preserve the difference modulo 256. The local return is equivariant under translating PC by P. Its displacement is an additive reward modulo 256. The compiler lifts each displacement to its canonical integer in [0,255] and reduces their sum on reconstruction.

[Return construction](web/return.js) computes the total transition T for the first positive return, the vector f of elapsed clocks, displacement and counts, and the predicate h that a public event occurred. For this calculation alone the path continues past a publication. A query uses a complete return only when h is false. Processing a node under a path predicate preserves the scalar values on that predicate by induction on instructions. Each conditional partitions the predicate into disjoint sets. Merging states by a guarded choice preserves the invariant. Without interior cycles, reverse finishing order of depth-first traversal processes all predecessors first. With cycles each frontier has a common tick number. An unresolved path at the limit causes refusal. The end guards must cover all assignments, the return must take 1 through 256 ticks and all three high registers must be restored everywhere.

[Ordered decision diagrams](web/diagram.js) have canonical integer terminals and unique triples of variable, low child and high child. Equal children eliminate a node. Cofactoring on the first differing variable proves uniqueness by induction on the remaining variables. Thus root equality proves function equality, and the union of variables reached from a root is its essential support. Tests of constancy, integer differences and flipped roots range over every assignment, including unreachable ones. The procedure can refuse on size or work.

### Forgetting history

Write S(F) for the union of the supports of a tuple. Define

$$K_0=\{0,\ldots,71\},\qquad K_{i+1}=S(f,h)\cup S(T_{K_i}).$$

Monotonicity yields a descending sequence with at most 72 strict inclusions. Let D count those inclusions and K be the stable set. A pair of inputs agreeing on K has identical rewards, hazard and successor on K. Also, agreement on $K_i$ implies agreement on $K_{i-1}$ after one return. Consequently agreement on K implies complete equality after D returns. A coordinate equal to its own input and absent from all other retained outputs, rewards and hazard can be copied directly. These passive coordinates remain available during reconstruction.

For a stop after n complete safe returns, compute the retained vector at n minus D and replace discarded bits there with zero when n exceeds D. Apply D full symbolic transitions. For shorter horizons start with the actual input and perform n transitions. Partial instruction execution always begins at the reconstructed state. In particular a discarded bit can be read before it is overwritten in the next return.

### Independent components

[Partitioning](web/factor.js) joins each retained output coordinate to its inputs. For each integer reward join i to the support of its finite difference at i, the restriction at one minus the restriction at zero. Between distinct resulting components these differences vanish in the other variables. Turn on components one bit at a time from zero. Every marginal change is independent of all earlier components, proving

$$f(x)=f(0)+\sum_j [f(x_j,0_{-j})-f(0)].$$

The summands can be negative. An independent diagram identity check requires the reconstruction to equal the original root. For a nonconstant hazard pick one safe assignment u. Try the OR of restrictions retaining one component and fixing all others to u. Equality with h certifies the decomposition. If the identity fails, join the entire hazard support. Constant true implies zero safe returns. Thus the first hazardous return index is the minimum of the component indices. Dependencies left after partitioning must all be internal.

### Histories shared by changing states

Within a component write F for its retained transition and w for local rewards and hazard. Work over the two-element field. Seek a space V and a linear map A on V satisfying, for every component input x and every v in V,

$$w(x+v)=w(x),\qquad F(x+v)=F(x)+Av.$$

Compare each unit translation and zero by their translated w roots and translated output roots up to Boolean complement. Two equal signatures at i and j prove both identities for the difference of their shifts. The complement bits give its constant image. Adding two such identities proves closure under sums. The displacement of zero is zero, so every representation of a given vector has the same image. A star within each signature class spans all pair differences in that class.

Gaussian elimination on mask and image pairs gives the initial span U. The image can escape U. Replace U by the kernel of the image followed by reduction modulo U. Eliminate the image remainders with source labels to obtain this kernel, then repeat. Every invariant subspace of the initial span survives each step, and each nonterminal step strictly reduces dimension. The result is the largest invariant subspace within the candidate span. Higher-weight generators may escape discovery. Check both root identities and image membership for every final basis row. Induction now gives

$$F^n(x+v)=F^n(x)+A^n v.$$

The charges and hazard sequence agree for all n. This proof concerns retained coordinates. Discarded outputs can differ and require the suffix above.

### Lifting a quotient cycle

[The index](web/orbits.js) stores actual component states X along the path from a reduced seed. Keys are canonical remainders modulo V. Suppose the first repeated key occurs at b and formerly at a. Put $L=b-a$ and $d=X_b+X_a$. Then d is in V. Rewards and hazards repeat from a with period L. For the actual states,

$$z_0=0,\quad z_{q+1}=A^L z_q+d,\quad X_{a+qL+r}=X_{a+r}+A^r z_q,\quad 0\le r<L.$$

These follow by induction using translation equivariance for one lap and then r steps. For a request entering the table at index i with difference v from the stored state, use the formula at i+n and add $A^n v$. Affine powers use repeated squaring. When $A^L d=d$, lap corrections alternate between zero and d. An idempotent affine power applied any positive number of times acts once.

For each reward store prefix values through b. Beyond the transient use the prefix at phase a+r plus q times the lap gain. Subtract the prefix at the incoming index. Add the fixed term multiplied by n. Reverse scanning with a wrapped copy of the first cyclic event gives exact next hazards, including those after a transient. Cache hits charge reachable rows $b-\min(i,a)$ against the request budget. Eviction can change construction work.

### Inverting variable clock costs

C(n) is the sum of positive integer return lengths. At or after H, the latest end of a remaining clock transient, its mean slope is the rational

$$\mu=f_{clock}(0)+\sum_j G_j/L_j.$$

Each G is a local clock lap gain. This mean is at least one since every full return costs at least one and a common multiple of the periods exists. No common orbit is built. For local prefix P define

$$B(r)=L(P(a+r)-P(a))-Gr,\quad E=\sum_j\left\lceil(\max B_j-\min B_j)/L_j\right\rceil.$$

The error of any post-transient interval from its linear cost is the difference of its endpoint residues divided by L, summed over components. Its magnitude is bounded by E. For a budget t at least C(H), set $e=H+\lfloor(t-C(H))/\mu\rfloor$. Then $\max(H,e-E)$ is affordable and $e+E+1$ is strictly too expensive, since each extra return adds at least one to the linear estimate. A binary search in this bracket gives the maximum affordable return count. Earlier deadlines search the transient. Intersect with the first hazardous return index, taking that index immediately if its preceding cost fits. A remaining partial return or hazardous return is interpreted one tick at a time. This supplies the exact first hit and any simultaneous deliveries. A zero request returns the original state.

Local reward magnitudes are at most 256. Prefix magnitudes are bounded by 4096 times 256. The scaled residuals are bounded by twice 4096 squared times 256. Integer diagram keys use a stride of 2^20 and node IDs below 2^17. These quantities fit exactly in JavaScript Number. The rounded division for E is exact at integers and adjacent nonintegral rationals are at least 1/4096 away from an integer, well above rounding error at this scale. Remote lengths, gains times lap counts, rational products, powers and totals use BigInt. The bounded API converts final results only within its safe range.

### Scaling witness

[The eight-counter test](tests/scale.js) constructs moduli from the eight largest primes below 256. Each local low nibble advances once. Its zero triggers a high increment. A watch after the branch resets both digits at the modulus. A normal block executes seven forward instructions and one backward trampoline. Low overflow bypasses one forward instruction. Starting at zero, after n returns the digit pair has value n modulo p and has reset floor(n/p) times. Its total low carries are

$$\lfloor n/p\rfloor\lfloor p/16\rfloor+\lfloor(n\bmod p)/16\rfloor.$$

Subtract the eight carry totals from 64n for elapsed clocks. Simultaneous equality of all eight pairs requires divisibility by every p, hence by their product. The scratch fields settle after the first return. The test reconstructs the preceding RAM values independently, executes the last return and any tail with the dense interpreter, and also executes short queries from zero. This is a constructed example of additive indexing cost for independent periods. A shared nonlinear dependency can require the joint period, and a single component can exhaust the row limit.
