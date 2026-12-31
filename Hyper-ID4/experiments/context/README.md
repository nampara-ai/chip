# Hyper-ID4 Context

[Try the offline lab](app/Context.html) · [Walkthrough](app/README.md) · [SDK](API.md) · [Compiler](web/context.js) · [Proof](Proof.md) · [Decoder proof](rank/Proof.md) · [Protocols](Protocol.md)

A later stage can see several possible values left by the first stage. Context preserves each distinct vector that reaches it, executes its actual instructions and deliveries on that vector, and computes when the earlier stages will hand control back. This admits feedback that changes the timing of the next event even across fifteen stage boundaries.

In one [held-out mesh](lab/README.md), the last stage sampled an odd bit from the first. With the conditional wire active the second stage ran again on the next round. Muting its payload delayed that activation until the thirteenth round. Flipping the sampled bit removed the difference. Every one of the 64 positive profiles had a causal timing witness. The previous compiler declined certificates on all of them.

## Three results

**Multiple handoffs.** The compiler treats the earlier RAM prefix and local digit together as a vertex. Recursively summarized first passages handle backward writes, variable-length routes, absorption and stalls. Exact elapsed clocks, first public events, all ordered wire counts, full PC and scratch effects survive composition. All 32 positive ROMs compiled on both starting profiles. Eight more images exceeded the 32-vector cap. They refused forced acceleration and returned correct ordinary fallback results. Quiet RAM periods ranged from 1.19 to 6.15 quintillion returns. The [independent interval calculation](lab/truth.py) checked clocks, state and timing envelopes.

**Direct clock decoding.** A unique continuing input with full lower reachability permits a second representation. A quotient resolves whole laps. Ordered local weights select the final path through possibly nonlinear basins. At most 65 local comparisons, 99 weight inspections and 256 scalar steps suffice after preparation on sixteen digits. The [28-image test](rank/README.md) reached both decision bounds. Its 1,832 answers matched Feedback. Of these, 1,040 also matched independent Python distance calculations. Three newer families use Feedback for absolute wide positions and have additional scalar and interval checks.

**Adaptive selection.** The selector prices program structure using a [development calibration](train/ledger.json), estimated reuse and observed scalar expenditure. It can delay compilation, exploit a resident proof or stop cheaply on publication. The [first measured selection](bench/README.md) took 53.12 ms against 47.66 ms for dense and 214.00 ms for forced compile across 24 short traces, using sums of medians. One bad estimate for a fallback accounted for 8.54 ms of excess cost. The optional [interpolated estimator](adaptive/Proof.md) fixes that pricing weakness and tempers reuse hints. On [72 further held-out traces](adaptive/race/README.md) it took 6.03% longer than the original. A [shared-engine control](control/README.md) on those same traces gave 10.1% to 12.0% lower times in three processes. Keep the original as default. The timing evidence depends on the host runtime and several expensive cases. Prediction remains the weakest of the three results.

## Scope of the measurements

The [first timing study](bench/README.md) includes mixed long plans with two clock queries of 2^48 and two return queries of 2^40, construction, input edits and reuse. For the four new direct-decoder ROMs the median paired Feedback-to-Context total ratios were 1.98×, 3.28×, 3.41× and 2.81× at 6, 8, 12 and 16 digits. One cold six-digit ratio was 0.99×. For four new unsynchronized chains that Feedback could not certify, complete four-call medians ranged from 4.60 to 47.64 ms. A changed register can require a second build.

These are exact digital state evaluations in Node, including scalar tails. Ninety-six handoff requests reached at least 10^100 guest clocks. The processor can answer such a query by evaluating a mathematical summary. This study makes no native GHz or transistor-fidelity claim. External interventions require new queries at the intervention boundaries. Worst-case prefix diversity still grows exponentially. The resource limits and earlier fallback engines are part of the contract.

## Evidence trail

The parent is [published Feedback](https://github.com/nampara-ai/chip/tree/e7ee789904103fd0fead92dc401cc82ebc72a18f) at tree 40739c0c845bf7646e570d6a254b0890d4c0fe99. The original [freeze](FROZEN.sha256) preceded the first 92 images. The [first evidence snapshot](FIRST.sha256) retains the adverse selector timings. A [second freeze](adaptive/FROZEN.sha256) preceded three more draws of 24. Production accepts ROM bytes, device descriptors, requests and reuse hints. The formulas for the sampled programs live in the testing and demonstration directories.

| Study | New ROMs | Checks |
| --- | ---: | --- |
| [Multiple handoffs](lab/README.md) | 40 | 1,920 accelerated replies, 96 ordinary controls, 384 causal comparisons |
| [Direct decoding](rank/README.md) | 28 | 1,832 accelerated replies, 362 publication stops |
| [First timing](bench/README.md) | 24 | 608 replayed requests, including fixed controls and policy repetitions |
| [Second timing](adaptive/race/README.md) | 72 | 1,368 replayed requests, including fixed controls and policy repetitions |

[All 164 byte images](tests/complete.json) are distinct and separate from Feedback's 92-image campaign and the 34 calibration ROMs. Two pairs of calibration circuits share bytes with different wiring, giving 36 development configurations. The draws are internal holdouts from known families. No estimate of success on uniformly random ROMs follows. Different checks share some implementation and specification dependencies.

The [C17 release and sanitizer check](native/README.md) exercised 213,312 certified rows, 3,412,992 row executions and 5,383 scalar windows for a total of 60,741,515 instructions. The [trajectory test](tests/orbits.js) independently enumerated small orbits on 768 fixed programs. Supplemental [handoff](tests/faults.json) and [rank](tests/rank_faults.json) mutation checks obtained wrong-answer witnesses for 21 and 15 source faults, respectively. The two equivalent source edits and clean implementations matched their respective 3,650 and 2,198 answers. Separate payload and timing ledger perturbations test the comparators.

## Replay

From this directory in a complete checkout use Linux, Node 24, Python 3.12, GCC with AddressSanitizer and UndefinedBehaviorSanitizer, GNU Make and coreutils. The browser suite uses Python Playwright with Chromium. Set HYPER_ID4_BROWSER to a local Chromium executable if needed. Scratch outputs go in Hyper-ID4/build/context.

| Command | Scope |
| --- | --- |
| `make verify` | Check parent, both freezes, first and final evidence digests. |
| `make -j4 check` | Repeat numerical checks, saved timing replay, mutation, C and offline application tests. |
| `make -j4 replay` | Include offline browser interaction at seven viewport widths. |
| `make parent` | Run Feedback's complete replay separately. |
| `make race CPU=3` | Select an available logical core and collect separate timing files in the build directory. |

The [final manifest](EVIDENCE.sha256) covers every tracked file here except itself. Replaying a ledger checks decisions, state, inputs, schedule, recorded timing constraints and derived statistics. New host times can differ. Performance has no pass threshold.
