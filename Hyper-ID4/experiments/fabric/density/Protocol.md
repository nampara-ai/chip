# Measuring the cost of public interactions

Freeze [the driver](sweep.c), [the checker](verify.py) and the fabric implementation before collecting charged times. The fixture is a development workload. Untimed development established significant replay when placing the publisher last and motivated the adaptive ordering control. The sweep measures that intervention on the motivating workload. It has no held-out claim.

## Design

Use a fixed horizon of 16,384 shared guest clocks and a maximum scheduling window of 384. Six pairs and one publisher have 13 private links and 13 processors. Each pair uses the delay-loop ROM with delay $m$ from one to six, different initial low digits and the same initial phase. Number the twelve pair members starting at zero. Member $i$ starts with low digit $i$, delay $1+\lfloor i/2\rfloor$, register one equal to one and all other architectural fields zero.

Each store at low digit zero transfers four times the stored value plus one to its partner by modular addition. Both observations use pre-delivery values. An update from low digits $x,y$ gives $x'=x+4y+6$ and $y'=y+4x+6$ modulo sixteen. Pair store times are multiples of $3m+4$ minus one, independent of the communicated values. The publisher counts modulo 256 and copies one minus the accumulator modulo sixteen to digit two on its own low store. This transfer and all twelve other links stay fixed. Its $j$th low store, numbering from zero, occurs at

$$
t_j=3+5j+3\lfloor j/16\rfloor.
$$

The observed low byte then equals $16\lfloor j/16\rfloor+((j+1)\bmod 16)$ modulo 256. The high-digit carry follows the store. This yields 3,159 low stores, and 18,895 total link firings including both directions in all six pairs. The physical inputs to every guest instruction remain identical across the sweep.

Ten filters vary the rate of public callbacks. The silent case publishes nothing. The other nine publish at low stores satisfying a mask of $k$ low one bits, from eight down to zero. All ten watches including the dedicated private link trigger remain installed. Only the publication mask changes. The host records every boundary and resumes to the original horizon with no edits. One order places the publisher first and one places it last. This tests host observation density and scheduling order at fixed private interaction density. The publisher is a separate component. Additional inter-group dependencies or expensive host callbacks would change the economics.

## Comparators and measurements

Compare a direct C implementation specialized to the pair and publisher rules, one flat group with cycle detection, partitioning without folding, partitioning with local folding, and adaptive ordering with local folding. All four general modes use ENGINE_AUTO with one engine per ROM, initialized anew in each timed sample. The direct control executes every instruction, uses pre-route values explicitly and evaluates the single selected public filter. The direct control and fabric all write the complete state of every device at every host return.

Run with GCC at O3 on one pinned logical CPU. Iterate silent through dense filters, publisher first then last. Rotate the order of the five methods by scenario index and round. Keep round zero as warmup. Report medians of rounds one through five. Include runtime allocation, topology construction, queries, public snapshot copies and teardown. Record construction separately within that cost. The small checks on API success, progress and saturation remain timed. Fixture generation, initial port copying, trace buffer allocation, oracle generation, comparison and reporting stay outside. The monotonic wall interval lies inside the thread CPU interval. Timings have no pass threshold.

Require complete equality with a direct reference at every public boundary or exhaustion, including every port state and mask, elapsed clocks, signaling count and cumulative link firings. Corrupt four fields independently in a warmup copy and require detection. Require work accounting with speculative replay charged separately and committed folding only. Run the independent Python interpreter against the full C reference trace in canonical order and verify analytical times and route counts. Check the archived timing ledger and inject damage including time fields, method rotation, work counts and terminal state signature. Save the CSV and repeatable audit output. The audit omits timed repetitions and zeroes time fields for exact release versus sanitizer comparison.

A development run of the Python interpreter rejected the first draft of the analytical times at clock 86. A carry takes eight clocks and a regular update takes five. The verified formula above adds three per carry. The arithmetic correction preceded the measurement freeze. Firmware and wire rules remained fixed.
