# Chronicle experiment protocol

The [Continuity release](https://github.com/nampara-ai/chip/commit/2bf25e3ecdb98e0362a253897615b6f37e3e38c6) is the frozen parent. This experiment applies to its digital ID4 model and to a separate process-level factory. The factory runs in JavaScript using the scheduling and history modules. It is outside the ID4 instruction throughput comparison.

## Order of operations

1. Replay the parent. Implement and test the candidate on development examples. Capture the engine, checker, application, laboratory, references, tests and this protocol in FROZEN.sha256. Commit the manifest and publish its Git tree before generating a seed.
2. Draw one unsigned 32-bit integer from the operating system. Record it verbatim as evidence/SEED. Add the offsets below modulo 2^32. These are reproducible draws from known generators. The generators are public and the author runs the draw. No outside party blinds the experiment.
3. Run every comparison. Retain a failure, refusal or overrun as such. A repair affecting a frozen test requires a new freeze and seed with disclosure. The original draw becomes development evidence. Measure timings sequentially on one pinned logical CPU. Record enough raw data to recompute scores.
4. Check the timing ledgers, rerun the draw and compare the recomputed records exactly. Freeze evidence separately. An archived timing replay validates structure, algebra and correctness evidence. Plausible forged timestamps can evade those checks.

## Held-out comparisons

| Offset | Suite | Prespecified scope |
|---|---|---|
| 0 | Laws | 128 programs, fresh layout, controller, operator mixture and payload. Hold back a repeated bias and subtraction subprogram plus two extra conditional operations from development generation. |
| 1 | Fabric | 128 draws of messages, dividers, edits, read and public barriers, board programs and very wide clocks. |
| 2 | Connected processes | 32 pairs of generated recurrent ROMs, with ordered message delivery, sampled dynamic writes, read barriers and edits. |
| 3 | Factory | 80 randomized systems plus fixed stress cases. Check projected, selected and event-scheduled states against direct ticking where feasible. |
| 4 | Factory performance | One, four, sixteen and sixty-four cells over an hour. A day at one cell. Four cells with 8, 24, 128 and 512 requests. One irregular panel. |
| 5, 6, 7 | ID4 performance | Three additional programs from the held-out source generator. Each has the same executable bytes across VM methods and a matched precompiled C implementation. |

The development generator already exposes all primitives and the compiler author knows the families. The withheld compositions and random instances test transfer within those families. Coverage of arbitrary C programs, arbitrary machine instructions or unrelated application domains remains unmeasured. Source tests use a post-update controller guard. Nested or unrepresentable operations are deliberately outside the language.

The release requires zero wrong successful results, rejection of the negative control suite and reproducible deterministic records. A proof refusal receives no credit for acceleration. Include every measured losing panel. No timing value is a correctness assertion.

## Oracle separation

* The source compiler constructs payload columns by evaluating the source on points. The checker symbolically executes actual bytes using modular coefficient vectors, rejecting uncertified control or effects. Its result is bound to a cloned executable and observation specification.
* Frozen Dispatch dense compares short executions including interiors, publications, splits and edits. The independent wide evaluator obtains a full controller lap from direct execution, evaluates sixteen input points and powers their images in a different order. The mathematical assumption of affine closure is shared with the checked law. Full-state periods on small cases and the earlier 64-byte fixture provide separate controls.
* The C host lowers the source arithmetic to ordinary C, establishes sixteen costs by stepping and executes every completed traversal with that code. It reconstructs each unfinished traversal through scalar instructions. The frozen JIT uses jit_compile_rom with no cycle search, state skips or exact compilation. Each C result must agree. The scalar C engine checks all deadlines through 65,536 and every 128th request. The JIT and scalar C routines share the ID4 header. The laboratory compares every successful JS result with the C answer.
* Native development runs include an ASan/UBSan instrumented harness and compiler. The separately generated shared object uses the frozen JIT compiler flags. This host does not support LeakSanitizer under tracing. Leak detection is explicitly off. Production timings use an ordinary optimized build.
* The fabric and factory have independent small-step comparators, additional conservation checks and split or wide checks. The browser replay compares from its stated checkpoint using the event scheduler.

## Performance accounting

The VM experiment uses 2,097,152 requested clocks divided among 1, 8, 24, 128 and 512 independently edited entry states. Each group starts with a new JS plan. A sixth group makes one billion-clock request. The two automatic policies disable the optional native worker in the interaction groups and enable it at one billion. The dedicated JIT arm always uses the native backend without exact evaluation. The frozen policy, the new selector with descriptions stripped, raw inference with checking, and the supplied checked law all run in a warm Node process. Rotate their order across eight trials. Alternate C host/JIT query order. Reload the JIT once per trial, sharing that module across groups. Charge its full build to each standalone panel. The C host pays its cost-table setup in each comparison. C setup and first-answer costs are reconstructed from separate timers.

Time plan construction from resident representations and the full query calls. Sum calls for the group and add plan construction for the total. Source translation and preparing the precompiled C laboratory binary are reported separately. Exclude process startup, fixture generation, answer comparison, serialization and disk I/O. The host and JIT timers are within C. The JS timers include the JS request interface. The separately reported GCC time also builds laboratory infrastructure. Peak RSS is the high water mark of a process across methods, excludes compiler child processes and cannot be allocated to a single method. Record retained power bytes separately. Native guest clocks per second apply only to the dedicated JIT. Report state-query latency for shortcuts.

Summaries use the median and nearest-rank p95, which is the maximum for eight samples. Retain raw per-trial totals, first calls, method mix, verification cost, setup, steps, folds, and refusals. Compare like-for-like successful panels. Assess separately the cost of supplying a law versus discovering the same law. Treat three ROMs and a single host as a limited sample. Repeated timings on a given ROM measure timing noise, not independent program draws.

The selector's known panels run all 24 permutations. Factory paired episodes include construction, edits, state production and retaining replies in a warm process, two warm-ups and eight timed pairs with alternating order. Ratios above one favor the candidate. [Selector design](sdk/Selection.md) and [factory model](sdk/Factory.md) specify scope. A useful result must reduce total work or paired end-to-end latency on a named held-out task with correct observations. Publish other outcomes alongside it. No universal improvement follows from a selected case.
