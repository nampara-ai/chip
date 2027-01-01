# Feedback cycle checks

Run `node tests/cycle.js SEED 256` after building Cadence and Foundry. The [driver](../tests/cycle.js) defaults to the development seed and 32 draws. The seed and zero-based graph index determine a private stream of SHA-256 bytes from JSON tuples of the domain string `mosaic-cycle-1`, seed, graph index and zero-based block index. Draws take a byte modulo the requested range. This produces a reproducible correctness panel with some modulo bias.

## Generated cycles

Each ring has two to four machines. Every machine has a transient row and a recurrent row with independently drawn affine coefficients on one to three digits. Timers, initial ages, payloads, counter origins and pulse-selector phases vary. Each source drives a neighboring digit by modular addition or by XOR with a mask that is affine on a nibble. Every third ring adds opposing control resets. A separate third includes a packing cell, a parcel delivery, a shipment-triggered control reset and an action on blocks. A silent machine gives every draw a watch that must allow traversal of a full repeated interval.

Discover at unit stride with at most 256 attempts. A miss is recorded and the ordinary scheduler is checked for 256 ticks against the literal engine. For a found cycle the test certifies the claim and executes the prelude, four periods and a tail one tick shorter than the period. It checks the exact folded length. A second input changes a payload digit, a routine-independent machine counter and a wire count, then traverses the same control cycle under the silent watch. The returned state must match literal execution in both cases, including clocks and calls.

Further comparisons cover a pulse watch, a blocked watch on packing graphs, a traversal one tick short of the folding threshold and an entry control edit. The last two cases require ordinary execution. A cut after one period and a partial period must preserve the complete unobserved endpoint. Every bounded comparison checks input preservation, every state field, hit details and the literal instruction sum against the change in guest clocks.

## Fixed negative controls

The directed graph joins two active machines, a cell and a silent machine. It includes a divided pulse wire and a shipment-triggered reset. The suite changes the claimed graph, wire phase and target, row coefficients, entry and return guards, digit map, machine and cell effects, wire counts, guest charges, span and lead. It also presents an original certificate to a graph with a changed delivered value. Certification must reject each alteration.

A non-affine XOR command, a one-attempt sample and an excessive stride must decline discovery. The non-affine graph must still match literal execution with its ordinary scheduler. After a pulse residue edit or a feed gate edit the existing certificate must fall back and return the correct result. A shipment counter initialized at the 4,096-bit limit must raise a range error on a positive increment.

## Independent wide reference

For the directed graph, step the literal engine one tick at a time and store every finite state. The key contains all control rows, ages, digit values, parcel queues, cursor, switches and bus, absolute time modulo six and the first machine's pulse count modulo two. Six covers the cell's service and feed periods. The single divided wire uses the pulse residue. The other counters feed no decisions. Thus equality of these keys determines an identical future sequence of finite states and reward increments.

On a repeat, compute the period from the two literal times. Multiply measured differences of all unbounded fields by the additional copies that fit, including time, wire counts, calls, clocks, machine rounds and pulses, idle services, blocked arrivals and shipments. Finish the remaining ticks literally. This construction uses the actual digit payload and bus in its recurrence search. It uses no inferred affine period or projected cycle effect. Compare the resulting full state to certified execution through $2^{4000}+893$ ticks with a silent watch. Also compare the first watched shipment through its exact stopping tick.

The JSON receipt records generated discoveries and misses, bounded comparison totals, folded calls, stops, rejected mutations, directed refusals and observed periods. Its SHA-256 digest includes generated inputs and claims, bounded reference observations and the directed wide reference, in test order. Each record is a JSON line with BigInts encoded as decimal strings ending in n. Literal counts cover the bounded comparison helper. Orbit construction, certificate replay and the final watched shipment are additional checks.
