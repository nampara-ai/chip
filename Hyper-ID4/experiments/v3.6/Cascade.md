# Exact evaluation of a cascade

## Certificate

Cut a first return to the chosen PC into an optional straight-line prelude and visits to distinct local fields in a single order. Each path through a stage either returns to the chosen PC or enters the same next stage. Each visit costs 1 through 255 instructions. The compiler checks all 16 inputs to every stage, including invalid digits of a mixed-radix encoding. A path with no observed exit within this limit rejects the candidate. Jump instructions count even when their architectural data effect is empty. A stage may retire without emitting. The last stage always retires.

A RAM stage begins with a load and writes only the local slot and R0. A later load starts a new stage. A register stage begins with ADD or SUB. Another such destination starts the next stage. Register stages reject all loads and stores. Register reads in either case use the local argument or a guarded register. A completed scan rejects a guard overlapping a written cell, including prelude writes. A scalar walk of up to 256 clocks supplies candidate literals. Correctness follows from the emitted equality checks at each entry and the no-write rules. A different starting PC or initial state can change eligibility.

Z is defined by the entry instruction. A JC must have a preceding local definition of C. The first stage on every path also executes arithmetic that replaces all flags. MOV and immediate loads leave the prior flags intact. These checks prove by induction over each trace that the path, clock count, updated field and emitted event depend solely on the local argument and the checked constants. This is why a single concrete run for each input is exhaustive. Dependence through an unexamined RAM read, an alias, or an inherited branch flag would invalidate that inference.

## Iterating one local machine

Let f, h and w denote its next value, continuation bit and positive instruction count. For each start x follow f through the first repeated state. Let a be the transient length and b the length of the resulting cycle. Then a+b ≤ 16. Record each distinct state and prefix sums W and H, including zero. A lap has totals L = W(a+b) − W(a) and E = H(a+b) − H(a).

For n < a use q = 0. Otherwise q = floor((n−a)/b). Put j = n−qb. Removing q complete laps from the path leaves exactly the stored prefix j. Therefore the answer is

    state = f^j(x)
    clocks = qL + W(j)
    events = qE + H(j)

This includes non-invertible maps, a transient ending at a fixed point, zero events, all events, multiple emissions per lap, and different durations for visits to the same stage with different inputs.

Feed the event count to the next machine. By induction this gives precisely the number of visits reaching each stage. No other stage modifies its field. Order within the stage matches scalar execution, so its output field is exact. Add the stage costs and n times the prelude length. Positivity gives a strictly increasing total C(n). Binary search with upper bound floor(B/(1+prelude)) locates the largest affordable number of full rounds. The upper midpoint cannot exceed that bound. Each probe examines at most 16 digit records. There are at most 64 probes.

a, b, E and H fit in a byte, a lap costs at most 4080, qE+H(j) ≤ n, and qb ≤ n. At most 16 stages and 255 prelude instructions give a bound of 4335 clocks per traversal. A 128-bit unsigned accumulator holds every probe through a 64-bit budget. Narrow the debit only after establishing affordability. Distinct field masks ensure materializing the result cannot change a later input.

## Reconstructing history

The analytical part updates only the driving fields. Reserve h complete ordinary traversals, followed by the incomplete tail. A short query executes ordinarily. With no prelude h = 1 because the first stage kills incoming scratch and all flags. For the RAM case the prelude may write other memory and registers, never a driver or guard. No branch in the prelude consumes a flag. It runs for a fixed number of instructions.

Compare two states at the same header agreeing on all drivers and unchanged fields. Mark every bit of possible old auxiliary memory or scratch as different. MOV, LD and ST copy difference masks, LDI clears them, NOT retains them, shifts shift them, bitwise binary operations take their union and arithmetic expands any possible difference to a full nibble. Each rule contains every possible actual difference. The main stages see equal drivers, produce equal flags, and finish with equal R0. Clearing its mask is sound. Repeat until the mask vanishes. A mask evolution is a union-preserving reachability map on at most 80 data bits. If any path survives 80 rounds it contains a repeated node. The search conservatively rejects residual dependence after 80.

At the start of the reserved suffix the analytical and real states agree on all required equal fields. By the mask proof the states agree on every bit after h rounds. They also took equal time throughout this suffix. The remaining partial traversal executes ordinary instructions from identical states. Any differences internal to the reconstruction stay private. Instruction tracing or external I/O inside the interval would need a separate observable-event proof.

The returned debit is C(max(0,n−h)). The uncharged suffix has fewer than (h+1) times the certified maximum traversal length at an eligible fast entry. The dispatcher may also execute a reset prefix, guard misses, short calls of up to 32 clocks or instructions leading back to the head. This bound applies to the region, not the search for a qualifying head.

## Specific checks in the laboratory

The up and down register chains each use three digit tables. The countdown uses ten and accepts all sixteen inputs even for digits that ordinarily reload at five. The shift/XOR prelude loses the old auxiliary nibble after four left shifts. On the archived 24-byte witness the fourth table learns ((u XOR R1 XOR R2) + R3) modulo 16 for its guarded constants. Starting from reset, 4095 visits to the first digit cost 5(4095+255+15) = 21825 clocks. The three setup clocks and a final 21-clock round give the sensitive stop at 21849. The ordinary packed arithmetic recognizer remains ineligible.
