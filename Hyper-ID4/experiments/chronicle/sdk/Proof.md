# Scope and correctness of Chronicle

## Contract

For a fixed program, board, entry and input history, the permitted queries require the same digital state and ordered observations as the reference machine. A deadline may fall inside a source action. A public hit finishes its own tick and suppresses every subsequent tick in the request. The single-device checked path returns PC, all registers, flags, all sixteen RAM digits, elapsed time, hit mask, an empty wire-count vector, completion status and guest work accounting. Its proof is specific to those observations. Analog behavior, host volatile transactions and external I/O outside the contract require separate models.

The following argument is a mathematical correctness argument for the implemented fragment. No formal proof assistant has verified the implementation. The trusted computing base includes the instruction specification, symbolic checker, runtime arithmetic, residual executor, immutable evidence bindings and host language semantics. The optimizing compiler and the pricing decisions can propose candidates. Only checked semantics and trusted execution paths produce a successful answer.

## Deriving a finite family of laws

At a guard $G$ fix the PC, register word and flags. Choose one of sixteen RAM digits as controller $q$. Call the other fifteen digits $x$, ordered by increasing address. Let $R=\mathbb Z/16\mathbb Z$. Add a constant coordinate one to $x$.

For each of sixteen values of $q$, the checker represents every RAM and register digit by a row of sixteen coefficients over R. These initially denote the exact constants and coordinate projections at the guard. For an immediate, move, load or store, replace the destination by the corresponding constant or source row. For addition or subtraction, add or subtract the two rows componentwise modulo sixteen. A register zero or carry test uses architectural flags only when their values have been established. The checker calculates flags for known operands and conservatively marks unknown data-dependent flags. Unsupported opcodes and unresolved decisions invalidate the proof.

Induct on instructions executed. At each reachable PC, the row values are exact for every assignment of the fifteen input digits. Conditional branches have known outcomes. The accepted watch predicates use the current opcode, post-instruction PC and the controller digit at the specified point of execution. Where a required value is unknown the candidate fails. The first hit and all simultaneous hit bits can therefore be determined uniformly over the payload. The trace proceeds hypothetically after the first hit to prove closure. Actual execution stops at the first hit.

The checker requires a return to the exact entry PC within 256 instructions and rejects shortened PC phase masks. At return, the register and flag guard holds again and the controller is a constant with respect to the payload. Thus the trace establishes a function $f(q)$, positive cost $c(q)$, payload matrix $M_q$, first public tick and hit mask. Load and store effects are computed from the trace. The read mask describes instruction RAM reads before overwrite. Controller and observation dependencies remain separate. Using that mask alone to reorder guest accesses would be unsound.

The source compiler independently obtains rows from source arithmetic on zero and the fifteen coordinate vectors. For any affine map $F$, its constant is $F(0)$ and column i is $F(e_i)-F(0)$. These point values determine the map once the instruction proof has established affinity. The checker reconstructs the full claim and demands exact equality with the supplied data, including the board binding. A cached certificate or edited input cannot change the internal reconstructed law. The separate raw-discovery path reuses the symbolic checker to search entry candidates.

### Why composition works

For two completed returns the state is

$$
(q,x)\mapsto(f(f(q)),M_{f(q)}M_q[x,1]^T).
$$

The last row of every homogeneous matrix preserves the constant coordinate. Matrix multiplication over R is associative. The implementation accumulates terms in unsigned bytes and reduces modulo sixteen. Reduction modulo 256 followed by reduction modulo sixteen is valid since sixteen divides 256. Dot products in the vector application stay within exact small integers.

The controller has at most sixteen states. Follow it until a repeat, recording the transient and cycle. Every recurring entry on the same cycle can reach a common anchor in a bounded number of forward steps. Choose the least numbered cycle state. Apply the prefix to the anchor if affordable, power its full lap matrix, and apply the shorter tail in chronological order. Induction on the binary exponent gives the product of exactly the requested number of laps. No inverse or primitivity property is required. The number of stored powers is logarithmic in laps and explicitly capped. The work can be unprofitable at short horizons.

## Exact cumulative time

Consider an edge of positive integer cost $c$ from $u$ to $v$ in a recurrent controller. For a cycle use the ratio of the lap cost to the number of returns, reduced to $p/d$. Propagate signed potential changes $dc-p$ and normalize each component's least offset to zero. An inconsistent assignment fails that graph test. On a deterministic cycle the sum around the lap is zero, so the assignment exists. The implementation solves a cycle after charging any transient separately.

Let $W$ be the range of offsets. Summation gives

$$
dC(n)=pn+h(u_n)-h(u_0).
$$

If $W<d$, divisibility implies $C(n)=\lceil (pn-h(u_0))/d\rceil$. The greatest affordable number of completed returns at integer budget T is

$$
N(T)=\left\lfloor\frac{dT+h(u_0)}p\right\rfloor.
$$

Hence the clock index needs one integer division on a qualifying cycle. Computing payload powers and reconstructing the residual still require work.

For the converse, assume every vertex has an incoming and outgoing edge, all graph walks are valid and arbitrarily continuable, $p\ge d>0$ are coprime, and this particular formula works for every start and budget. Time zero implies $0\le h(u)<p$. After an edge costing c, use budgets $c+j$ for every nonnegative integer j. Subtract the first completed return. The resulting floors have numerators $dj+dc+h(u)-p$ and $dj+h(v)$ over the same denominator p. The residues of $dj$ visit every class modulo p. Two different integer offsets disagree when the larger numerator lands on a multiple of p. Thus $dc+h(u)-p=h(v)$. Budget $c-1$ forces $h(v)<d$. Every state has a predecessor. This establishes necessity for this precise decoder on the stated graph. A finite horizon or an overapproximation can admit other valid strategies.

For wider potentials, put $z=dT+h(u_0)$. The result lies within

$$
\max(0,\lfloor(z-W)/p\rfloor)\le N(T)\le\lfloor z/p\rfloor.
$$

The left endpoint is affordable even at the most expensive final offset. The right follows from nonnegativity. Exact cyclic prefix costs are strictly increasing, so a bracketed search is valid. The interval width is at most $\lceil W/p\rceil$. BigInt multiplication and division depend on bit length.

## Stops and interventions

A full transient plus one controller cycle covers every reachable controller value. The first public hit in that list determines the stop for every future query from this entry. If the budget reaches it, consume only the quiet completed returns before the hit-containing return and replay through its first hit. Otherwise consume all affordable returns and replay the shorter residue. A return-count request uses the same hit check against the requested number of returns. A hit on the last instruction of a return is inclusive. The scalar replay must reproduce the predicted hit and exact elapsed ticks.

A bridge into the guard executes actual instructions and checks for publication. Failed bridges are discarded. The original state remains intact for fallback. Equality of the reply at an intervention implies equality after any identical state edit. Reapply the entry proof to the edited state or select another route. Induction on successive interventions yields the same observable history.

For connected sources the emitted clock is the prefix count of certified returns. A divider counts the selected parent pulses. A gate reads the requested repeating selection word. Unidirectional links allow establishing those clocks independently of bus activity. All source states are materialized at the bus stopping time. The implementation checks equality of each reported source count with the return clock. [Fabric](Fabric.md) gives the separate private delivery, dynamic sampling, tie ordering and board proofs. [Factory](Factory.md) gives the process-level epoch and observation arguments.

## Falsification

`tests/clock.js` enumerates 21,844 schedules and all rotations and integer deadlines in one lap, including the independently searched phase-offset criterion. `tests/structure.js` checks an earlier ROM independently of the source language. It verifies a full period by direct execution and rules out smaller divisors by testing division by each prime factor. It checks 256 very distant interiors by the resulting period and detects 120 errors when phase is dropped. It also tests order-sensitive intermediate observations.

`tests/laws.js` alters cost, next controller, memory masks, every coefficient column, first event, binding, observation and guard fields. The rebound instruction mutation forces the checker to inspect semantics even with updated ROM metadata. `tests/wide.js` derives complete lap images on a point basis from dense execution and uses left-to-right composition. This oracle depends on affinity and uniform control timing but does not consume the production matrices. `tests/connect.js` steps both producers individually through each message, comparing every returned state and count, including same-tick interventions.

A passing computation experiment establishes evidence within its domain. It cannot establish that every future program has a compact law. Exact refusal and resource limits remain part of the API.
