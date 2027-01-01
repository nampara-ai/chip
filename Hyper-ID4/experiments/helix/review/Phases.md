# Where the 32,768-batch search ended

This is a follow-up to the first blind draw. It uses the original literal tick interpreter and meshes. The experiment changes neither the compiler nor its scores. The question is whether every payload must wait for all the other delivery phases to return before it has a repeatable operation schedule.

## Separate timer and delivery periods

Assume the [Helix machine contract](../sdk/Feedback.md). Constant payload updates cannot influence a timer, a pulse or a jump. Therefore the row, age and selector residues of jump wires alone determine the next completions, pulse increments and jumps. Execute an entire simultaneous batch before comparing keys. Induction shows their first repeated key determines a periodic suffix of the clock. Here and below, comparisons take place at the origin and occupied ticks.

Write B for the beginning of that suffix and P for its duration in ticks per lap. Let the complete lap contain N occupied ticks. For an outgoing link e, let its divisor be d and let its source emit m pulses per lap. Its selector residue increases by m modulo d. The fixed phase cancels when comparing two residues. A return after k laps requires d to divide km. Dividing through by the greatest common divisor shows that the least positive such k is

$$
r_e=d/\gcd(d,m).
$$

This also covers m equal to zero. A jump link has order one by construction. At every lap boundary, the same shift governs the pulses leading up to any particular relative tick inside the next lap. Restoration of its starting residue therefore restores every delivery position on that link.

The first duplicate of the full control key arrives after the prefix and R laps, with R the least common multiple of all the orders. To see minimality, project any duplicate to the reduced key. The projected orbit has a simple path followed by a simple cycle, so both occurrences are on that cycle and their separation is a multiple of P. Every cyclic rotation of a full lap contains the same source pulse totals. Consequently the number of laps must be divisible by every order. R laps suffice, starting at B.

For a receiver i, let Rᵢ be the least common multiple restricted to incoming links, with empty value one. Every row completion and ordered incoming command at i repeats after RᵢP ticks on the suffix. Declaration order survives because each selected list is the same subsequence of the original list. The resulting payload map may change the digits. The [existing lifting theorem](../sdk/Feedback.md) applies to this repeated local operation list. A separate compiler could evaluate these maps per receiver. Wire totals still use the source pulse quotient, and watches still use the common clock. The proof concerns machines with constant commands. Payload-driven jumps or data-dependent message contents would require new arguments.

## Measured consequence

[The diagnostic](limits.js) regenerated all 32 meshes from the published seed and verified the original input digests. It walked every tick through the predicted first complete key return, checked uniqueness before that return, then independently compared two successive local schedules at every receiver. It compares tick offsets, completed row numbers and ordered wire indices, including zero-write and tied ticks through the timestamped lists. Across 201 receivers there were 147,893 occupied local batches in the first copies. [All results](../evidence/limits.json) matched. Eighteen meshes had R greater than one. In one mesh the maximum individual order was strictly below R.

That mesh was index 77. Its first reduced repeat connected batches 10,183 and 15,264, at elapsed ticks 12,315 and 18,434. Thus N was 5,081 and P was 6,119 ticks. Of 24 links, 16 governed jumps. Two payload selectors on different destinations had respective orders three and two. The joint control search requires 10,183 + 6 × 5,081 = 40,669 batches, ending at tick 49,029. The longest local schedule including the prefix spans 10,183 + 3 × 5,081 = 25,426 global batches.

This gives a specific route to reducing discovery work. The count describes a horizon. Total work depends on the implementation. Local tape storage, low-state discovery, arithmetic budgets and the cost of checking the proposed law still need measurement. Helix declined this mesh. A separate frozen experiment would be needed to score a replacement strategy.
