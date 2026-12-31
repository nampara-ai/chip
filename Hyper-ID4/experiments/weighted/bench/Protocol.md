# Prediction and latency protocol

Freeze the compiler, prior engines, independent reference, driver, and this protocol together. Exercise the harness on the development seed of sixty-four lowercase a characters. Draw one new 256-bit seed from the operating system after the freeze and retain its lowercase hexadecimal representation in `SEED`. Record every trial, including warmups and losses. Keep failed campaigns identifiable if a correctness failure requires another freeze.

## Experimental units

`cases.js` derives each board from a separate SHA-256 stream keyed by seed, family and index. Each draw uses the first little-endian 32-bit word of the digest with a sequential draw number, scaled down to the requested range. Inputs vary within a board. Schedules share the corresponding input prefixes. The twenty generated boards constitute twenty program samples in five declared families. The one hundred primary schedule cases and their repeated measurements share programs. Generalization here concerns fresh draws from these families.

* Carry and borrow each have four boards, alternating four and five shuffled RAM digits. A tiled instruction sequence changes digit zero by one, conditionally updates the next digit, and exits via a jump chain. This yields distinct clock charges for shallow and deep propagation. A complete sweep of five digits takes 1,048,576 updates. Even at the minimum traversal length the deep deadlines end well before a full sweep.
* Delay has four boards with an odd addend or subtrahend, conditional stretches and a self wire feeding scratch memory.
* Joint has four pairs of asynchronously branching tiles on one shared clock. Stores deliver register values to their peer.
* Signal has four boards adding a public observation to the delay family. A gate alternates between silent and armed initial states. A match on the stored value stops at the first qualifying clock.
* A fixed railway control uses the previous eight-station firmware and quiet settings. It starts from the standard yard followed by generated queue distributions and dwell residues. Its measurements form a separate group.

All five variable families randomize phase, digit locations, working state and instruction or wiring parameters within the generator. Each schedule uses a fresh plan. Each call within it starts from a distinct supplied state, with a shared board and accumulated plan history. These are batched independent queries. Schedules specify the requested clock limits in order.

| Schedule | Limits |
| --- | --- |
| Short | 73 |
| Cold | 131071 |
| Medium | 12 times 4096 |
| Long | 6 times 131071 |
| Mixed | 97, 65535, 1023, 110003, 513, 2049, 9973, 33 |
| Deep | 1500001, 2000003 |

Railway limits round up to whole 27-clock beats. Deep applies separately to carry and borrow at index one. The primary comparisons exclude railway and deep. The resulting 107 cases comprise 592 request bodies.

## Matched timing

Run one Linux Node process pinned to one CPU. Use the six arms below. The use hint gives the number of calls on the plan, including the present call, at construction. The arm receives each budget and state when that query starts.

| Arm | Code and information |
| --- | --- |
| dispatch | Dispatch auto directly |
| projection | Frozen Projection auto directly |
| projectionHint | Frozen Projection auto directly with declared uses |
| weighted | New engine forced to weighted execution |
| auto | New automatic policy with unknown reuse |
| hint | New automatic policy with declared uses |

Use `process.hrtime.bigint` from immediately before plan construction through the final return. Save a stamp after construction and each query. Charge discovery, lazy setup, dispatch, changes in strategy, calculation, output materialization, timer overhead and interruptions. Exclude input generation, module loading, reference computation, verification and serialization. Every arm retains all responses until verification. A block runs each method once on the same case. Order cases by the seed-derived hash of the round and case index. For successive rounds rotate the method indices of 0, 1, 5, 2, 4, 3 by one, offset by case index. After one full warmup round, six measured rounds place each arm in each position exactly once per case and balance ordered adjacent pairs.

Additionally launch a fresh Node child per arm and trial for the long schedules of carry index zero and the railway. Measure six balanced rounds without warmup. Each child loads modules and decodes its inputs before starting the timer. Keep these first-plan costs separate. All 72 children inherit the CPU pin.

Report nanoseconds. Compute per-case medians over six measured trajectories. Build covers construction. Cold covers construction and the first return. Warm averages later calls within each trajectory, then takes the median across trajectories. Total covers the entire trajectory. Relative median absolute deviation uses total duration. Group summaries report the minimum, median and maximum across case estimates. A paired multiple divides comparator time by subject time. The summed multiple divides the sum of comparator medians by the sum of subject medians. Larger multiples favor the subject. Keep exact ties explicit. Timing changes never determine test success.

## Forecast scoring

For each case and information regime, use the cheapest complete median among Dispatch, matched Projection and forced weighted as a hindsight comparator. This is the best of three measured policies. Each prior auto policy can adapt internally. Invoking those engines through the new selector has additional costs. The assigned static price for a forecast is the standalone time of the chosen policy. Actual automatic totals capture all wrapper costs and strategy changes.

Score the initial choice against the full schedule. Score the final choice retrospectively against that same comparator. Track the exact cheapest arm, choices within ten percent, and the binary weighted-compilation decision. Weighted is profitable under strict improvement over both prior engines. The four outcomes are a profitable compile, a costly or tied compile, a correct decline and a missed compile. The six votes on a case measure repeatability. They share the same timing reference. Count within-trajectory promotions and changes, plus across-trial disagreements about initial choices and whole paths. The row traces preserve actual engine modes separately from votes.

For each initial outcome, report ranges and medians of the adaptive elapsed samples, standalone price of the selected arm, hindsight price, absolute gap between weighted and the faster prior, and selected price minus hindsight price. The last quantity includes choosing the slower prior. For missed compiles the gap gives the saving available from switching the faster prior to weighted. Divide summed gaps and opportunities by six to weight each case once.

Also report the measured automatic median divided by hindsight, signed excess in nanoseconds, sum of positive excesses, ratio of sums and counts of losses over ten percent. Automatic execution can finish ahead of a static comparator. Measurement noise and the minimum over three estimates influence these comparisons. All tolerances are descriptive.

## Validation and replay

A separate arithmetic interpreter advances every device by one instruction per clock, computes the generated watch predicates, snapshots simultaneous wire payloads, applies deliveries and stops at the first public hit. It covers the generator's opcode and wire subset. The railway uses the independent queue equations in Dispatch's yard test. Compare every response's PC, registers, flags, RAM, elapsed clocks, hit masks and per-wire counts after timing. Require input digests to be stable. A failed equality aborts the campaign.

The ledger stores the input and reference signatures, host metadata and trial rows. Each row holds case, round, arm, cold time, total time, consecutive spans, per-query trace and response signature. Each trace contains mode, stepped, compiled, folded, replay count and any auto decision. Decisions contain arm, reason, estimated uses, estimate, setup and saving in the selector's own units. Rebuild the reference from the seed and check order, shape, exact time sums, work closure, hinted uses and signatures. Include file digests in the regenerated summary. Exercise malformed rows across the first board of every family, regime and arm in warmup. Check the estimator on synthetic known prices, deliberately mismatched hinted and unhinted optima, and a changing decision path. These checks expose broken instrumentation and accidental edits. Timing provenance depends on the measurement host.

Run `make test` for ledger verification and semantic replay. Run `make race CPU=3` on a suitable Linux CPU for new timings under the build tree. Run `make audit CPU=3` for the development seed. Use Node 18 or later and GNU Make.
