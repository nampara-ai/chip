# Paired evaluation of programs with backward writes

These are fixed development workloads. The unseen program campaigns use separate data. Freeze this protocol, [fixtures and references](fixtures.js), [driver](race.js), [ring checks](rings.js), [Makefile](Makefile), the compiler and its earlier dependencies before timing. Keep every trial, including warmup, and disclose any post-freeze changes. The development command runs semantic checks without timers. Its scorer exercises injected faults with consecutive integer timestamps as synthetic test data. It emits no measurements.

## Programs and controls

Each board advances through a shuffled RAM order. A digit activation uses six instructions on a continuing path. The final active digit also executes the return ladder with one additional jump per ancestor. Private wires count stores. Update paths and addresses come from the byte image and interface descriptors given to each compiler.

| Name | Structure | Feedback |
| --- | --- | --- |
| gain | Eight pairs, mask 2 and step 5 | At the second store add eight times its result plus eight to the first digit. |
| toggle | Eight pairs, mask 4 and step 13 | XOR the first digit with eight times the second store result plus twelve. |
| copy | Eight pairs, mask zero and step 7 | An explicit third store copies the second result to the first digit. |
| triple | Two triples surrounding five pairs, mask 2 and step 5 | As in gain, from the last digit in each group. |
| visible | Eight pairs with the gain update | Publish the eighth digit's store, including simultaneous feedback on that clock. |
| ring8 | Eight-stage carry chain | XOR the eighth store's output into the first digit. |
| ring16 | Sixteen-stage carry chain | XOR the sixteenth store's output into the first digit. |

The grouped examples compute the current digit XOR mask, add the step modulo sixteen and proceed on unsigned overflow. Every group has a reachable recurring change to its first digit from a later digit. The ring examples increment each digit by an odd step and proceed on zero. The [ring argument](#independent-ring-calculation) establishes their exact return period. The last digit on each ring updates in the original state's first round. Changing the step can delay the first feedback beyond the ordinary budget. The wide tests cover it explicitly.

## Collection

Use Node 24 on one Linux logical CPU, OMP_NUM_THREADS=1. For each program measure these four requests, one new plan per method and request in each trial.

| Kind | Target | Methods |
| --- | ---: | --- |
| Complete returns | 4,096 | Cascade, dense Dispatch, Feedback |
| Instruction clocks | 65,537 | Cascade, dense Dispatch, Feedback |
| Complete returns | 2⁴⁰ | Feedback |
| Instruction clocks | 2⁴⁸ | Feedback |

Cascade must reject the cross-stage write in its own certificate and execute via frozen Weighted. Record any saturation and subsequent handoff. Dense Dispatch receives the exact clock count from the oracle, which grants it the cost calculation for free. Check one dense step per clock. Require the anticipated groups or renewal method on every Feedback call. Visible stops at its first publication regardless of the larger request. Report this case separately from completed long workloads. There is no comparison time for the two large budgets.

Each plan receives five calls with the same requested budget and independently supplied states. First use the original state, then repeat it, then change the last logical digit by XOR with nine, then change the first digit by XOR with eleven, then increase R1 by two. Each edit starts from the original state. A high edit can leave all visited addresses unchanged. The parameter edit changes the transition and can force a new proof.

Rotate board and request order. Keep one warmup block followed by six measured blocks. On each paired case use all six method permutations, once each in measured blocks. Record nanoseconds from process.hrtime.bigint at the start of construction, after construction and after each answer. Exclude module imports, fixture generation, independent schedules, semantic validation and output encoding. Include lazy preparation in the first response. Fresh means construction through first response inside a running process. Same means immediate reuse. Total includes construction and all five responses. Report medians, relative median absolute deviations and extrema. Divide each comparator's span by Feedback's span from the same trial, then summarize those ratios. Collect timings without rejection thresholds.

Preserve input descriptors, states, complete expected answers, a digest per response, execution work and timing boundaries. Check full replies including every flag, wire count and public bit. Compare the supplied inputs after each plan. Check mode-specific work and total accounting. Weighted saturation can include a delegated suffix in its partial counter. In that case check endpoint equality and actual work separately. Verify ordering and the full input ledger, reject deliberate mutations, and replay each distinct method and case without timing. The local digest detects accidental damage. A hostile recorder could falsify a clock and recompute its digest.

## Independent group calculation

A privileged reference knows the programmed partition. One arithmetic transition on a packed pair or triple advances its digits until the first absent carry or the end, then records a successor and counts of visits and outgoing carries. A table for twice as many updates composes two copies of the previous table, starting the second lookup at the first result. Counts add. Induction gives exact tables for powers of two. Decompose the requested visit count and propagate the final outgoing count to the following block. The first digit charges six clocks per activation, all others charge seven, including their shares of the return ladder. Direct-copy stores also increment the first store counter. Bound the visit count by 2⁴⁸ divided by six, rounded down. Forty-six levels suffice. Even 111 clocks per round times that bound stays below 2⁵³. Binary search finds the largest complete quiet prefix subject to the deadline and publication constraint.

The reference executes the final complete round and any partial instructions using the frozen dense CPU to recover scratch fields. Each round starts with a load, then the addition sets every flag, allowing a fresh incoming scratch value. The earlier CPU is shared with the compiler's scalar suffix. Independent arithmetic covers the long prefix and total cost. Dense full runs check all short requests.

## Independent ring calculation

For width w, the step k is odd. Multiplication by the inverse of k modulo sixteen converts each digit to its phase. In these coordinates an activation increments a digit by one and proceeds exactly at wrap. Let P be the integer formed by the phases in increasing significance, M = 16^(w−1), and h the terminal phase. The first terminal activation occurs after M − (P mod M) rounds. At that instant the lower digits are zero. The terminal wire writes its updated value back by XOR. In phases the lowest digit therefore restarts at (h + 1) mod 16.

Each subsequent interval lasts M minus the current terminal phase. Over sixteen intervals every restart phase occurs exactly once. Their sum is 120. The resulting period is 16^w − 120 rounds. Every steady return must pass through a multiple of sixteen terminal changes to restore the terminal digit. Between changes the lower position strictly increases. With the terminal phase fixed, each steady position occurs once per sixteen intervals. This proves minimality. An initial lower position before its restart can create a transient.

For n rounds let t be the number of terminal changes. Compute t by removing the first interval, whole periods and up to fifteen remaining intervals. A restart at zero adds the terminal phase to the lowest digit with no extra carry. Thus the adjusted increment m equals n plus the sum of the t restart phases. The packed phase becomes (P + m) modulo 16^w. Digit zero receives n visits. Digit j above it receives floor(((P mod 16^j) + m) / 16^j). The same six and seven clock coefficients apply. The reference computes these formulas with BigInt and checks the terminal count independently. Binary deadline search and a dense suffix recover the full state.

The supplemental [wide test](rings.js) covers all widths four through sixteen, every odd increment and two initial lower patterns. For each of the 208 inputs it checks the earliest recurrent boundary, period clocks, per-wire totals and endpoints around first activation, full period and a visit count above 2¹²⁸. It also checks deadlines immediately before, at and after the corresponding complete returns. These checks use fixed test inputs and are outside the measured trials.
