# A clock and a transformation for each subsystem

Fix one normalized Mosaic program, a validated snapshot and an interval closed to external edits. The returned observation includes the complete state at the deadline or first requested autonomous mark, its tied lanes, the absolute time, every delivery count and all sorter guest charges. Endpoints include the last tick. A wire command runs after autonomous updates and mark sampling. It cannot create a second mark on the same tick. The guest semantics and the [Mosaic proof](../../mosaic/sdk/Composition.md) are assumptions of this argument.

## What a parent receives

A compiled emitter supplies a pair of nonnegative and positive integers B and L, respectively, and two exact operations in time relative to the starting snapshot.

* R(t) counts pulses on ticks 1 through t.
* S(k) returns the tick of the k-th pulse for k positive, or null for exhaustion.

The pulse sequence following B repeats with period L. Write r = R(B+L) − R(B). Then R(t+L)=R(t)+r for all t ≥ B. A valid period can exceed the least period. The emitter can have a silent tail with r=0. The receiving level can count and locate the selected messages from this interface alone. The sender's payload can continue changing indefinitely within the state width.

For a selector of divisor d and phase p, let h be the initial source pulse total plus p, reduced modulo d. The selected count through t and position of selected pulse j are

$$
C(t)=\lfloor (R(t)+h)/d\rfloor,\qquad T(j)=S(jd-h).
$$

The first equality counts the multiples of d in the shifted interval. Inverting the integer threshold gives the second. Each repeated source period advances the selector by r modulo d. The first positive number of copies returning that residue is d/gcd(d,r). Thus a valid selected period is

$$
P=L\,d/\gcd(d,r).
$$

A silent tail may use P=1. If the selector has one success per billion pulses, direct inversion can find the next selected boundary without visiting the intervening pulses. The checker tests both neighboring counts for every materialized event. Source counters can be arbitrarily large BigInts subject to the upstream snapshot contract.

## Decomposition

1. Remove links certified as Accumulate by the [Mosaic checker](../../mosaic/sdk/Relationships.md). Those certificates cover all peers in the original graph, including commands retained in other layers. Each moved command preserves control and commutes with every transition it crosses. At the final observation apply the certified number of actions, computed from the actual source counter difference with phase. This also covers self-wires and watches.
2. Repeatedly remove an eligible machine with zero retained outgoing edges. Its remaining inputs must all originate on machines and each command must act affinely on the payload or reset the controller. Addition and assignment are affine. XOR by v is accepted when its sixteen table values have the same first difference modulo sixteen. Removing a sink cannot change an earlier component's inputs. Put the extracted machines back in reverse removal order to obtain a sequence of parents and children. Each child's incoming edge list retains declaration order.
3. Each weak component left in the graph is an independent core. The frozen Mosaic checker verifies its entry, recurrence, affine effects and charges. For each export, a literal pass over the prefix and one period records the pulse offsets of the relevant owner. Its one-period pulse count must equal the checked increment. A core's own period can be short while an external selector has a long period. The latter is handled by the receiver. A core receives no retained input from any extracted node.
4. For an autonomous extracted machine the orbit of its control row has a finite path and a cycle. Measuring from the current age yields its lead and period. When the repeated row is the starting row and the machine starts partway through it, advancing a full cycle returns to that same age. The [timed machine](../../mosaic/sdk/Machine.md) supplies exact count, select and state evaluation.

Every retained edge belongs either to a core or to one extracted target. The union with the accumulated edges covers every original link once. This supplies the base cases for induction over the extracted order.

## Compiling a driven machine

Assume all parent pulse interfaces satisfy their contracts. Choose A as the maximum incoming lead and P as the least common multiple of the selected periods. Every incoming command sequence following A repeats every P ticks, including ties in original wire order.

When a reset recurs, choose B as the first such reset strictly after A. At B and B+P the entire ordered batch is identical. Its final reset fixes the same controller row and age zero regardless of earlier control. Payload commands leave the controller untouched. This closes the driven control at the boundary. When no reset recurs, find the last finite reset through A and take the autonomous control orbit starting there. If no reset occurred, use the initial control and age. Increase B to cover both A and the path into the autonomous cycle. Increase P to the least common multiple with that cycle duration. This again proves equal control at B and B+P. The implementation also compares the actual boundary controls.

Enumerate **selected deliveries** through B+P by T(j) for each channel. Merge by time and process each tie in wire order. Add the two boundaries explicitly. Between adjacent boundaries, the machine is autonomous. The old row completes before a simultaneous jump. A jump arriving early abandons the remainder of that row. Neither a jump nor any payload command changes a pulse already sampled on that tick.

In each of the two intervals, starting at zero and at B respectively, store cumulative frames immediately after each boundary. A frame includes row, age, relative round and pulse counts and an affine map on the entry payload. Autonomy over a fixed interval is affine because the row and age determine every branch. A jump preserves the payload. Composition of affine maps (M,u) followed by (N,v) gives (NM,Nu+v) over the integers modulo sixteen. Associativity follows by substitution. Every frame therefore exists for all incoming payloads, including when matrices are singular.

The compiler constructs each map from zero and the unit vectors. The checker replays from a translated origin and each translated basis vector, using its own command implementation. For f(x)=Mx+b, subtraction of f(v) from f(v+e_j) extracts column j exactly over this ring. Equality on those points proves equality on the whole payload domain given the structural affinity condition. The checker also checks the exact control and counter fields, ordered channel IDs, rank immediately before and at the event, the total channel counts and the two endpoints. Strictly increasing times and a unit jump in the count at consecutive ordinals exclude duplicates and omissions. Importing a detached certificate reconstructs the hierarchy under the current program and guard, checks the core certificates and compares the complete object. The validator shares the basic machine powers, count routines and graph normalization with construction. The independent arithmetic campaign below checks another implementation.

## Evaluation and closure

For t>B take n=floor((t−B)/P) and u=(t−B) mod P. Evaluate the prefix, apply the period map raised to n, then the period's partial map at u. A binary search locates the last earlier or equal frame and an autonomous advance completes the remaining gap. Multiply the period counter increments by n and add prefix and partial increments. Positive incoming intervals, deterministic ordering and equal controls prove this rule by induction. The same construction gives R by adding counts. S first checks the prefix, then divides the remaining one-based ordinal minus one by the positive number of pulses per period, and uses the remainder to find the containing frame and its autonomous pulse. A zero period count yields exhaustion. A driven machine now exports exactly the interface assumed by its parent. This proves closure for every accepted finite stack of layers.

For a watch on an extracted machine, S(1) locates the first mark. For a watch on a core, evaluate that core first using its own checked watch. Evaluate all remaining components to the common stopping time. Exact selected counts through this stop include every simultaneous delivery. Cores contribute all guest calls and clocks. Extracted machines retain their declared round and pulse totals. This proves the observation claim.

The guard retains the Mosaic control signature for the original program, including all selector residues, clock phases and cell fields needed to decide future marks. Changed payloads, diagnostic offsets and bus shifts can reuse a law. An incompatible signature invokes a fresh ordinary evaluation. A new program needs new checks. External edits split the queried interval.

## Cost and scope

The compiled size depends on core discovery, the number of selected deliveries in the prefix and one period, and payload matrix dimensions. The compiler charges a global default budget of 4,096 selected events and 262,144 estimated scalar entries in boundary matrices. Limits can be changed within the ranges in the code. They exclude the initial identity frames and other bookkeeping. A period endpoint must fit 4,096 bits. Enumeration can be expensive when streams have many distinct offsets in a common period. A search ceiling or a failed closure produces a fallback. General feedback between arbitrary levels can still leave one large unresolved core.

The period and position calculations use BigInt. Multiplication and division cost depends on operand length. Complete payload powers use the finite-ring exponent bounds in the machine SDK. Query work includes one pass over the components and links, frame lookups, matrix applications and any core residual. The aggregate skipped value is the length of the intersection of the complete-copy intervals across factors, a conservative common span. The evaluator can also compute prefixes and tails analytically. A zero common span is possible even when every factor used useful local laws. Physical cuts count scheduler boundaries including watched core probes. These measures serve different purposes.

## Independent chain oracle

The [depth experiment](../lab/depth.js) produces chains in permuted physical order. The root emits every D ticks. Each subsequent machine receives a divided reset and a payload addition, enters an active row of duration a, emits once and returns to silent updates every m ticks. Active times are strictly shorter than the incoming reset spacing. For a source with first pulse F and spacing L, the receiver's first reset and spacing are

$$
A=F+(d-h-1)L,\qquad P=dL.
$$

The receiver's first output is A+a. This gives every stage's reset times independently. Starting at zero, by A there have been floor(A/m) silent completions, including a tie. Between resets the machine performs its active row once and floor((P−a)/m) silent updates before adding the next bias. This defines a function on sixteen values. The oracle iterates that function until a repeated value and reduces the remaining count using the observed cycle. It applies the same enumeration to the silent function. Direct formulas recover the terminal row, age, round and pulse totals, wire counts and all payloads, including an incomplete active phase. The oracle uses neither engine matrix powers nor engine clock selection. It covers the generated family, while the fixed multi-source tests separately cover feedback, silence, order and clock-phase changes.
