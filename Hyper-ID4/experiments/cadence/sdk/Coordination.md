# From Foundry calls to intervals

## Scope of the claim

Fix a valid [Foundry sorter](../../foundry/sdk/Factory.md), start snapshot and nonnegative tick budget. Within a query the switches are fixed. The observation consists of the full returned application state, earliest requested hit including all tied lanes, and total issued routine calls and ID4 clocks through that tick. The interval excludes the initial tick and includes the final tick. Under the stated resource limits every completed Cadence advance has this observation under Foundry's direct semantics. The argument below is a refinement proof by cases. It assumes the published guest instruction semantics, a conforming toolchain, validated ordinary inputs and correct implementations of the stated arithmetic. The tests separately exercise the implementations.

An external edit terminates the current interval. A request to observe a bus trace within a tick would require a finer contract. Use direct execution and routine traces for instruction-level inspection. An arbitrary untyped ROM has no automatic right to any of these reductions.

## Reducing the guest

Foundry defines six operations. Its compiler emits each ROM, checks its law and measures every legal input by running the scalar CPU. Cadence builds all sixteen parameter values even where a particular factory uses fewer. The resulting 51 programs span 3,404 input rows. Foundry checks the outputs and [the extra pass](../web/costs.js) checks these cost identities row by row.

* Signal, admission and full-edge tests each have a constant cost across their respective domains.
* Dispatch costs a base amount plus a fixed supplement when that lane wins. The first occupied lane in cursor order wins whenever packing is enabled. Disabling arrivals leaves existing parcels eligible.
* Digit summary propagates any occupied digit and equality with the capacity digits. Its cost depends on the capacity digit and queue digit. Write the summed digit cost as $R(q)$ for a fixed capacity.
* Adding an accepted arrival and subtracting a shipment reduces to base sixteen addition with outgoing carry or borrow. Adjustment costs a base per digit plus a coefficient times outgoing borrow minus outgoing carry. [Common settlement](Bulk.md) proves cancellation over every digit boundary.

The builder serializes seven prices and 256 digit prices. It embeds the length-prefixed source bytes of the price pass, ROM emitter, scalar CPU and builder alongside the table. Module loading requires exact source equality. This guards stale builds. The freeze also binds the scheduling code and upstream manifests. Regenerate the native binary from the checked sources. Treat the build environment and binary as trusted. A change in guest semantics requires reviewing the reduction itself.

## Splitting at services

Let the next dock pulse be at b and its period be d. Process the prefix through b minus one. Each subsequent block starts at a dock pulse and extends through the tick preceding the next one or through a nearer stop. An occupancy mask selects the first stock at or above the cursor, wrapping to the lowest occupied bit if needed. At most one shipment occurs. With packing on and no shipment, increment idle. Every service charges its signal, a pre-state summary for every lane and all dispatches. The mask and this service price are updated only for changed lanes. Empty or paused service sequences with no raw arrival can be charged by multiplication because their decisions and stock remain fixed.

For a lane of capacity C subtract its shipment indicator from pre-service stock to give x. Let a be its next raw arrival, p its period and E the current block endpoint. The count k is zero when a exceeds E, otherwise $1+\lfloor(E-a)/p\rfloor$. Growth h equals the lesser of k and C minus x for enabled feeds and zero for closed gates. The final queue is x+h. An enabled lane blocks k minus h arrivals. These formulas follow by induction over arrivals since no other departure intervenes. They also apply to a shipment and arrival on the same tick since a shipment frees its slot for admission.

The first blocked tick of an enabled feed is $a+(C-x)p$. Its first rising full edge is $a+(C-x-1)p$ when x is below C. Suppress the latter when an initially full lane ships and refills at the opening tick. It remains full after every feed in that block. Disabled feeds have neither event. For a shipment watch the stop is the successful dock pulse. For the other watches take the minimum eligible tick across lanes and collect every tie. Truncating the block there preserves the prefix used in every decision. Finish the whole tick, including simultaneous raw arrivals. Resolve the watched cell first, then advance all independent cells to the resulting time. This is valid since decisions read no other cell and telemetry has no control effect.

## Charging a whole block

Each raw feed incurs a signal, admission, edge, digit adjustment and summaries before and after the update. Charge a shipment without a simultaneous feed one extra digit adjustment. Service already paid the pre-summary for a tied feed. Write $J=1$ for a feed tied with the opening service and $I(t)=\sum_{0\le j<t}R(j)$. The additional summary price is

$$2[I(x+h)-I(x)]+R(x+h)-R(x)+2(k-h)R(x+h)-J R(x).$$

The first h adjacent before and after pairs sum to the first three terms. The remaining k minus h pairs are constant. On a tie the service has supplied the actual pre-state price, so remove the hypothetical pre-arrival price computed after the removal. A single arrival admits the same identity by direct substitution.

For each digit place r, the t consecutive integers starting at zero contain complete blocks of length 16r, then complete digits of length r, then a suffix of one digit. A prefix table over the sixteen costs evaluates that digit's integral in constant work. Sum over the capacity's width. The adjustment correction over the whole packet uses the endpoint potential in [Bulk](Bulk.md). Telemetry consists of modular additions of lane weights and service weight eight. XOR of the high bit and addition of eight agree modulo sixteen.

Consequently each processed window needs at most linear work in the number of lanes times their maximum digit width, independent of how many feed pulses occur inside it. The number of windows may still be proportional to the number of services.

## Beyond a window

The [quiet](Bulk.md), [single supplier](Solo.md), [rotation](Rotation.md) and [separated supply](Sparse.md) proofs give four ways to settle a cell directly. A rejected guard leaves the state intact. The selector tries them on sufficiently long requests and may retry after increasing exact prefixes. Each retry starts from the actual post-prefix state and residual horizon. A published hit always stops this process. Every successful route respects the same input and output law, so induction over a partition of the query gives the full observation. The thresholds affect scheduling cost and possible resource exhaustion.

For a manageable joint period Cadence can also sample boundaries separated by that period. At fixed gates and clock residues the queues and cursor determine every future choice. Equal such keys give a repeated control path. The bus is an additive residue and the other counters, calls and guest clocks are additive rewards. Multiply their measured differences by the number of additional complete copies that fit the budget. This is safe for a watch because the first copy finished without an event. Records remain local to one query.

## Bounds

A packet spans at most $2^{36}$ ticks. There are at most 16 lanes with at most four digits. The loose upper bound per tick is one service signal plus 16 times the sum of one dispatch, four service summaries, three constant arrival calls, eight arrival summaries and four adjustments. The union of a feed and shipment requires one adjustment per digit. This gives at most 321 calls per tick. Verified prices fit one byte. Even the bound using 256 clocks per call gives less than $2^{53}$ guest clocks per packet. The integral over at most 65,535 stock values has magnitude bounded by $65535\cdot4\cdot255$, including its factor of two within signed 32 bits. Native counters, ranks, dates, bus and work totals use signed 64-bit arithmetic. A candidate deadline adds at most 65,535 periods of at most a billion ticks to an arrival offset. All returned packet quantities are exactly representable as doubles. Absolute dates, long products and combined work outside the kernel use BigInt.

The two-million-block cap applies across cells in a query. Cadence discards its copy and raises an error on exhaustion. It also checks the 4,096-bit state limit including counters after the last tick. These counters are monotone. Logical clock and call totals use unbounded BigInt. Each cell may store 8,192 recurrence records. Stopping record insertion affects work, leaving the interval proof unchanged.
