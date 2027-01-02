# Phase

This follow-up starts from [the Residue freeze](https://github.com/nampara-ai/chip/commit/716654d0fe8c1d6c53ec49da40f96697d762e619). The first experiment showed a loss when shifting the starting phases on several small independent components. The design and workload families are therefore informed by those results. This study has a separate publication, key, correctness campaign and timing score. The frozen primary compiler stays intact.

## Interface and observation

Use `const p=require("./phase/phase.js").compile(program)` from the Residue directory. Use `p.initial()`, `p.native(s,dt,watch)` or `p.session({uses:4,reuse:false}).advance(s,dt,watch)`. A session offers the experimental route lazily for unwatched requests. Supported declarations have one row per machine, with fixed positive delay, fixed emission and affine payload update. Wires are divided ADD, XOR and SET actions. With density equal to the sum of reciprocal row delays, attempt once when duration times density reaches 16 times the sum of wire count and squared augmented machine widths. This price is an engineering heuristic. Accepted laws are reusable across changes of age, count and payload. On a refusal, an ineligible program or before purchase the session uses the frozen Residue session. That session sees the requests sent to it and the original forecast. Endpoint caching settings apply to that fallback. No prices enter the identities below.

Call `p.phase()` directly to attempt the law without pricing. Check `accepted` and the refusal `reason`. On acceptance, `law.proof()` exports the declaration, projections, reconstruction matrices, selected wires, row counts between deliveries and induced affine maps. The verifier `p.verifyPhase(claim)` rederives the law and requires structural equality, sharing the original discoverer. The algebra checker within discovery separately tests the projection equations on the proposed maps. Use `law.advance(s,dt,watch)` for the full state, hit and route. The route reports phase with zero credit in the inherited skipped counter. Its internal finite-state reductions are analytical execution. Measurements use wall time and all returned state fields.

## Exact decomposition

Fix a receiver of width w, with arithmetic modulo 16, row map Ax+c and active incoming payload ports on distinct digits j_i. An emitting source supplies one pulse per row. A silent source produces zero deliveries. The [basis solver](../../spectrum/web/basis.js) proposes a linear observation O_i, reconstruction B_i and row update T_i(z)=D_i z+b_i for each active wire. A single active port can use all physical digits permuted to put its port first. Empty receivers use the original affine powers. For multiple ports, a direct off-diagonal port coefficient causes an early conservative refusal. Algebraic certification checks

    Σ B_i O_i = I
    O_i A = D_i O_i                O_i c = b_i
    first row of O_i = e_(j_i)^T
    O_i e_(j_k) = e_0 for k = i and zero for all other k.

Thus the projected row update agrees on every input, by linearity including the bias equation. Changing a digit adds some increment times its physical unit vector, even for a nonlinear write. That increment is a function of the digit the projection reads exactly. The last identity shows that only its own block receives the increment, at its first coordinate. All other deliveries leave this block invariant. Induction over the ordered rows and commands proves equality of the projected values at any batch boundary. The first equation reconstructs the complete payload, including any redundant coordinates. This proof uses the equations for every digit, independent of which algebra method supplied the candidate.

## Arbitrary entering phase

For source i let delay be a, entering age u, entering pulse count P, selector stride d and phase h. At stop t an emitting source has completed N=floor((u+t)/a) rows. Let r=(P+h) mod d. Its selected deliveries number m=floor((N+r)/d). Their times start at f=(d−r)a−u and increase by da. This follows from enumerating the positive pulse ordinals congruent to −r modulo d. For a receiver with delay b and age v, floor((v+f)/b) gives exactly the rows through the first delivery, including any completion on that tick. Call this F. Require b divides da and put K=da/b. Then the rows through delivery number j are F+(j−1)K. All times, products and quotients use integer arithmetic. The code computes ages by exact remainders.

Let W be the port write on an observed block, T its row, n the receiver's row count and z its entering block. With m=0 the answer is T^n(z). For m positive define

    y = W(T^F(z))
    G = W composed after T^K
    answer = T^(n−F−(m−1)K)(G^(m−1)(y)).

Each of the last m−1 intervals contains exactly K rows before the next write. The final exponent is nonnegative by the delivery inequality. This derivation requires no inverse and works for singular rows and resets. Changed phase alters F, m and the suffix. The repeated function G stays fixed. At a watch use the earlier of the requested end and the first emitting completion on that machine, record the hit on equality and process all nodes and deliveries through that stop. Row, pulse and wire totals add to their respective entering values. The formula never rewrites an earlier observable event.

Local width l is capped at three. Encode each vector in base 16, injectively in at most twelve bits. Store first positions and the ordered path for at most 16^l distinct states. A repeat at i of position a makes the suffix from a periodic with period i−a by determinism. For a remaining target exponent m−1 at least i, use path index a+((m−1−a) mod (i−a)). When every possible state has been stored the following state must repeat and the same formula applies. The fixed suite exercises this exact boundary with addition modulo 16. This lookup uses no joint network period. Affine row powers use [the inherited power proof](../sdk/Series.md). Lazy squaring and trajectory work enter elapsed time. The allocated path arrays cost six bytes per possible local state, capped by the structural grant. The query can cost a full traversal of each local state space.

## Evaluation

Before drawing the new key publish this directory with the original freeze manifest hash. Use [the timing procedure](Timing.md) and [the independent network checks](Networks.md) with that key. Register shared paid performance against Spectrum as the primary comparison. Report all three processes, changed inputs, all families, refusals and losses. The deterministic [fixed suite](fixed.js) checks every one-digit input and constant for each write action, compares powers by squaring literal function tables, checks time overflow and shifts a billion-by-billion clock schedule across its boundary. The [fault suite](faults.py) requires clean runs around ten deliberate changes to the solver. A fresh parameter draw within known families tests generalization to those parameters. The cross-clock generator was written separately against the interface. These experiments have no bearing on the six persistent cases in the Residue transfer panel, which have multirow schedules outside this route.
