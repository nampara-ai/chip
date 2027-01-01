# Steward intervention and routing protocol

[Known episodes](panel.py) · [Main recorder](race.js) · [Routing recorder](burst.js) · [Memory](heap.js) · [Second scorer](audit.py)

## Measurement contract

Freeze the engine, training output, protocol and instruments before the first live reading on these panels. Development runs use the same known programs with synthetic timestamps and heap sizes. Keep the first live records including failures. Use one Node process per timed panel, pinned to the same available logical CPU with OMP_NUM_THREADS set to one. Start after other CPU-intensive work stops. Record the runtime, host processor, kernel and affinity. Host scheduler activity, background runtime work, garbage collection and just-in-time optimization can all affect the measurements. Timing thresholds play no part in correctness.

The primary comparison is the sum of forty episode medians under frozen Weave auto divided by the corresponding Steward auto sum. A value above one favors Steward. Report the identical statistic for forced Weave, every track separately and the new churn track separately. The earlier Weave report used forced Weave. This panel runs both baselines again in the same process. The independent routing panel measures how often automatic selection chooses the faster forced method and how much time those choices cost.

## Inputs and timing

Use the forty known [Weave episodes](../../weave/bench/Protocol.md), their [host edits and scalar oracles](../../weave/bench/inputs.py), and eight additional churn episodes on the same eight programs. This is a known workload. The [fresh ROM study](../lab) uses a separate draw. Each of the six tracks has eight episodes. All use eighteen calls. Positive returns can cost different numbers of guest clocks. The host supplies the next state by editing the actual previous result or explicitly choosing a saved input. The scalar model recomputes the expected history independently.

| Track | Returns per call | Edit |
| --- | ---: | --- |
| live | 1 | Rotate changes to scratch, flags, the first gate and a lag bit. |
| flight | 2^80 + 7 | Same rotation with a terminal bit in place of the lag bit. |
| pressure | 2^32 + 13 | Advance one preserved RAM digit at every call. |
| rewind | 2^32 + 13 | Save the first six pressure inputs and repeat them twice. |
| fork | 2^32 + 13 | Change scratch and flags for six calls and repeat the inputs twice. |
| churn | 2^32 + 13 | Make three starts, revisit them once, invoke nine fresh starts, then revisit the first three. |

On churn every fresh start increments the preserved RAM digit and sets the low gate to the zero-based ordinal among the twelve distinct starts. Both the preserved RAM digit and low gate take twelve distinct values. The three saved inputs are reused exactly. The gap exceeds the eight-root capacity of the default graph. Measure all eighteen calls and report the final three separately.

Use fresh plans and default options throughout this main panel. The four treatments are forced Weave, Weave auto, a control, and Steward auto. The control is frozen Weave dense on live and forced Weave with interior search disabled on every other track. The control combines two policies across tracks. Interpret its results within each track. Programs use ordinary measure except for flight, which uses measureBig.

Run one warmup block and eight measured blocks. Sort episodes within each block by SHA-256 of episode id and trial. For each episode rotate method indices [0, 1, 3, 2] by the sum of a fixed episode hash offset and the block number modulo four. Each method occupies every position twice. Each ordered pair occurs twice as consecutive methods per episode. The same design applies to the separate attribution and routing panels.

Use process.hrtime.bigint before plan construction, immediately after construction and after calls one, fifteen and eighteen. Include input edits, plan construction, selected execution and delivery. Clone descriptors before timing. Validate all responses after timing. Store nanoseconds relative to the first reading. Each ledger row gives zero-based episode and method indices, trial number (warmup is negative one), then the four cumulative readings. Exclude warmup from all performance estimates. Report construction alone, first response including construction, last three calls, and total. For paired wins take each episode's median within-block ratio of the baseline duration to Steward duration. Count values strictly above one. Record minimum, maximum, median and median absolute deviation across these episode ratios.

## Attribution and replay

The recorder compares each input, full endpoint, elapsed clocks, completed and partial returns, public masks, ordered wire counts and accounting to the reference. All repetitions of a method and episode must produce identical commitments to inputs, responses and work. Check recorded commitments by executing the schedule once per distinct plan in an untimed replay, including graph inspection after each call. Check retained slots, graph pins, depth and limits.

Add three deterministic variants during replay. Disable projection alone, disable adaptation alone, then disable both. The primary replay records deterministic work for these variants. A second panel measures their latency separately. Work columns include scalar steps, extension builds, evictions, restorations, link use, interior comparisons, and where available the admission, projection and search decisions. The peak column sums individual plans' maximum retained graph slots at request boundaries. Slots describe graph occupancy. Omitted transient scratch space contributes to host execution cost.

Measure retained heap separately across all 48 plans. For each of four methods run four isolated Node processes, rotating method order. In each process run the full set once, check commitments and release all plans. Collect garbage twice before each reading. Record process.memoryUsage at baseline, after retaining a fresh set, and after inspecting and releasing it. Report the median retained change from baseline, release delta and drift. Heap, array-buffer, external and resident counters can overlap. These readings measure retention at the checkpoints and exclude within-call peaks.

## Attribution study

Run the same 48 episodes with all four Steward configurations in a separate process. The order for the balanced rotation is bothOff, fixed, noProjection, steward. All four use automatic dispatch and the same scalar implementation and cost model. The fixed switch disables adaptive retention and search, including the adaptive rules for opportunities to find shared paths. It leaves automatic scalar dispatch in place. The projection switch controls normalization of passive RAM. Require agreement of work rows across both panels and of all repeated full Steward commitments.

Use the sum of total episode medians within each group. For a particular change, subtract the enabled cost from the disabled cost and call that the time saved. Report each conditional effect with its ratio, paired distribution and paired wins. The four effects in effects.json use these keys.

| Key | Change | Other switch |
| --- | --- | --- |
| p0 | Enable projection | Adaptation off |
| p1 | Enable projection | Adaptation on |
| a0 | Enable adaptation | Projection off |
| a1 | Enable adaptation | Projection on |

The interaction is a1 minus a0, which also equals p1 minus p0. Average p0 and p1 for the attributed projection saving. Average a0 and a1 for the attributed adaptation saving. These contributions sum to the measured difference between bothOff and full Steward. This convention splits any interaction equally. Signed values retain slowdowns. This study compares the engine's own options. Compare its default to Weave using the primary panel collected together with Weave. Separate processes can have different runtime conditions.

## Routing study

Use the same eight ROMs and the live edit rotation, with one or sixteen sequential calls per episode. Each call requests 1, 8, 64, 512 or 4,096 returns. The [reference](bursts.py) generates the sixteen-call path and takes its first input and output for the one-call case. The result is eighty episodes in a separate process. Announce the exact number of calls through the uses option to all methods. Compare forced Steward scalar, forced Steward compiled, Steward auto and frozen Weave auto. Take two readings per episode around construction and the complete burst. Each row stores episode index, method index, trial number and total nanoseconds. Keep the actual route sequence for every episode. In compared.json, s denotes scalar and c denotes compiled.

For each episode choose the faster of the two forced Steward medians, resolving an exact tie toward scalar. The sum of these selected medians is the retrospective reference cost. This reference has access to the measured outcomes. Its selection can favor unusually fast samples. Compare automatic and prior-auto medians to this common reference. Record the ratio of sums, signed excess nanoseconds and sum of positive per-episode excesses. Route agreement counts episodes whose first automatic choice matched the selected forced strategy. Record mixed episodes and scalar call counts too. Report the median within-block automatic to selected-forced ratio per episode, its distribution and wins strictly below one. Automatic execution can change strategy midway. The route agreement metric therefore describes the initial choice. A complete episode can beat both forced medians.

## Reproduction

Run make dev for synthetic instrument checks, make race CPU=N for new samples on a permitted processor and make check to replay the recorded evidence. The build directory receives ledger.json, summary.json, heap.json, memory.json, factorial.json, effects.json, burst.json and compared.json. The Python scorer independently checks ledger commitments, balanced order, timing statistics, component work sums, heap estimates and routing regret. Negative controls include damaged endpoints, work commitments, impossible readings, changed order and altered summaries. Replaying the engines checks the recorded answers. Timing values themselves rely on the original measurement process and host.
