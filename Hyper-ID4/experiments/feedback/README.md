# Hyper-ID4 Feedback

[Offline experiment](app/Feedback.html) · [Walkthrough](app/README.md) · [SDK](API.md) · [Proof](Proof.md) · [Engine](web/feedback.js) · [Reproduction protocol](Protocol.md)

A later stage can write into an earlier stage, changing when it runs again. Feedback discovers two structures that make this interaction exactly computable. Both handle variable-length execution, arbitrary clock positions, stops on the first public event and ordered wire counts. The target is the 92-bit digital architecture and its synchronous interface.

**All 4,488 direct requests on 92 distinct new ROMs matched.** The compiler accelerated 4,368 requests and handed 120 controls to the frozen fallback. Across all 64 long-path profiles, suppressing the last stage's write to the first changed when the second stage next ran. The compiler received instruction bytes, observation and wire descriptors, initial state and request. Program layout metadata, named fixtures and answer formulas live in the laboratory.

## Try the intervention

Open [Feedback.html](app/Feedback.html) locally. At clock 93 both copies of the default program agree. On clock 94 the sixteenth digit writes six back to the first. Choose **Next carry**. The live circuit has executed the second stage twice by round eleven. The muted circuit reaches its second activation on round seventeen. Both copies execute identical ROM bytes. Only the last wire's scale changes. Select the earlier stage to inspect its physical address, digit and store count. A separate arithmetic calculation checks both replies.

## Two mathematical results

**Coupled groups.** When an instruction or delivery crosses an earlier group boundary, the compiler merges the affected groups and traces every joint input. Groups support one through three digits each. At a valid cut only an activation count travels forward. A mean-cost identity cancels internal charges and bounds the deadline search at **23 cumulative cost probes** for the entire accepted class. The largest observed search in the [coupled study](lab/README.md) used six.

On sixteen full-width profiles, eight nonlinear pairs have a joint minimum RAM period of exactly 2⁶⁴ rounds. Every period contains between 1,255,948,530,102,923,728 and 1,398,803,962,736,239,696 actual backward toggles. A [separate count](lab/periods.py) recovers the exact clock cost and transfer totals from local frequencies. Changing just the later digit changed its own future activation count within two to eleven rounds in every paired intervention.

**Synchronized handoffs.** A sixteen-digit feedback loop would require 2⁶⁴ entries in a joint transition table. If every continuation into a stage leaves all preceding digits in a known configuration, we can calculate the path back to that stage from whatever state its feedback creates. Earlier paths are shared. Each stage needs sixteen input rows. The resulting finite prefix and repeating sequence are stored as a graph of concatenations. The compiler can represent permanent stalls at intermediate stages.

The [derivation](Proof.md) bounds a renewal query by **530 node inspections** and up to one scalar segment of at most 256 guest instructions. The bound is independent of the requested horizon. The largest observed traversal in the [span study](span/README.md) inspected 379 nodes. Integer bit length, vector width, construction, proof calls and final state reconstruction have separate costs. The node and probe bounds count different operations.

The sixteen bridge profiles each produced the predicted minimum period of 2⁶⁴ − 120 rounds. In the normalized local order the sixteen endpoint feedback payloads run through a permutation of zero through fifteen, removing a total of 120 visits from a complete lap. The bridge programs cost 118,059,162,071,741,129,616 clocks per lap. The [benchmark ring](bench/Protocol.md) has different instruction paths and costs 119,288,945,009,988,433,056 clocks for the same number of rounds.

The independent span oracle assigns integer distances to a shared marker. A [supplemental direct inverse](span/direct.py) also locates a deadline through at most sixteen local searches over sixteen-entry tables. This narrower reference agreed on 7,760 queries, including 2,592 beyond 2¹⁰²⁴ clocks. It was developed after the sample and remains separate from the frozen compiler.

## Freeze and studies

Base [Cascade on GitHub](https://github.com/nampara-ai/chip/tree/319f412d87017b9aad28258cac0f21b3eb5621a0) and local mirror 45f4d41 have tree d213a3bdb9a98a9b86e679fa8a39c7d760b81a52. Freeze `6b544bd` fixes the compiler, proof, protocols, generators and drivers in a [33-entry manifest](FROZEN.sha256). After verification the team drew one operating system seed for each study. Both first outcomes were retained. The draws tested unseen instances from known, internally designed families. The team controlled sampling. Both Python references share the digital specification and earlier scalar CPU.

| Primary study | Programs | Replies | New path | Fallback | Deliberately damaged replies rejected |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Coupled groups](lab/README.md) | 60 | 2,440 | 2,320 | 120 | 1,584 |
| [Sixteen-stage loops](span/README.md) | 32 | 2,048 | 2,048 | 0 | 1,536 |
| Total | 92 | 4,488 | 4,368 | 120 | 3,120 |

The group study uses independent doubling, event counts and a binary clock search. The span study uses a distance potential and a separate clock inverse. The two suites include 1,632 wide calls, instructions inside partially completed rounds, simultaneous deliveries, long transient phases and public deadlines. Two publication bits fired together on clock 501,332,446,594,768,987 in the latest recorded public case. The endpoint includes the transfers on that clock. Seeds and records are available in [lab](lab/results.json) and [span](span/results.json).

Additional checks have separate scopes.

* [Enumerated orbits](tests/README.md) cover 900 development programs and 20,298 replies, including 398 early stalls. One development bug used JavaScript field order for state identity. The corrected reference uses a fixed architectural key.
* [Mutation controls](tests/faults.json) identify wrong returned data in 22 faulty compiler copies. A redundant-operation control preserves all 3,486 expected answers. Interior offsets were added after a damaged RAM write went undetected at complete boundaries.
* The [C17 verifier](native/README.md) reruns the frozen samples with the repository's packed CPU and independent delivery logic. It checked all 310,272 certificate rows, 1,437,696 sampled row executions and 4,214 scalar windows in both release and sanitizer builds. A coverage assertion exposed a lack of actual public hits in the first windows. The final set includes 128 targeted public intervals. Leak detection was disabled.
* The [offline experiment](app/README.md) covers 384 input configurations and seven tested viewport widths. Its ring-specific formula is separate from the compiler.

## Timing

The [timing study](bench/README.md) used Node 24.24 on one AMD EPYC 9V74 logical CPU. All 1,960 timed replies agreed. Timing is for exact state queries. Fresh measurements include plan construction inside a running process. Repeated calls immediately reuse the same plan and starting state.

| Program at 2⁴⁸ guest clocks | Fresh | Repeated | Last-stage stores |
| --- | ---: | ---: | ---: |
| Toggle pairs | 3.848 ms | 175.71 µs | 545,537,739,480 |
| Eight-stage ring | 2.596 ms | 65.08 µs | 162,151 |
| Sixteen-stage ring | 2.536 ms | 86.98 µs | 1 |

The sixteen-stage query covered 43,527,058,254,215 full rounds and five instructions. It traversed 194 nodes and skipped zero whole periods. The eight-stage case removed 10,134 complete periods. The toggle count is the number of final stores and associated wire firings. A zero payload can leave the target unchanged.

At small budgets the new engine won seven of twelve quiet paired trajectories against Cascade and ten against dense execution. Its best median paired ratio against Cascade was 26.74× on toggle at 4,096 returns. The three-digit groups, short sixteen-stage paths and early public stops show real construction penalties. A repeated eight-stage timing had 53.4% relative median absolute deviation. The [raw trials](bench/ledger.json) include all warmups and method orders. We make no speedup estimate against Cascade at the two largest targets. These endpoint measurements do not establish instruction-by-instruction throughput.

## Reproduce

Use the full repository. From `Hyper-ID4/experiments/feedback` on Linux, use GNU Make, Node 24, Python 3.12, GCC 14 and coreutils. For browser replay install Playwright and Chromium or specify the Chromium executable in `HYPER_ID4_BROWSER`. Generated outputs go below `Hyper-ID4/build/feedback`.

| Command | Work |
| --- | --- |
| `make verify` | Check [evidence](EVIDENCE.sha256), compiler freeze, parent manifests, app bundle and timing ledger. |
| `make check` | Reproduce both samples, independent formulas, direct decoder, C checks, mutation tests, saved timing replies and offline numerical comparisons. |
| `make -j3 replay` | Run all checks plus the browser suite. |
| `make parent` | Replay Cascade separately. |
| `make race CPU=3` | Use an available logical CPU for new measurements outside the archived results. |

## Limits

Both accelerators require a certified single-device region. The compiler can refuse a large, unsynchronized feedback component. Ordinary calls retain the parent fallback. Explicit wide calls require a proof. The current policy selects by eligibility. Predicting whether construction pays for itself on a particular short interaction remains open. The results cover the specified digital observations, with a new query required after any external intervention.
