# Scheduling trial

This protocol compares the public `advance` calls of Chronicle's automatic factory scheduler and Cadence. The experiment measures physical time to produce an observable factory state. Cadence also returns the logical ID4 instruction and routine counts for the emitted factory program. Guest clock totals play no role in the measured speedup. Chronicle receives credit for its actual running time with its standard outputs.

## Decision rule

Preserve the laboratory, generator, compiler and endpoint in a published freeze. Draw one new seed afterwards. Retain all 32 schedules, including every loss. If a result disagrees, report the failure, correct the cause and freeze again before using another seed. A speed ratio never determines whether the tests pass.

The primary endpoint is the geometric mean across the 32 fresh schedules of the median paired time ratio on **varied** inputs. Divide Chronicle nanoseconds by Cadence nanoseconds in each of ten ordered pairs. Sort these ten ratios and average the two center values. Give each schedule equal weight. Take the exponential of the mean of their logarithms. A value above one means Cadence won this measured endpoint. Every measured pair includes the public gate edits. Every pair starts from a separately generated state and absolute clock. The same input is used for both programs.

Report wins, losses, exact ties, the range of individual schedule ratios, the geometric mean in each lane stratum, and the range of geometric means after omitting one schedule at a time. The last quantity describes sensitivity to any single schedule. Trial pairs in one process share CPU and runtime history. This design provides descriptive measurements on a selected host and a specified distribution. It establishes no distribution-free confidence level or universal speed ranking.

All other panels, including the five established Foundry workloads, are secondary. Evaluate first-answer costs separately. A user who needs one short answer may pay substantially more for construction than for the query.

## Generation

The generator in `lab/race.js` expands the recorded seed using SHA-256 over a JSON array containing the seed string, schedule number, panel name, trial number and byte-stream word index. It consumes the digest in little-endian 32-bit words, rejects the high incomplete interval before modular reduction and uses fresh domains for each panel and trial. The indices step by eight words per digest. The primary seed determines the entire experiment.

The five original panels read the actual configurations, duration and edits from the frozen Foundry factory ledger. Their order is wide, irregular, edits, steady and short. Every panel starts with empty queues at tick zero, all switches on. The harness uses each scheduler's current timings. The only prior-record fields used as inputs are specifications, durations, names and edit schedules.

Fresh draws are single-cell systems. Schedule numbers zero through 31 rotate across four strata with eight systems in each. The number of lanes is uniform within the current range of 1–2, 3–4, 5–8 or 9–16. Service periods range from 53 to 192 ticks. Feed periods range from 47 to 352 ticks. Each feed period is distinct within its cell and coprime to the service period. Feed periods may share factors with each other. Their phase offsets and the service offset are drawn independently from zero through period minus one. The periods are integral, so the complete pulse pattern has a finite period. A single query may cover several complete repetitions or a fraction of one.

Each lane draws one of ten capacity choices uniformly. Eight choices are the constants 1, 15, 16, 255, 256, 4,095, 4,096 and 65,535. The others draw uniformly in 1 through 65,535 and 2 through 128. These choices exercise changes in digit width and queue saturation.

Each fresh system receives four panels in the following order.

1. **Repeat** starts at zero with empty queues, all switches on. One deadline spans 2,000 through 2,399 service periods plus a random fraction of a period, rounded down to an integer tick. This identical query also serves as the first answer on fresh plans.
2. **Varied** covers 1,800 through 2,199 service periods plus an integer offset. Split this horizon at two integer percentages in 20–40 and 60–80, rounding each split down. Run the first interval, toggle a randomly selected lane with probability three quarters or toggle packing otherwise, run the middle interval, restore that switch and run the final interval. Require agreement at all three boundaries. There are at least 1,800 raw service pulses and at least 271 raw feed pulses in every such batch, including disabled pulses.
3. **Short** comprises eight independent requests, each one through eight service periods in duration with tick resolution starting at one tick. Its reported times measure the complete batch.
4. **Watch** asks for the first full, blocked or shipped event according to the schedule and trial indices. Its deadline spans 25 through 400 service periods plus an integer offset. A hit can terminate early. The harness checks the stop tick, event and all tied lane indices. This panel is scored separately because observations can change which Chronicle route is used.

The last three panels use freshly drawn initial states for every trial, including warm-up. Absolute time starts uniformly below 2^30. Half the time, add a power of two with exponent 54 through 191. Vary the cursor, bus, idle count, large shipping and rejection counters. Every queue independently draws zero, its capacity, one below capacity, or a uniform legal value. Each gate initially has probability three quarters of being enabled. Then force one randomly selected gate on. Packing initially runs. Inputs, oracle receipts and panel definitions can be regenerated from the seed.

## Measurement boundaries

Use one allowed CPU on Linux and set OMP_NUM_THREADS to one. The harness requires a single affinity index and captures the CPU model, platform, architecture and Node version. Use the same build on the same host for each pair. The timer is `process.hrtime.bigint()`. CPU frequency changes, VM scheduling, compilation inside the JS runtime, allocation and garbage collection remain possible. Keep every measured timing, including unusually slow calls.

For each workload, first obtain reference results with Foundry outside the timers. Measure each scheduler once in its own fresh Node process. The subprocess prepares the inputs before measurement and times the module load, public factory creation and first repeat query separately. The sum includes creation of any shared ROM tables during those calls. Process startup, input generation, native module compilation, validation and result encoding are outside those timers. The subprocess output is checked against the reference digest. These individual first-load measurements are noisy.

In the parent process create six fresh pairs of plans. Alternate construction order. Time each construction and its immediate first repeat query, summing paired components before computing each side's median total. Runtime modules and any process-wide compiler tables may already be present. Foundry reference creation warms its own dependencies. The separate fresh-process measurement captures initial use when no application modules are loaded.

Keep the last pair of plans for warm trials. Each panel receives one unrecorded warm-up pair and ten measured pairs with alternating order. Each scheduler runs first exactly five times. Both members complete before the comparison. The query interval contains only the common request loop, public edits and advances, and retention of returned objects for checking. It excludes input generation, oracle generation and checks. No baseline time is subtracted. Batch times include all requests in the panel, including the complete eight-interval Foundry edits workload. Public results are required after every advance.

The original panels use one repeated workload each. Within each fresh schedule, the measured varied, short and watch requests have distinct random streams. The explicit repeat panel permits cross-query reuse. These results characterize the chosen execution order. The component block counters use each engine's own definition of work. They provide diagnostics for an individual engine.

## Reproduction and checks

After building the native module from the Cadence directory, choose an allowed CPU and set SEED to the retained seed. Use a new output path to retain the release evidence.

```sh
OMP_NUM_THREADS=1 taskset -c "$CPU" node lab/race.js "$SEED" > /tmp/cadence-race.json
node lab/race.js check /tmp/cadence-race.json "$SEED"
```

In each row, `loaded` records two triples of module, construction and first-call nanoseconds. The `cold` array stores six pairs of construction and first-call measurements. Each `raw` panel holds ten pairs. All pairs list Chronicle first and Cadence second regardless of actual execution order. The corresponding `summary` entries for a panel and the construction-plus-query total are triples containing Chronicle median nanoseconds, Cadence median nanoseconds and the median of paired ratios. The ratios can differ from dividing the two medians. The top-level `summary.varied.geomean` is the primary endpoint. The `work` entries sum measured warm batches, excluding warm-ups and construction.

For each advance compare full state and observed hit against Foundry, and require exact Cadence calls and clocks. Require a valid nonnegative integer block count for both methods. Verify that the generated inputs retain their original digest. Validate stored metadata, row order, sample dimensions, positive integer nanoseconds, medians, paired ratios, aggregate summaries and a checksum. Check mode regenerates inputs and references, replays the resident workloads in the same order, and requires identical result digests and work counts. Eleven deliberate alterations exercise the ledger checker. The checksum detects accidental changes. The ledger cannot establish physical clock authenticity or protect against fabrication with recomputed checksums.
