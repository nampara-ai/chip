# Reusing a transition with changing observations

[Runtime](runtime.c) · [First-event proof](../events/Proof.md) · [Composing groups](Tree.md)

## Contract

Hold the ROM fixed. An architectural step fetches the opcode at the old PC and produces the new RAM, registers, flags and PC. All matching uses that opcode and the new state. Each watch is a conjunction of selected bit equalities. The caller observes the first positive clock at which any watch matches and the bit mask of every match at that clock. The query includes its last budgeted clock. A paused query is a certified prefix. All inputs after the prior call, including external state edits, are explicit. The implementation has exclusive access to a runtime and reads a stable input during a call.

## Separating the transition from the observation

At a candidate header fix the input guard and represent the remaining 84 bits by Boolean variables or guarded constants. The program counter is explicit in the symbolic control flow. At any fixed depth and PC each active lane represents one predicate on initial inputs and the corresponding state functions on that predicate. The starting lane has predicate true. Executing the ordinary symbolic opcode, splitting on the appropriate flag, and intersecting each branch condition with the path preserves this invariant. Predicates merging at equal depth and PC are disjoint by determinism. A conditional choice therefore computes the right bits on their union.

Capture each successor before merging, including edges returning to the header. Save its predicate, opcode, destination PC and resulting lane bits. Remove paths upon first return. The corresponding predicates across all depths are disjoint. Their union defines completion. On this union, conditional choices obtain the state and exact positive cost of one return. Exceeding the 256-step or 4,096-lane exploration limit leaves the unreturned inputs outside the completion set. The intrinsic veto rejects those inputs and any return leaving the guard. A resource failure prevents publication of the unfinished summary.

Let $T_k$ and $c_k$ denote the state and cost for $2^k$ complete returns. Let $I_k$ be the intrinsic veto. On accepted inputs the next level composes the state with itself and adds the two costs. Its intrinsic veto includes either half being invalid and the carry out of bit 63 in that sum. The guard also applies at use time. Total Boolean functions outside the valid domain need no interpretation. The veto always covers those inputs.

For a watch union $W$, the level-zero veto $V_0$ is the OR of $I_0$ and every saved edge predicate intersected with the match of $W$ on that edge. Each accepted return has exactly one executed edge at each depth up to its cost, so the test covers every intermediate instruction, including the last. For larger levels use

$$
V_{k+1}(x)=I_{k+1}(x)\lor V_k(x)\lor V_k(T_k(x)).
$$

The first half and second half partition the instruction boundaries of the concatenation. Induction proves that a clear veto implies both the exact state and a quiet interval. If the previous veto is identical to its intrinsic veto, the next intrinsic veto already subsumes both halves. The reduced decision graph provides sufficient evidence via shared node identity. All state and price roots and the original trace stay available when a watch changes.

## Binding, compaction and fallback

A clause covers another if every bit it selects is also selected with equal value in the other clause. This proves inclusion of the second matching set in the first. If each clause in one list is covered by a clause in another, the same inclusion holds for their unions. Testing in both directions certifies identical quiet intervals. The check is sufficient and can miss equivalent Boolean covers. Masked-off constants, duplicate clauses and order therefore need no new quiet certificate. At the first matching instruction the scalar path computes the full bit mask from the caller's actual list. This preserves ordered results even on ties, subsumption and duplicate predicates. Empty lists request a deadline state.

Graph collection starts from all published powers, the trace paths and bits, and every retained binding's published veto levels. Mark transitive children in reverse allocation order. Children precede their parents. Rebuilding in forward order remaps the children first, with the write index bounded by the read index. Remap every root and clear memoized choices. A failed construction has no published root for its partial level. A discarded binding can leave unreachable nodes until the next collection. Removing scratch capacity through trimming keeps all live roots. Failure to restore scratch leaves the compact graph usable.

At execution the previous first-event proof applies with the selected binding's published prefix of levels. Each jump checks the entry guard, veto, price and remaining deadline. A scalar probe or fallback tests every instruction. At most the requested action count of individual steps plus accepted blocks can occur. An early pause leaves an exact state and elapsed time from which the caller may resume with the remaining budget. The only hit can occur at the final scalar step. Cache state, a wrong forecast or an early resource limit can change the amount of progress under a finite action budget. The semantics at each returned clock stay fixed.

This proof uses functional composition and the architectural instruction semantics. It assumes correct implementations of decision graph primitives, the compiler and the processor. The independent interpreter, arithmetic witnesses, changed inputs, failure injection and mutation checks test those assumptions over finite samples.
