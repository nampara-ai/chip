# Exact receiver clocks

The declarations restrict every timed row to one machine's own digit vector, updated by an affine matrix modulo sixteen. Each positive waiting time ends with a row transition and an optional pulse. A wire can reset a row and its timer or apply a constant digit command. No control decision reads a digit. Every machine completing a row at a given tick emits before any delivery on that tick. Commands execute in declaration order. The observable state includes every row, age, digit, round total, pulse total, delivery count, time, prior guest charges and the first requested hit after the entire simultaneous batch. A zero duration includes no new hit. External edits start new queries.

## 1. The control projection

Delete all payload links. Partition the remaining jump graph into weakly connected components, including isolated vertices. Within each, keep every row, remaining delay and pulse residue modulo every outgoing jump selector. The least remaining delay determines the next occupied tick. Tied completions, pulses, successful selectors and ordered jumps are deterministic functions of this record. A reset can change the next occupied tick. It leaves already sampled pulses intact.

An induction on occupied ticks proves that equal records have identical future relative schedules. By the absence of payload reads in control this also holds in the original graph. [Discovery and checking](../../helix/web/clock.js) use separate representations, due times and reduced phases in discovery, then ages and full pulse totals in checking. The second pass checks gaps and every completion and delivery. Reindexing the retained wires preserves their order. Absolute time, cumulative counters and payloads can continue changing.

Let B be the first occurrence of a matched control record and P the time to the match. The intervals (0,B] and (B,B+P] give a prefix and a lap. For any elapsed t take n = 0 if t ≤ B and otherwise take the integer quotient of t−B by P. Look up u = t−nP in the original interval. Row and age are those at u. Add n copies of the recorded lap increments to the counters at u. Stored start times may precede the origin when age is positive.

For the one-based k-th pulse, let h be the pulse count through B and m the number in a lap, both relative to entry. For k ≤ h use the stored prefix. Otherwise divide k−1−h by m with quotient j and remainder r. The pulse occurs at the stored time of pulse h+1+r translated by jP. For m = 0 there are no post-prefix pulses. The same rule indexes completed rows. Only existing ordinals are requested. The implementation uses BigInt until the lookup is confined to the recorded trace.

## 2. Commands from different clocks

For divisor d, starting pulse total a and phase f, the eligible pulse ordinals start at d−((a+f) mod d), then increase by d. If M new pulses have occurred, the exact delivery count is

$$
\left\lfloor\frac{a+f+M}{d}\right\rfloor-
\left\lfloor\frac{a+f}{d}\right\rfloor.
$$

The compiler enumerates these ordinals directly. It checks the quotient count and checks the number of pulses immediately before and at each delivery tick against the selected ordinal. Jump counts use the same equation at query time.

After one source control lap a selector advances by m modulo d. After k laps it is back exactly when d divides km. Cancelling the greatest common divisor gives its positive order

$$
r=\frac{d}{\gcd(d,m)}.
$$

Equal phase at a lap boundary gives the identical entire intralap delivery list. A source with zero lap pulses contributes at most its prefix. For receiver i, let Bᵢ be the maximum of its own control prefix and all incoming source control prefixes. Take Pᵢ to be the least common multiple of its own control period and rP for each incoming payload link having positive lap pulses. These are sufficient periods. A silent source, for instance, imposes no suffix timing condition.

Translating any tick strictly after Bᵢ by Pᵢ preserves every local completion and the selected incoming wires. This remains true when a source lap crosses the receiver boundary at an arbitrary offset. Sorting by tick and then by declaration index, with autonomous work first, therefore gives a repeating list of operations on i. Only this list is needed for i's payload. A jump can overwrite a row assignment between payload deliveries without changing the value of a digit. Its control effect is already in the checked schedule. There is no assumption that two commands on a digit commute.

Split that list at Bᵢ and Bᵢ+Pᵢ. Apply the prefix, advance the [compiled lap](Split.md) by the quotient and apply the exact partial list by binary search through the residual tick inclusive. Durations before the prefix end require just the corresponding partial prefix. The first observed pulse is the earliest stored pulse for that machine. If absent in both prefix and lap it stays absent. Use the same stop on every component, even when periods differ. The control lookup, local payload calculation and wire quotient together reconstruct every requested field. There is no global alignment step.

## 3. Long stretches between deliveries

A short list of incoming commands can interrupt a very long list of autonomous rows. [gaps.js](../web/gaps.js) works in completed-row ordinals. Consecutive affine transformations (A,b) followed by (C,d) give (CA,Cb+d) modulo sixteen. This associative operation needs no inverse. A balanced range tree represents the own-row prefix and a lap. Any interval of row ordinals can be split at the prefix boundary and then into a lap suffix, an integer number of whole laps and a final lap prefix. Selection of successive squared powers gives the middle product exactly, including singular matrices.

The compiler replaces each row interval through the next delivery, local prefix boundary or local lap boundary by its product. The product precedes all incoming actions at the same tick. A stop inside a compressed interval requires one further range product, starting after the last included entry and ending at the row count through the stop. A zero-length interval contributes the identity. This proves exact access to intermediate stops even when the combined matrix erases information. It also explains why the prefix must have its own boundary.

The engine uses compression when explicit row count exceeds remaining tape capacity or when there are over 2,048 rows and over sixteen times as many rows as deliveries plus one. It checks the delivery count against capacity before enumerating. Dispersed deliveries can still make a local tape unaffordable. Prefixes are included in all charges. Steps, tape capacity, arithmetic estimates and visited observation windows are distinct resources.

## 4. Guards, stability and scope

[The builder](../web/feedback.js) binds rows, ages and source pulse residues for all links. It binds entry digits modulo four on nodes using a guarded nonlinear law. Every permitted operation preserves congruence modulo four, so equal low inputs survive the prefix. The guard permits altered high digits, prior counts, absolute times and pulse shifts by whole selector multiples. A miss delegates. A detached import rebuilds and compares the entire claim under the same limits. The compiler and importer share code. The literal tests and separate projectors supply independent evidence.

If the binary rank stabilization index of a local lap is dᵢ, the dynamic payload is periodic by Bᵢ + 4dᵢPᵢ. The maximum is a simultaneous upper bound, since the component periods have a common multiple. This bound excludes unbounded totals. The native [anchor](../web/anchor.js) uses the conservative 4w bound on the widest independent block of its separately checked all-wire schedule. It checks the XOR quotient and difference identities and replays both full endpoints. The [Helix return transport argument](../../helix/sdk/Anchor.md) uses only eventual periodicity after that bound, and applies unchanged.

These conclusions require constant payload commands and independent clock control. Arbitrary payload-dependent branches, unknown external input and unrestricted arrival schedules fall outside the theorem.
