# Checking irregular coordination

Run `node tests/oracle.js` in the Cadence directory after building the native module. This runs fixed cases and 32 development draws. Run `node tests/oracle.js SEED 256` to replay a recorded campaign. Preserve the generator, compiler, comparisons and decision rule before drawing a fresh seed. The fixed cases and development seed are public regression tests. The new seed supplies fresh inputs from known families.

Every requested case must complete, match the references assigned below and preserve the inputs. An unexpected refusal, discrepancy or failed negative control aborts the campaign. Timing plays no role in these checks.

## A separate event calendar

The reference in `tests/oracle.js` reads Chronicle's normalized configuration. For each pulse source of period $p$ and phase $h$, define

$$
N(t)=\lfloor(t+h)/p\rfloor,\qquad T(k)=kp-h.
$$

For an interval $(a,b]$, enumerate indices $N(a)+1$ through $N(b)$. The inequalities $a<T(k)\le b$ hold exactly for those indices. Group the selected absolute times by tick and cell, then sort the distinct ticks. This calendar includes service and feed pulses with their gates closed. Times and indices are BigInts. The comparator uses the sign of the exact difference. Bounded cases limit each stream to 100,000 entries. Calendar pulse costs use exact integers within the safe range, then convert to BigInt before adding boundary corrections.

At a service pulse with packing enabled, choose the occupied lane at minimum forward cyclic distance from the cursor, using all queues at entry. Advance the cursor past the selected lane, or accumulate an idle service if every queue is empty. For lane $i$, write $u_i$ for its selection bit, $f_i$ for its raw feed bit, $e_i$ for its enable bit and $c_i$ for its capacity. The simultaneous result is

$$
v_i=q_i-u_i+e_i f_i,\qquad q'_i=\min(c_i,v_i).
$$

A blocked feed has $v_i>c_i$. A rising full event requires $q_i<c_i$ and $q'_i=c_i$. A simultaneous replacement in a full lane leaves the full flag high throughout the observable transition. Each tick commits all cells before a watched stop, with all matching lanes in increasing index order.

Over the actual elapsed interval, let $D$ count raw service pulses and $A_i$ count raw feeds by rank differences. The reference reconstructs the final bus from its initial value plus $8D+\sum_i(2i+1)A_i$ modulo 16. It also requires both conservation identities

$$
\Delta q_i+\Delta\mathrm{blocked}_i+\Delta\mathrm{shipped}_i=e_i A_i,
\qquad
\Delta\mathrm{idle}+\sum_i\Delta\mathrm{shipped}_i=\mathrm{packing}\cdot D.
$$

Edits delimit intervals of constant gates.

## Independent routine and clock accounting

The clock model counts the paths in the frozen Foundry cell routines. Its constants depend on that lowering. A lane with capacity $c$ has $w$ hexadecimal digits, with occupancy padded to the same width. A summary costs $w$ calls and

$$
S(q)=13w+\#\{j:q_j\ne 0\}+\#\{j:q_j\ne c_j\}
$$

clocks, where the subscript here indexes digits. Each digit computes an XOR in five instructions and two selections taking four instructions each plus one for each nonzero predicate.

* Each service invokes a signal for five clocks and one dispatch per lane for 29 clocks plus the selection bit.
* Service or feed requires one prestate summary for the lane. A coincidence shares that summary.
* Each raw feed invokes signal, admission and edge detection for 35 clocks in three calls, plus one poststate summary.
* A raw feed or a selected departure invokes one adjustment per digit, including replacement and disabled feeds. An adjustment costs 40 clocks plus its outgoing borrow minus its outgoing carry.

Define $P(q)=\sum_{j\ge1}\lfloor q/16^j\rfloor$. For a unit increment each changed floor rises by one exactly when a carry crosses that boundary. A decrement reverses the sign and counts borrows. A zero net change produces neither. Valid queue bounds exclude carry or borrow out of the entire word. Thus an adjustment costs $40w+P(q)-P(q')$, and all corrections telescope to the two endpoints of each lane. The checker uses no Cadence timing table.

For bounded queries the harness calls frozen Foundry's `direct` and checks state, hit, routine count and clocks, including equality to its literal ID4 step count. It checks Chronicle's automatic result for state and hit, and Chronicle's scalar result for durations through 4,096 ticks. These tests share the application contract, configuration normalization and the frozen instruction semantics. They check scheduler and accounting equivalence within that scope.

## Very long intervals

Eight fixed queries use independent long-interval constructions. Short versions of the same families also run through the sorted calendar and literal Foundry. The wide versions omit literal stepping. Chronicle automatic checks seven of them. Foundry's accelerated path also checks the synchronous and single-live-lane cases.

* **Stationary service.** With packing disabled, each enabled queue grows by the smaller of available space and raw feeds. With packing enabled, all lanes in this family are empty and disabled, so every service is idle. Charge summaries at each occupancy through the next growth tick inclusive and aggregate the constant tail. To count shared summaries, enumerate feed indices modulo the service period, bounded by 1,000 in this reference. Adding that period to the feed index preserves coincidence since it adds an integral multiple of the service period to the tick. Quotient and remainder give the exact multiplicity of each residue.
* **Synchronous replacement.** Each enabled lane starts full and feeds on every service, by period divisibility and phase alignment. Every service replaces its departure, so the occupancy vector is invariant. A cyclic quotient and remainder give the exact number shipped per lane. Every excess feed is blocked. A full watch must remain silent.
* **Single live lane.** For feed periods 17, 23 and 29 against a service period of 23, a second disabled lane still pulses every seven ticks. Run the calendar through twice the product of the periods and then one further product. Require identical cursor and occupancies across the last span. All phases recur, and the gates remain unchanged. The bus and counters never steer the next choice. Induction permits scaling their increments and both work totals, followed by calendar evaluation of the residue.
* **Projected rotation.** Ten enabled lanes start full and two disabled lanes start empty. Consecutive visits to the same active lane are 170 ticks apart under round robin. Each enabled feed period is at most that spacing. At a departure, a simultaneous feed restores the queue immediately. Otherwise the next feed comes strictly before the next visit, including at equal periods because an unaligned feed retains its phase. Induction keeps every assigned lane full at entry. For each lane, tick through the prelude up to the instant before its first assigned visit and then one common period of that lane's feed and the rotation. Verify return of occupancy before scaling and tick through the remaining fraction. Disabled lanes also incur pulse costs. The final cursor follows from the last assigned visit. The long case at $2^{256}+16827$ ticks uses this local construction and a split check. Its joint period exceeds the practical budget for the host reference.

The largest stationary and synchronous horizons have 4,096 bits. Logical work may require additional bits.

## Coverage and receipts

The one-tick sweep enumerates eight pulse masks, six occupancy pairs, two cursor positions, eight gate settings and four watch modes, yielding 3,072 cases. Additional fixtures exercise digit boundaries, long intervals straddling $2^{36}$ ticks, ties, gate changes, shared input objects, declining stock, equal-rate blocking before the first visit and period perturbations around the rotation spacing. Invalid inputs include a counter overflow during a transition. The suite requires 26 range failures and detects ten deliberate corruptions of returned state, hit and work. These controls test the comparator's sensitivity to those changes.

Each draw consumes little-endian 32-bit words from successive SHA-256 digests of JSON arrays containing the seed string, draw index and digest index. Rejection of the incomplete high interval precedes modular reduction. Eight cohorts cycle through small periods, forced coincidences, prime choices, widely spaced periods, tightly clustered periods, sparse pulses near a billion ticks, shared factors and a full 16-lane cell. Draws vary absolute time, phase, capacity, existing counters, occupancy, bus, cursor and gates across one to three cells.

Each draw checks a complete unobserved interval and its split, a watched interval, a lane toggle and subsequent watched run, then a packing toggle and another watched run. For every hit, stop one tick earlier with the same watch, require silence, then execute one tick and compare the hit, final state and summed work. Every split requires the same final state and additive routine and clock counts.

The JSON receipt counts primary queries, reference comparisons and extra checks separately. The direct instruction sum covers primary literal calls. The SHA-256 digest covers the normalized configurations and, in call order, each primary input state, duration, watch and expected result. BigInts serialize as decimal strings with a trailing `n`. The digest supports exact replay of this test stream. General validity outside these cases rests on the scheduling proofs and their explicit guards.
