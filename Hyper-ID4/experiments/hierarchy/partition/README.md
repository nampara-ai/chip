# Discovering independent local clocks from the wiring

[Interface](map.h) · [Implementation](map.c) · [Protocol](Protocol.md) · [Network draw](test_map.c) · [Thirty-processor fixture](world.c) · [Times](times.csv)

The input is a flat group and a public event mask. The mapper discovers a partition by inspecting only the declared wiring and event masks. It has no knowledge of clock periods, addresses, instructions or intended programs. The resulting groups may have completely different periods. Recurrence is a separate runtime test on every state bit inside a group.

## Construction and proof

For every link with any private trigger bit, join the two endpoints in an undirected graph. This includes a trigger with both public and private bits. Compute connected components by union and find. Reorder the leaves to make each component contiguous. Put every internal link into its component. Retain crossing links at the root. Each component forwards its public bits. The root forwards the same mask. Its own recurrence search stays off. Scattering the output through the saved permutation recovers the original port order. For $n$ leaves and $e$ links the extra storage is linear in $n+e$, with amortized construction time $O((n+e)\alpha(n))$ using union by size and path halving.

Consider one clock from identical input states. The instructions give identical pre-routing states and watch masks. Every crossing link requires a public bit by construction. Filtering out private bits leaves the decision for that link unchanged. Every internal link sees its original mask, including mixed triggers that fire once even on multiple hits. These decisions are fixed before routing. All additions to a given RAM digit commute modulo sixteen. The grouped evaluation therefore gives exactly the same state, public masks and number of firings as the flat clock. Induction preserves the first public event or deadline. The [scheduler proof](../Tree.md) permits each component to summarize intervening private work, subject to replay up to the earliest sibling export. An earlier public event anywhere ends the request.

This is the finest partition subject to keeping the endpoints of every syntactically private-capable link together. A permanently unreachable bit may merge independent processors. A single private bridge can connect the entire graph. General shared memory, data-dependent payloads, arbitrary same-clock reads of another component's writes and outside inputs during a call require further semantics.

Call `id4_partition_new` on a flat group of leaves. The second argument selects local folding. The plan copies the leaf descriptors and links and borrows the runtimes and watch arrays, which must remain valid. Keep runtime access exclusive. Use `id4_partition_count` to read the number of groups. Pass the original port order, count, deadline, positive speculative window and output record to `id4_partition_until`. Rebuild on topology or public-mask changes. Free the plan using `id4_partition_free`. Scalar, certified and folded work follow the scheduler ledger. A failed call leaves the port array and result unpublished.

## A system whose full state cannot repeat during the query

The known fixture shuffles thirty leaves sharing one eight-byte ROM. Each of fifteen pairs has a private link in each direction triggered by a store to the low RAM digit. Both links add one to their partner's low digit. A second watch exports a store when the low bit of RAM digit two is set. A public link crosses from one pair to a different pair. All leaves use the scalar policy. There are zero symbolic builds.

Each pair starts in phase with delay digit $m$ from one to fifteen. Each traversal loads the delay, takes $m-1$ three-instruction decrement rounds and one two-instruction final decrement, loads, increments and stores the low digit, then jumps. Its length is $L=3m+4$. Stores occur at positive clocks congruent to $L-1$ modulo $L$. Both partners store an odd value from an even low digit. At that same clock the other partner's link adds one. The low digit therefore advances by two modulo sixteen. The PC returns to zero exactly at multiples of $L$. On the eighth traversal the post-add accumulator equals fifteen and the flags are four, matching the initial register and flag values. The least complete pair period is $8L$.

The least common multiple of all fifteen periods is 8,215,695,369,481,600. The initial vector lies on that cycle. Any equality at two earlier times would also give a shorter initial period by advancing both to the next multiple of the joint period. In particular, a global equality search cannot see a single recurrence within the chosen 1,000,000,000,000,123-clock horizon. The public condition stays clear throughout. The exact number of committed private link firings at clock $t$ is

$$
A(t)=2\sum_{m=1}^{15}\left\lfloor\frac{t+1}{3m+4}\right\rfloor .
$$

The independent arithmetic prediction in the fixture uses quotient and remainder to reconstruct the instruction phase, RAM, both active registers, PC and flags. The driver checks the formula at every clock of every local period against instruction execution and checks the first return and all store times. It then compares every field at the large horizon. The predicted orbit and arithmetic are confined to the test driver.

[Recorded result](world.txt) at the large horizon includes 1,470,361,187,598,240 private firings. Fifteen folds and 604 leaf queries covered all thirty processors. The 16,554 scalar instructions and 29,999,999,999,987,136 folded leaf clocks sum to exactly thirty times the deadline. There were zero replays or saturations in this segment.

The host then arms both members of the pair with delay eleven. Its next store is 23 clocks away. Independent calls with deadlines of 22, 23 and 24 clocks verify the quiet prefix and the simultaneous export at 23. Both private updates and the one public transfer to another pair must be present in the final states. The external edit and these checks occur outside the measured long call.

## Evidence and timing

The [supplemental freeze](FROZEN.sha256) at local commit cacfc6a preceded the [seed](SEED). The [draw](map.txt) covered 128 networks with 847 discovered groups, 1,536 episodes and 1,408 host edits. An independent bitset closure checked group counts. The direct synchronous reference shared the C instruction semantics, used a separate watch matcher and accumulated link contributions by digit. It executed 366,385 leaf instructions, encountered 371 multi-port exports and 273 quiet episodes with link firings. All 3,072 comparisons passed with folding disabled and enabled, including 128 calls with committed folding and 1,720 with replay. The generator includes targeted controls. The release and address plus undefined behavior sanitizer transcripts matched.

Median wall microseconds on one AMD EPYC 9V74 logical CPU, seven measured rounds per cell. The mapped columns include construction and destruction. All measured results were checked against the arithmetic oracle.

| Shared clocks | Direct synchronous | Flat with global folding | Mapped, no folding | Mapped with local folding |
|---:|---:|---:|---:|---:|
| 128 | 32.078 | 238.120 | 32.479 | 32.699 |
| 4,096 | 1,500.969 | 7,197.928 | 1,050.387 | 181.234 |
| 65,536 | 25,382.529 | 121,101.015 | 18,434.459 | 112.406 |
| 1,000,000,000,000,123 | unmeasured | unmeasured | unmeasured | 114.549 |

At 128 clocks the direct interpreter won narrowly. At 4,096 and 65,536 clocks the ratio of the direct to locally folded medians was 8.28 and 225.81 respectively. The two latter runs each executed 15,648 scalar steps under local folding. Their difference in time illustrates the variability of these short measurements. The seven large trials spanned 112.926 to 252.354 microseconds. The large query has a measured latency and an independently checked answer. There is no measured large-query speed ratio.

The direct comparator is a specific synchronous C implementation of this fixture. It evaluates every instruction, watch and route on every clock. An application-specific analytical solution could use the test's arithmetic directly. This experiment measures the ability to discover and exploit local recurrence from a flat specification. The system is deliberately favorable to that method. It has a sparse private graph, small local periods and a long uninterrupted interval. The independent random draw measures correctness across other wirings. Its results give no speed estimate for those networks.

Run `make mapped` in the parent directory to replay both builds and check the stored timing ledger. Use `make world-race CPU=3` with an available CPU index for fresh times. The [checker](report.py) validates work counts, method rotation and nine changed fields. It prints medians in nanoseconds.
