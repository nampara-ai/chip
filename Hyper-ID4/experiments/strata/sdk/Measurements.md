# Strata comparative measurements

The [driver](../lab/race.js) fixes the population, algorithms, timing order and scoring rules. Publish it with the compiler before drawing the evaluation seed. Keep all graphs, rejected mathematical proposals, failed trials and losses. Use development seeds for instrumentation before publication. The held-out draw tests generalization within the generator families. The fixed applications test two known scenarios. A separately published transfer campaign can test new families.

## Three primary comparisons

The ledger stores one ratio per comparison per graph. Divide the reference median by the candidate median. A ratio above one favors the candidate. Take the geometric mean across the graphs in each population. Record wins, ties, total, minimum and maximum. Timing variability has no bearing on semantic acceptance.

| Key | Population | Reference | Candidate |
| --- | --- | --- | --- |
| appsNative | Six fixed factory and grid networks | Mosaic local calendar | Strata native event scheduler |
| feedbackSeriesOracle | Sixteen seeded feedback pairs | Fastest median among the three forced Strata series on each graph | Strata automatic five-request session |
| feedbackHierarchy | Same sixteen pairs | Mosaic checked product | Strata hierarchical runner |

The per-graph oracle chooses one strategy for the entire series after observing the timings. It measures the opportunity cost of route selection. A mixed policy can beat all three fixed strategies. Each forced strategy includes its own permitted fallback path. The deployment comparison against the predecessor selector is feedbackSeries. The specialized hierarchy experiments address deeper graphs separately.

## Programs and deadlines

The driver retains the frozen [Mosaic input algorithm](../../mosaic/lab/race.js) and [case definitions](../../mosaic/Protocol.md). The same seed and index yield the same graph and deadline. The SHA-256 digest of the serialized control input binds topology, every coefficient, timers, actions, wire order and deadline.

* Sixteen pairs of timed affine machines reset each other through two directional wires. Active delays differ, each from two through ten ticks. The first pulse restarts the other station. Recovery lasts longer than either short delay. Both stations continue exchanging pulses and updating payloads of two through eight digits. Divided payload actions include additions, constant writes and affine XORs. Main deadlines cover 65,536 through 67,583 ticks. Additional deadlines equal one million less the first sixteen bits of the main input digest, using an entirely new plan in the long comparison.
* Four more pairs carry a nonlinear XOR by one. The label decline records the known Mosaic limitation. Any new recognition is measured as returned. Deadlines range from 4,096 through 6,143 ticks.
* Each of the [assembly and demand-response builders](../../mosaic/app/scenarios.js) supplies one, four and sixteen replicated subsystems for a 1,024-tick request. This exercises up to 64 nodes, ties, gate changes, divided responsibilities and feedback. Interactive rendering and network access occur outside these experiments.

## Observations and controls

All queries start from the reset snapshot unless a test explicitly resumes execution. Every measured JS result including the warmup must exactly equal the reference state and hit. This comparison includes cumulative sorter calls and ID4 clocks, all machine and cell coordinates and every delivery counter. The main reference is the frozen Mosaic local scheduler. The long reference uses the frozen Mosaic product and a literal 4,093-tick suffix from a separate checkpoint. Each method also compares a 512-tick prefix for paired machines or 128 ticks for applications to direct execution. A separate first-hit search starts a third of the way into the main interval and tests 256 ticks, stopping on a machine pulse or shipment. Both references and checked results must contain a hit.

The independent [C++ event control](../../mosaic/sdk/Control.md) runs on every timed network and main or long deadline. The [C++ recurrence control](../../mosaic/sdk/Orbit.md) runs on every pair of machines at those deadlines. Their outputs must match each node field and delivery counter. These controls omit diagnostic guest charges, watches, input validation in the timed interval and language boundary crossings. All C++ controls are the original frozen executables built from source as part of the release.

The ledger records executed native boundaries, native and recurrence skipped ticks, checked hierarchy coverage information, Mosaic product represented ticks and C++ recurrence skipped ticks. The native event route must have zero skipped ticks. Each route's physical work units reflect its algorithm. Elapsed host time is the speed metric. A virtual tick can correspond to multiple guest operations.

## Sampling

Use Linux process affinity restricted to one logical CPU. Set OMP_NUM_THREADS=1. Record CPU model, CPU affinity, kernel, Node version and C++ driver version. CPU frequency, garbage collection, host contention and compiler warmup can affect results. Timers are Node process.hrtime.bigint and C++ steady_clock. Raw samples are positive integer nanoseconds. The JS timer includes producing an array of returned answers. State validation by the harness, session diagnostics and digest calculation follow the timed interval.

| Block | Paid work | Recorded samples for each method |
| --- | --- | ---: |
| warm | One main query on each reusable plan | 7 |
| first | Compile from the declaration, reset, build the selected representation and answer one main query | 3 |
| series | Compile, reset, initialize a new policy or forced strategy and answer five increasing deadlines from the same origin | 5 |
| reuse | Fresh five-request session on nearby deadlines, restricted to the two machine cohorts | 5 |
| long | One long query on each reusable plan, restricted to feedback | 7 |
| C++ controls | One query with graph setup and reset copy excluded | 9 |

Every block has one discarded warmup per method. JS first, series and reuse warmups create separate fresh plans. All JS execution uses one Node process, so the first measurement concerns fresh plans in an existing runtime. Independent warm methods have their own plans. Each graph rotates the relative order of first, warm and series by graph index. Within a block each round rotates method order by one, with its initial offset given by the graph index. The additional reuse block follows the main controls. C++ controls run in separate child processes after the main and long JS blocks at their deadline, reversing order on alternate graph indices. The OS passes the CPU affinity to these children. This fixed protocol permits order effects.

For the series, deadlines are 64, 256, 1,024, 4,096 and the main deadline on machine pairs. Applications use 4, 16, 64, 256 and 1,024. The supplemental reuse block starts with E equal to the main deadline on feedback, or the shorter deadline plus 61,440 on the nonlinear pairs. It queries E, E−1, E+1, E−2 and E+2 in order. This second workload shape enables an early build attempt followed by four nearby requests, including on graphs where a solver can decline. The frozen Mosaic calendar provides the five reference endpoints. Both selectors receive five anticipated uses in each block. The measured interval covers the complete sequence including attempted construction and refusal costs. The per-sample policy records include each selected route. Series and reuse additionally store request, build-trial and decline counts and nested construction time. Orbit trials, their nested time, successful reuses and failed route charges have separate fields. A warm orbit answer may use a cached verified law. The forced orbit benchmark performs its own search on each query. The exact decisions can depend on observed timing. The result checker recomputes states independently of those decisions.

## Interpreting secondary scores

Within each apps, feedback and decline cohort the suffixes have the same meaning. Native compares Mosaic calendar against native. HostNative compares C++ event against native. Orbit compares the fastest eligible C++ control against Strata recurrence. Hierarchy compares the Mosaic product against Strata hierarchy. AutoHost, AutoProduct and AutoOracle compare warm automatic execution against the fastest eligible C++ control, Mosaic product and fastest forced Strata method. First and FirstOracle compare the automatic first answer against the fresh Mosaic product and fastest forced Strata build plus answer. Series, SeriesNative and SeriesOracle compare the automatic series against Mosaic adaptive execution, forced native and the fastest forced Strata method. The two machine cohorts also record Reuse, ReuseNative and ReuseOracle on the nearby deadlines using the same comparisons. The long metrics follow the same warm comparison rules, using Host, Product, Oracle and Hierarchy suffixes. A summary includes graph counts and geometric means with ten significant digits. The 46 groups share data.

## Replay

Build the frozen controls and Strata engine first. Choose an available logical CPU in the timing command. From this directory run

```sh
export OMP_NUM_THREADS=1
seed="$(cat evidence/SEED)"
taskset -c 3 node lab/race.js run "$seed" >../../build/strata/race.json
node lab/race.js check "$seed" evidence/race.json
python3 -B lab/review.py evidence/race.json
```

The checker regenerates every graph, runs all methods, checks program and state digests, compares deterministic work facts, validates the sample dimensions and policy records, and recomputes all scores. Eighteen ledger mutations exercise the checks. The [Python reviewer](../lab/review.py) separately checks the exact populations and 3,894 elapsed samples and recomputes all 46 summaries using 60-digit decimal arithmetic. The release manifest binds the observations to their published versions. Replay establishes consistency. Raw timings remain host-specific measurements.
