# Direct decoding by ordered local paths

## Contract

The compiler first proves a table by tracing every local nibble input for each reachable handoff. At a stage boundary it knows the complete earlier RAM prefix, the entry PC up to the proven ROM symmetry and the invariant upper registers. It treats incoming scratch register R0 and flags as unknown. A read of an unknown scratch value or untracked RAM fails the proof. Each certified row includes the local successor, the post-feedback RAM prefix, return or handoff, clocks, PC displacement, R0, preserved and assigned flag bits, wire counts and whether any public observation occurred. Each complete return has length from 1 through 256. The direct decoder depends on this trace proof. Its structural checks alone cannot authenticate a supplied table.

Order the distinct owned digits from the entry stage up through the terminal stage. Require one incoming context per stage. For each nonterminal stage require a unique continuing input p. Every other local input must reach p by iterating its own terminating successor function. Following successors for at most 16 steps proves reachability or finds a disjoint cycle. These conditions permit many-to-one maps. At the terminal stage every local functional graph is eligible. For a seed choose the least vertex on its eventual directed cycle as marker p. For a nonterminal the continuing input itself is the marker.

## Composing a return

Give each ordered segment a summary of complete returns, clocks, wire counts, PC displacement modulo 256, scratch patch, and a possible prefix preceding its first publishing return. Add counts and displacements, select the last R0 write, and compose each flag as identity or constant in execution order. In mask form a patch acts by `(flags & keep) | bits`. For A followed by B, keep becomes `A.keep & B.keep` and bits become `(A.bits & B.keep) | B.bits`. For a publishing segment retain the first prefix in A, or add A to the prefix in B. Empty segments act as identity. These operations compose actual state updates, hence associate.

Suppose all lower digits are at their markers and digit i has input x with a terminating row. The execution visits each lower stage on its unique continuing row and ends at i. Concatenating this fixed prefix with the terminating row gives one edge E(i,x). The last row records the exact new lower prefix m and successor f(x). A publication anywhere in this edge sets its safe prefix to zero complete returns and zero clocks. We will replay that return up to the first public instruction when needed.

## Induction on stages

Write R(i,x) for the path from lower digits at markers and digit i at x to all these digits at markers. Set R(i,p) to empty. A lower vector v reaches its markers by concatenating R(j,v[j]) in increasing order of j. Call this ordered product D(v). Its construction uses already proved lower stages.

For x away from the marker, form B(i,x) by taking E(i,x) then D(m). This changes digit i to f(x) and restores every lower marker. The lower recovery stops before a handoff to i. Higher digits remain untouched. Thus R(i,x) equals B(i,x) followed by R(i,f(x)). The base case has empty lower recovery. Local reachability proves termination of the recurrence in at most 15 blocks. This proves D for one additional stage, including exact ordered scratch effects and counts.

The head H is D of the starting vector. From the full marker, concatenate terminal blocks B along its directed cycle until the terminal marker returns. Call the resulting lap W. Every complete trajectory factors as H followed by repeated W, up to any public stop. The marker vector appears once in a lap. Its first return gives the minimal eventual RAM period. The PC can advance by a nonzero displacement per lap. The scratch patch of any nonempty lap is idempotent by the bitwise identity-or-constant rule and the known last R0. Thus applying a positive number of complete laps scales additive quantities and applies the scratch patch once. The Context grammar computes full architectural orbit metadata separately.

## Inverting clocks or returns

Choose either positive block weight, clocks or complete returns. If the first publication is reachable, obtain its safe prefix from H or from H followed by W. Clip the requested weight to that prefix when necessary. If H fits, consume it and use one quotient by the weight of W for the whole laps. This leaves a prefix of H or of a single W.

Descend from the highest digit. For a seeded path, if the remaining budget lies in D of the lower seed, keep the current digit and descend into that lower seed. Otherwise consume that D. A lap starts with all markers. At this point a table of strictly increasing local block prefix weights selects the largest fitting prefix. Consume that prefix and materialize the current local successor. On an exact boundary the lower digits are the markers. Inside the next block, either the edge fits and descent continues from its new lower vector, or the remaining clocks lie inside that one return. Full-return queries always fit an edge when at least one return remains. Each descent fixes one more digit permanently. This proves the decoded boundary, its cumulative costs and all scratch fields by induction.

A partial edge uses dense execution from the decoded state. When clipping at publication, replay until the requested clock or the first public instruction, including simultaneous wires. A return query allows the maximum certified return length and the public stop enforces the endpoint. Both cases need at most one scalar call of at most 256 guest clocks. Zero budget preserves the entire incoming state.

## Bounds and instrumentation

With d digits there are at most d local searches. The first-marker path has at most 15 blocks and a full terminal lap has at most 16. An upper midpoint search over 16 or 17 prefix positions takes at most four or five comparisons respectively. This gives at most 4d + 1 local comparisons, and at most 6d + 3 weight inspections including the head, lap, lower prefixes and terminal edges. At d = 16 these bounds are 65 and 99. The decoder uses zero repeated whole-horizon probes. These counts exclude clipping, lazy table construction, copying and vector arithmetic.

For local alphabet size a = 16 and w wires, eager lower-prefix summaries take O(a d² (w + 1)) arithmetic and storage in a straightforward bound. Cached per-seed local prefix tables add O(a² d (w + 1)). A prepared query can still build missing paths, construct a seed prefix, apply ordered patches and scale counts. BigInt quotient, multiplication, comparison and output costs depend on operand bit lengths. The bounded number of local decisions supplies no constant wall-time guarantee.
