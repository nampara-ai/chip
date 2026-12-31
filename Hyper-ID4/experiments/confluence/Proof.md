# Exact reuse after a state edit

[Implementation](web/confluence.js) · [Frozen row proof](../quotient/Proof.md) · [Study plan](Protocol.md)

## Observation model

Fix one digital ID4 device, ROM, watch list, public mask and ordered wires. Every clock deterministically updates the PC, registers, flags and RAM, evaluates watches, delivers simultaneously, increments the corresponding wire counts and tests the public mask. A public event includes the entire delivery and all tied bits. The outside world observes the endpoint, elapsed clocks, complete first returns, position within the current return, per-wire counts and public bits. An external change starts a new query. During a query there are no unmodeled inputs.

The [stage generator](web/bind.js) extracts the same row compiler, bounds, interactions and validation as frozen Quotient. The [independent streams](../quotient/web/stream.js) remain unchanged. Consequently, between certified boundaries the [row, event and inversion lemmas](../quotient/Proof.md) apply. In particular, at a boundary the PC has the plan's entry residue, the upper three registers have their specialized values, and the partial return count is zero. The very first anchor is the supplied input. Subsequent anchors immediately follow nonpublishing interaction returns. At each extension retain an exact state and additive totals. An independent suffix or a return containing a public tick seals the index at the preceding anchor. A repeated state seals it with a cycle. Those three cases have exact answers at every remaining horizon.

## Equality lemma

For a validated state define six words. The first is PC plus 256 times flags. The second is all four packed registers. Word 2+j for j from zero through three is

    sum over i = 0..3 of RAM[4j+i] × 16^i.

The first word is below 4096 and the other five are below 65536. The six UTF-16 code units constructed by signature occupy fixed positions. The runtime uses exact string equality. It performs no normalization or text encoding on these keys. Extract low eight bits and high four bits of word zero, unpack word one, and extract nibbles of the four remaining words to obtain an inverse. Thus equal keys imply equality of all 92 bits. Two distinct states cannot share a key. An internal map hash collision would still require exact key equality.

Each plan owns its descriptor snapshot. Each bank groups the full entry PC and R1 through R3, so any two compared anchors have identical return semantics and delivery rules. Both lie on complete return boundaries. Totals have no effect on instructions or predicates. An induction on clocks starting from equal anchors gives equal successor states, deliveries, return indicators and publication bits at every subsequent tick, up to and including a public stop. This also proves that revisiting a full state licenses repetition of a nonpublishing lap. Every authorization uses the full six words.

## The translation theorem

Let A be a previously sealed donor path and B the current path. At a common state let D and S be their respective prefix vectors. The coordinates are clocks, whole returns and one count for each ordered wire. Prefix vectors can differ in every coordinate. A query chooses coordinate u for clocks or whole returns. Let t be its nonnegative budget from B's input.

For t ≤ Sᵤ, B can answer locally. For t > Sᵤ, ask A at

    v = Dᵤ + (t − Sᵤ).

Let Q be A's resulting totals. Return its exact endpoint, public mask and partial clocks with vector

    R = S + (Q − D).

No publication precedes the donor anchor. A positive suffix request therefore reaches or passes D. Its suffix counters Q − D are componentwise nonnegative. By the equality lemma the same suffix from S visits the same states in order, even if the requested deadline falls inside an instruction sequence or lands precisely on publication. Its increments equal Q − D. Concatenation proves the formula. Both anchors have zero partial clocks, so the final partial offset is unchanged. If a public tick truncates the request, the formula uses the actual Q. The requested t is never substituted for a public result. This proves the result componentwise for any number of wires, including zero.

All arithmetic up to and including this subtraction uses BigInt. This matters even when t is a small Number. The donor prefix can exceed the exact integer range of Number. Ordinary clock requests are bounded by 2^48 clocks, including at most one firing per wire per tick. Ordinary return requests target at most 2^40 returns, each costing at most 256 clocks. All *translated final* totals consequently fit exactly as Numbers. Wide calls preserve BigInt. Earlier and later deadlines may arrive in arbitrary order.

## Cycles and internal phase

For a donor cycle with origin O and positive lap vector L in the selected coordinate, use the donor's own clock or return coordinate for division. The donor seek subtracts floor((v − Oᵤ) / Lᵤ) copies of Lᵤ when v ≥ Oᵤ. It selects the preceding anchor by binary search, restores the full lap vector, and executes the final independent prefix and scalar remainder. This gives Q even if the matching anchor occurs inside the cycle. Subtracting D then removes all donor prehistory. Counting laps from an arbitrary recipient phase without correcting the phase would be unsafe.

If D precedes O, the cycle in B starts after S plus the path from D to O. Otherwise the shared state itself repeats every lap. In returned-round coordinates a valid cycle origin is therefore

    Sᵣ + max(0, Oᵣ − Dᵣ).

The lap charges and length are unchanged. This reports a certified repeat, possibly a multiple of the minimal period. For a match inside the cycle the diagnostic count of complete suffix laps uses floor((t − Sᵤ) / Lᵤ). The diagnostic count never drives the translation.

## Construction and ownership

The index checks a candidate's current endpoint at the start of an extending request, then checks each new post-interaction endpoint. A matching anchor links directly to an independently sealed donor. A repeated state on the current route closes its own lap first. A root hit reuses its own stored trajectory. A distinct initial state equal to a donor's interior anchor can link before constructing a single new interval. A zero-budget call needs no extension. An open peer is ineligible. When an open peer later seals, an earlier matching state behind the current frontier can go undetected. Missing a match preserves direct evaluation.

At most two specializations coexist, each holding two roots. Within a pair the most recently requested root comes first. On a third admission evict the older root unless the newer one depends on it, in which case discard the dependent. A linked path cannot donate. A donor's execution data are immutable after sealing. These rules exclude cycles of references, dangling donors and recursive lookup. Disabling sharing preserves the two slots and removes the link operation. Discarding the whole bank releases both roots together. Caller-visible states, diagrams and join witnesses are copies.

Each private root has at most 4,096 extensions and 1,048,576 extension-wire pairs. Across a plan this bounds private extensions by 16,384 and extension-wire pairs by 4,194,304, plus initial anchors, maps, local tables and runtime overhead. The representation holds up to 4,097 anchors per root including the input. Each anchor stores one counter per wire. These are structural bounds. BigInt bit lengths and JavaScript allocation require separate memory accounting. Stage tables obey the parent row, decision and wire limits per specialization.

A matching donor can save all unbuilt suffix intervals. Construction across k newly examined boundaries costs k stream preparations, interaction evaluations and map lookups up to the last necessary event. The equality key is fixed size. Map lookup time depends on the runtime. One query searches at most one private index, using at most thirteen comparisons, at most seventeen final inversion probes and at most 256 scalar ticks. Translation adds linear work in the number of wires and integer arithmetic proportional to the operands' widths. A public stop, disjoint orbit, repeated evictions or late convergence can erase the benefit. The bounds exclude predicate compilation and index construction. A proof failure or exhausted private budget can cause forced refusal. Automatic policy can delegate to the parent stack.

The result assumes the stated digital observation model, fixed wiring and faithful implementation. It says nothing about analog device trajectories, throughput of native instructions, or convergence for arbitrary programs.
