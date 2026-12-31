# Variable clocks on a certified binary orbit

The compiler derives a return relation from ROM bytes. Neither the benchmark harness nor any workload table is linked into this planner. The trusted base includes the digital instruction semantics, the existing flow builder, host C execution and the generated module. The argument concerns deterministic architectural state at a requested guest clock. External changes or observations require separate calls.

## First returns and projection

[The flow builder](../../layer4/packed_loop.h) enumerates control alternatives to their join and bounds inner expansions. Each gate denotes a Boolean function of entry bits. For branches with selector p the merge of a fall-through bit u and taken bit v is u XOR (p AND (u XOR v)). Conditional price corrections use the conjunction of the active path with its branch predicate. Recursive expansion tracks a positive path bound and fails on its work limits. The result used by this pass is the first-return wiring F on 84 data bits at a fixed PC, the guarded register inputs and a price function

$$
 c(z)=w_1+\sum_{i\ge2} w_i g_i(z)
$$

with signed integer coefficients. PC is implicit in the region. The entry dispatcher checks all register guards and the four-bit flag domain. [Certification](../../layer4/stream.h) additionally requires each guarded register output to equal the corresponding literal. The same guarded contract therefore holds on every whole return.

Compute syntactic support of every gate and independently propagate homogeneous binary coefficient rows through XORs. Any priced gate referencing an unrestricted register or flag rejects the plan. Start from the union of priced RAM supports and add inputs of every selected output until closed. Only homogeneous XOR outputs without external inputs qualify. Let x gather these w RAM bits in increasing position order. Then

$$
 P F(z)=A P z,\quad x=Pz,\qquad c(z)=c(x).
$$

The pass requires 13 ≤ w ≤ 32 and between one and ten observed input bits. It evaluates every assignment to those price inputs with all other bits zero, which suffices by support closure. It verifies each cost in [1, L] for the existing upper bound L ≤ 256. The weighted gate expression also supplies the packed price kernel. A syntactic overestimate can reject an equivalent smaller expression.

## Proving the orbit without a period hint

Take a nonzero anchor derived by scalar setup, using the first unit vector if setup yields zero. The anchor need not be a caller's initial state. Certify matrix invertibility by elimination and set P = 2^w − 1. Repeated squaring must return the anchor at P and fail to do so at P/p for every distinct prime divisor p of P, obtained by trial division. The least return divides P and no proper divisor can pass these tests. All nonzero words therefore lie on one orbit. Zero is fixed.

For an observable row u, form a matrix with rows u, uA, ..., u A^(w−1). The compiler requires full rank, computes its inverse D and builds the recurrence of u A^w in these coordinates. It tries unit observations and selects a basis with few XOR terms on the priced rows. With b(t) = u A^t x, the recovered word is D times the next w scalar observations. No assumed tap locations enter this calculation.

## Packed first differences and costs

Let p(E)b = 0 be the derived binary recurrence for the shift E. The commuting terms in a binary polynomial obey

$$
p(E)^{2^k}=p(E^{2^k}).
$$

With k = 6 the same recurrence advances words of 64 consecutive observations, lane by lane. The generator seeds a ring of w words from the certified transition. Any priced bit at positions t through t+63 follows from the corresponding row of D, XORing windows of two adjacent words. Two words suffice since w ≤ 32. Lift every gate to a bitwise operation, with literal one represented by all ones. Linearity of the ordinary integer sum gives the group charge

$$
64w_1+\sum_i w_i\,\mathrm{popcount}(G_i).
$$

The flow work cap of 1,024 expanded instructions bounds both the number of branch corrections and each correction magnitude. Even a loose bound of 64 × 1,024 × 1,025 fits a signed 32-bit accumulator. The scalar edge price uses a separately generated exhaustive table. For short advances a constructor creates up to four 256-entry tables of 128 observation bits and a successor at distance 64. Table entries are formed by XOR superposition of basis trajectories. This auxiliary table uses up to 24 KiB in the measured ABI.

## Index construction and inversion

Each loaded stream module reserves an array of M = 2^w/K checkpoints with K = 8,192, plus 2M reverse slots. Store the projected word at jK, and the signed deviation

$$
 d_j=C(jK)-jS,\qquad C(n)=\sum_{t<n}c(A^t x_0).
$$

S = K times the exact mean over the full binary cube. K is divisible by the price truth-table length, so S is integral. The nonzero orbit charge is H = MS − c(0). A packed construction sweep totals 2^w returns, subtracts the one repeated anchor price and checks H, the successor at the end of the sweep, nonzero words, uniqueness of sampled words and signed storage bounds. A failed build publishes no index and large calls take ordinary execution. A successful build publishes its payload with atomic synchronization. Construction uses pthread_once per loaded module. A caller already running the short unindexed path needs no shared checkpoint reads.

The payload is 16M bytes, made up of 8M bytes for the points and 8M bytes for open-addressed reverse lookup. At w = 32 this is 8 MiB per module. Modules have independent indexes. The generated image reserves the space in BSS. The reported byte counter counts published payload. The timer starts at the builder entry and ends before atomic publication. It excludes compilation, loader work, the constructor, ordinary query work and time waiting for another thread.

At T in [0,H), find the last affordable checkpoint. Let a and b be the minimum and maximum stored deviations. If b−a < S, compute

$$
 j_0=\min(M-1,\lfloor(T-a)/S\rfloor).
$$

For the correct j, its affordable start implies j ≤ j₀. If j+1 exists,  T is below (j+1)S+b, hence below (j+2)S+a. Thus j₀ ≤ j+1. A single price comparison resolves the candidate. The shortened last block is covered by clamping. Wider measured spreads use monotone binary search. S ≤ 2^21 and all charges within one lap fit in 40 bits. Calibration uses the full set of checkpoints. No advance estimate can itself authorize a debit.

## Arbitrary starts and exact stops

On a nonzero orbit, compare full projected words in the reverse table. For an interior start, walk forward at most K−1 steps to a checkpoint, considering the wrap to the anchor. Count these phase probes independently. If there is insufficient time for a whole return at that checkpoint, use the original start and budget. Otherwise the consumed initial segment is part of the credited edges. Let j be the reached checkpoint. Divide the remaining budget by H first, add C(jK) to its bounded remainder and fold any carry. This produces q whole laps and an absolute residual T. The division order avoids adding a positive offset directly to a maximum unsigned budget.

After checkpoint lookup, reserve the final full return. If T cannot pay the first price at the candidate, back up one checkpoint. A retreat across zero consumes a positive lap count because the starting checkpoint had an affordable return. From checkpoint j to the selected checkpoint k the advance is qP + kK − jK, plus the initial edge. Unsigned intermediate arithmetic represents the result modulo 2^64. The true final count always fits because every return costs at least one clock.

The generated query consumes groups of 64 when their exact price leaves at least L clocks. Then it consumes an individual return only if its successor is also affordable. The resulting held-back budget is at least c(x) and strictly below c(x)+c(Ax), at most 511 clocks. The ordinary instruction tail executes one full return and any requested partial return. A stop at an exact return boundary obeys the same rule. The zero orbit uses its directly evaluated constant price and the same reservation.

A header budget below 4,096 stays ordinary. From 4,096 up to 2^26−1 an unbuilt module performs a packed forward scan. It reports every credited round in that scan as an edge. A nonzero call at or above 2^26 header clocks requests the index. Once available, shorter eligible calls also reuse it. These are explicit implementation policies, independent of program identity. The direct scan remains linear in the requested rounds. The index sweep is exponential in w. The construction threshold can impose considerable overhead on one-shot requests.

## Retained bits

Each noncore return bit must be an identity, a function of the core alone, or a function of at most six core bits and its own previous value. Syntactic dependencies on any other noncore input reject the plan. Evaluate the two cofactors for all projected local inputs. The pairs (0,0) and (1,1) overwrite, (0,1) retains and (1,0) rejects. An always-overwritten output needs only the final ordinary traversal. An identity is preserved directly.

For conditional fields certify a subcube of at most two literals contained in the overwrite event. The indicator of that subcube is a square-free binary polynomial of degree at most two. Pullback by an invertible binary linear map preserves the vector space spanned by the constant, w coordinate functions and all pairwise products. Its dimension is at most

$$
 D=1+w+\binom{w}{2}\le529.
$$

Cayley-Hamilton gives a recurrence of order at most D for the indicator along the inverse trajectory. D consecutive zeros imply all subsequent observations vanish. This contradicts a complete nonzero orbit, since the subcube contains a nonzero point. The generated backward search therefore visits at most min(credited rounds, D) preceding inputs to recover the latest writer of every conditional bit. At the zero state a single evaluation suffices, including when the reset predicate never fires there.

Scatter the projected word at the credited endpoint. For each pending bit look up the last writer from newest to oldest and apply the recorded constant if present. Keep the original input value when none occurred during the credited prefix. Every identity, core bit, conditional field and guard now agrees with the real state. Each remaining output depends only on the core. The reserved ordinary traversal reconstructs those outputs and flags, so the caller observes the complete state even for arbitrary partial stops. This proves the restoration argument on the admitted domain.

## Accounting

The exact debit excludes the held-back instructions. Edge rounds and charges are subsets of the debit. Phase probes and backward history visits describe host work and are not added again to elapsed guest time. Probe searches can inspect positions already traversed by an edge or recomputed after an insufficient budget. Per-call counters are thread-local. Index size and build time persist at module scope. The native-only JIT does not emit the stream solver.
