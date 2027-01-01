# Blind transfer on timed relays

## Registration

The evaluator designed this panel after the Helix implementation freeze at 478c2d7354226bd1ff1143a76e8bbae24293b0f9. The design used the public Helix README, Policy and Feedback guides, Strata README and Hierarchy guide, and Mosaic Machine and Relationships guides. Implementation files, laboratory scripts, previous tests, results and seeds were outside the evaluator's reading set. The sole project import is the public Helix entry point. Development uses the literal seed `development`.

Freeze this directory before drawing a fresh seed independently of the evaluator. Record the version, seed and full output on the first evaluation. Keep every failure. Any subsequent revision or rerun must have a separate label. From the Helix directory with native prerequisites built, run

~~~sh
node transfer/check.js SEED
~~~

A UTF-8 seed string, graph index and block number key the deterministic byte stream in `sample`. Each block uses SHA-256 over the JSON array with the protocol identifier first. Choices use consecutive little-endian 32-bit words modulo the range size. This mapping has slight modulo bias. Per-case hashes bind the generated input and expected observations, using decimal strings for BigInts in the JSON ledger. Comparisons use exact types in memory. The report excludes host timing and physical work.

## Scope and construction

Each of 48 graphs has one or two independent rings with shuffled physical node IDs. A ring contains three to six cohorts of two or three machines, plus a silent observer of width zero. All members of one cohort emit simultaneously. Their prelude durations can differ. They spend the balance of their shared duration in an emitting row. A pulse parks its emitter on a long silent row. The first member arms the following cohort. A divided pulse from the second can supersede all those jumps, and an optional third member can override that choice again. The final cohort wraps to the first and resets the silent observer. At least two unconditional commands touch the same receiving digit in sampled declaration order. Additional divided links cross the ring.

Within each emitting machine, randomly permuted pairs of payload coordinates evolve by coupled affine row updates. Scalar commands use addition, assignment and XOR. One member per ring has width sixteen. The remaining widths range from two to eight in even steps. Initial snapshots have positive ages, nonzero counters with offsets above the safe integer range, and existing guest charges. Sixteen graphs stretch the waiting times after the first cohort by a factor of one million. The requested wide durations span 97 to 4,096 bits. Independent draws share this structure.

## Independent reference

The wave appointment for cohort j on circulation m follows by adding its selected duration to the previous wave time. The first appointment subtracts the shared initial age. Every member of that cohort has pulse ordinal equal to its entry total plus m. This determines the winning command, the next cohort's duration and the ordered list of deliveries directly. Each prelude finishes strictly before its appointment. All parked times are bounded by one circulation plus the small initial offset, under 133 million ticks, inside the billion-tick silent delay. Hence each cohort emits exactly once per circulation. Initial age is below every first prelude duration.

Every divisor in a ring divides its chosen modulus M in {4, 6, 10, 15}. Take the first circulation as a prefix. The next M circulations repeat because all source ordinals shift by M and each cohort receives the same winning jump. At the end of each such block, the last completion or jump for each machine fixes its age. The suffix of wave durations since that operation repeats exactly. For each complete block, add the counted row, pulse and wire occurrences times its multiplicity. Replay the partial block through the common stop. A watch can first hit in circulation one, and the silent observer never emits.

Each pair has 256 possible full digit assignments. Apply the ordered row and command operations directly to a pair until the requested block count or a repeated full pair. Reduce remaining applications by that observed return distance. Pair isolation follows from the generated row supports and the single-coordinate commands. This procedure uses neither compiler claims nor matrix powers. A second reference advances every tick with full dense matrices and scans wires in declaration order. It cross-checks five early endpoints on all graphs and two additional long prefixes on the 32 unscaled graphs. It also supplies expectations after guard changes and interventions.

## Scoring

Each graph must yield an accepted feedback law and an accepted detached import. Mutating returned and imported certificate arrays must leave subsequent exported copies intact. A certificate truncated at its first nonempty array must throw during verification. Each edit must produce the specified snapshot and preserve the caller's input.

For every graph, compare sixteen observations on automatic execution, the original feedback law and the rechecked law. They cover zero time, the ticks before, on and after a simultaneous watched emission, continuation past that batch, block closure, a partial block, a wide unwatched stop, a silent watch, a distant cohort watch, compatible date and counter shifts with changed high digits, altered age and selector phase, an edited low digit and a restart following a watched batch with and without a new watch. Each comparison includes absolute time, rows, ages, every digit and counter, wire totals, charges, and the complete hit record. Each query must preserve its input.

A pass requires 48 graphs, 768 expected observations, 2,304 matching engine answers and 5,392 successful checks with an empty failure list. Exceptions, refusals and discrepancies fail the run. The checker emits JSON and exits nonzero on failure. Failed graph records include the replay index and available diagnostic data. These counts summarize dependent checks on the sampled graphs. A pass supports transfer within this relay family. The panel leaves arbitrary dense coupling across digit pairs, sorter semantics, performance, proof completeness and unrestricted feedback schedules open.
