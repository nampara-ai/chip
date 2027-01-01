# Router comparison

[Input generator](draw.py) · [Measurement and replay](race.js) · [Independent timing checks](review.py) · [Earlier routing protocol](../../steward/bench/Protocol.md)

## Primary endpoint

On the fresh eighty bursts, divide the sum of the Steward automatic episode medians by the sum of the Relay automatic episode medians. A value above one favors Relay. Report the known panel separately. For each panel also report agreement on the initial choice and elapsed time relative to the faster forced Steward method selected separately per episode. This latter reference uses measured outcomes retrospectively. Timing thresholds play no part in correctness.

## Programs and selection

Freeze the engines, instruments and this protocol before drawing a fresh seed or collecting timings. Development uses the all-zero seed and synthetic timing readings. Generate one 32-byte operating-system draw and save it as a single line of lowercase hexadecimal in SEED in this directory. Keep the first draw and all readings, including failures.

Use the [Steward generator](../../steward/lab/images.py) and [Weave generator](../../weave/lab/boards.py). Take one image per family, interleaved in their published order. In each generator use indices 0, 5, 2 and 7 respectively. Require eight distinct ROMs disjoint from the previous 308 Context through Steward images and all 36 Context training specifications. The training grid includes duplicate ROMs. The programs vary their code placement, active cells, gate arithmetic, host state and wiring. Their families are known. Disable publication so every episode has a fixed return budget.

The known panel regenerates the [Steward burst inputs](../../steward/bench/bursts.py). Require the entire input and reference digest to match the frozen ledger. Also require all known forced and Steward automatic response commitments to match that study.

## Host and reference

Each of eight ROMs gets ten independent episodes, with one or sixteen calls each at 1, 8, 64, 512 or 4,096 returns per call. Announce the exact call count to all policies. For a fresh image, rotate four host edits through the previous actual result. Flip an R0 bit, flip a flag chosen by R0, advance the first gate digit by one plus the low two flag bits, then flip one lag bit. Advance the scratch and lag bit positions on every complete group of four calls. The fifteen additional calls continue from the edited first call's output. Use the same initial state across the two burst lengths for each horizon.

Compute expected answers in Python via the [earlier scalar model](../../confluence/lab/scalar.py). This executes instructions and applies simultaneous deliveries until complete state repetition, then translates whole laps in exact integers. A second scalar reference checks the prefix through the first interaction plus one clock. Recompute the host edits independently in Python and JavaScript. Require each input, endpoint, count vector, public mask, time, completed returns and partial position to agree. Check route receipts and scalar plus folded clocks. Each replay alters eleven fields individually on the last reply of the longest episode of every program and treatment. Also check five corruptions of the ledger per panel. The second scorer alters one win count on each panel.

## Collection and scoring

Run make dev for synthetic data checks, make race CPU=N for fresh readings and make check for evidence replay. Run each panel in its own pinned Node process on the same available logical processor. Set OMP_NUM_THREADS to one. Run the known panel first. Allow the engine to warm up over one complete block. Retain all readings, then score the following eight blocks. The [frozen schedule](../../steward/bench/race.js) rotates four methods so each occupies each position twice and each ordered neighboring pair occurs twice per episode in the eight scored blocks.

| Ledger label | Policy |
| --- | --- |
| scalar | Forced Steward scalar |
| steward | Forced Steward graph |
| auto | Relay automatic |
| prior | Steward automatic |

Every timing sample uses a fresh plan. Clone descriptors in advance. Take two monotonic readings around construction, edits, request execution and return of the final output. Check all outputs outside the timed section. Each ledger row contains episode index, method index, trial and elapsed host nanoseconds. The warmup trial has index negative one. Each of the 320 episode and policy pairs must yield identical response and input commitments at every repetition. Retain the digest over all 320 commitments in each ledger and regenerate it in replay. Each panel validates 24,480 timed responses including warmup.

The direct paired score takes the median within-block ratio of Steward automatic time to Relay automatic time for each episode. A win requires that median to exceed one. The paired summary gives median, median absolute deviation, minimum and maximum of these eighty values. Also report sums and ratios separately for each horizon and call count.

The retrospective benchmark picks the smaller forced median for each episode, breaking exact ties toward scalar. Report each automatic policy's sum divided by the summed retrospective benchmark, signed excess time and the sum of positive per-episode excesses. Compare first decisions, mixed episodes and total scalar calls. The path letters s and c represent scalar and graph routes. Automatic decisions may change within an episode. Both forced medians and paired ratios include measurement noise and host runtime effects. The [independent scorer](../../steward/bench/audit.py) recomputes order balance, totals, route choices and retrospective comparisons in Python. A [second pass](review.py) verifies the direct comparison.

The build directory receives known.json, blind.json, known-score.json, blind-score.json and draw.json. Retain these alongside SEED. The draw record commits to the complete fresh histories and each individual ROM. The two timing ledgers record the CPU, affinity, Node, V8 and kernel versions.
