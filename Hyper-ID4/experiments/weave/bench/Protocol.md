# Continuous host interventions

[Input and reference](inputs.py) · [Episode driver](race.js) · [Per-return control](live.js) · [Heap reader](heap.js) · [Second scorer](audit.py)

Freeze these scripts, Makefile, parent engines and this schedule before reading a live timestamp or heap sample. Development uses synthetic readings on the same known images. The [new ROM campaign](../lab/Protocol.md) is separate. Keep the first live readings including any failures. Run `make race CPU=3` with an available logical CPU after other CPU-heavy work has stopped. There is no latency acceptance threshold.

## Inputs

Verify the complete [Confluence set](../../confluence/lab/results.json) against its retained digest. In family j = 0 through 3 from the [generator](../../confluence/lab/boards.py) take images j and j + 4. This gives eight programs spanning five to eight active digits. Each runs without publication in five episodes, each with a new plan and eighteen host inputs. The host edits the previous actual guest endpoint before requesting the next fixed number of completed returns. Rewinds explicitly use an earlier saved input. No oracle endpoint supplies a live edit.

| Episode | Returns per input | Action |
| --- | ---: | --- |
| live | 1 | Rotate four edits. Alter R0, flip one flag based on R0, advance the first gate using current flags, flip a lag bit. |
| flight | 2^80 + 7 | Same rotation with the last edit applied to the terminal digit. |
| pressure | 2^32 + 13 | Increment a preserved RAM digit modulo sixteen at every step. |
| rewind | 2^32 + 13 | Save six successive inputs with the preserved digit incremented each time. Replay those six in order twice. |
| fork | 2^32 + 13 | Save six successive inputs with R0 set to the frame index and a flag flipped. Replay the six in order twice. |

All frames use measure except flight which uses measureBig. Inputs are synchronized at positive returns. Elapsed guest clocks vary. Each response contains counters since that request. The Python side independently applies the edits and uses the prior [scalar cycle oracle](../../confluence/lab/scalar.py) and instruction control. Require exact agreement on every starting state, endpoint, clock, return, partial position, public mask and ordered transfer count. A forced refusal, fallback or mismatch fails the campaign. Retain the complete ledger of relative readings and hashes for deterministic work and answers. The known short orbits allow direct scalar verification of large budgets.

## Primary comparison

| Code | Policy | Maximum roots | Slot budget |
| --- | --- | ---: | ---: |
| confluence | Frozen Confluence | 2 | Up to 4,096 extensions per root plus anchor |
| edge | Weave with interior disabled | 8 | 4,096 |
| tight | Weave with reduced capacity | 4 | 48 |
| weave | Weave with interior enabled | 8 | 4,096 |

The reduced configuration changes both limits together. Each episode uses one specialization. A slot represents one initial anchor or one extension. For Confluence add the number of retained roots to retained extensions to normalize occupancy. Its eviction count follows from new admissions minus final roots, with consecutive identical starts and restores excluded from admissions. Verify the same identity against Weave's reported evictions. Inspect each graph during separate work replay to verify slot totals, child counts and depths. Report interior joins when newly discovered. Count shared clocks after the first link, once per request even across multiple links. Confluence has no such counter.

Run a single pinned Node process with OMP_NUM_THREADS=1 and loaded modules. Use one complete warmup and eight measured blocks. Within each block sort episodes by hash of ID and block ordinal. Rotate method indices [0,1,3,2] with a fixed hash-based starting offset for each episode and increment that offset each block. Every method occupies each position twice. Each ordered pair of distinct methods occurs twice in immediate succession within that episode across the eight blocks.

Read integer nanoseconds from process.hrtime.bigint before plan construction, after construction and after each returned frame. Charge construction, host edits, selecting saved inputs, guest evaluation and delivery to the caller. Descriptor cloning, oracle generation and answer validation occur outside the timed region. The first interval includes construction and one call. Report the next five and last twelve calls separately. All timing includes possible garbage collection, scheduling and JavaScript optimization effects.

The primary statistic divides the sum of the forty Confluence episode medians by the corresponding Weave sum for full episodes. Also report ratios for each input track, matched per-episode medians of within-block ratios, paired wins, marginal costs, work and capacity. The ledger includes all repetitions. Warmup readings are excluded from estimates. Synthetic readings validate score scaling. Damaged outputs, timestamps, order, work commitments and impossible counts must be detected. The [independent scorer](audit.py) recomputes timings, wins, order balance, work and heap statistics.

## Auxiliary controls

A second process repeats the one-return live track in balanced blocks under forced Confluence, forced Weave, the inherited dense scalar decoder and automatic Weave routing. Announce eighteen expected calls for this auxiliary comparison. Measure the complete episode from construction to the last response with two timer reads. Keep actual routing counts and check every reply. These observations are separate from the primary ledger.

Collect heap data in sixteen isolated Node processes using explicit garbage collection. Rotate through the four primary configurations four times with balanced position. Each process builds, verifies and releases the forty plans before baseline collection. Build and retain fresh plans for a second reading. Inspect them and release them for a third. Collect twice before each reading. Report median retained minus initial heapUsed and the release and drift measurements. Also preserve arrayBuffers, external and resident readings. Some counters overlap. These snapshots exclude peak scratch space and depend on runtime behavior.

Run `make check` here to verify the recorded schedules, scoring, engine work and endpoints. Fresh collections write under the build directory.
