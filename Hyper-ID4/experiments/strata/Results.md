# Strata results

Strata is a development branch of [Hyper-ID4](../../../README.md) built from [frozen Mosaic](https://github.com/nampara-ai/chip/commit/77995e0bc77321bad0e3ca362f2ddefd4198dd87). It adds a C++17 calendar, an automatic selector and a compiler that passes checked pulse schedules between layers. The [SDK](README.md) and [workbench](sdk/Workbench.md) describe the API and the factory, grid and cascade simulations.

**Main result.** All 128 chains compiled, including 32 chains of depth 33. On four separately timed 33-stage chains at roughly 100,000 ticks, the warm hierarchical runner took 0.610 ms and beat the faster of two native paths by 73.04 times. A fresh automatic answer including compilation took 8.017 ms and beat the warm native controls by 5.56 times. Dense feedback remains an open problem. The independent evaluator's feedback graphs all required fallback.

## Publication order

| Step | Record |
| --- | --- |
| Publish the compiler, proofs, app, test plan and generators | [9f76c52](https://github.com/nampara-ai/chip/commit/9f76c52085bf7ee47d30e3213784f3cd228173b1) · [manifest](FROZEN.sha256) · [design](Protocol.md) |
| Draw 128 bits of OS entropy, run the prescribed comparisons, generate correctness panels | [Primary seed](evidence/SEED) · [mixed](evidence/mixed.json) · [depth](evidence/depth.json) · [timing](evidence/race.json) · [scale](evidence/scale.json) |
| Publish primary results and the separately written transfer generator | [ac04d0c](https://github.com/nampara-ai/chip/commit/ac04d0c56f7a88ac485f6c59d8a6743becc3dccb) · [manifest](TRANSFER.sha256) · [design](transfer/Protocol.md) |
| Draw another 128 bits and evaluate the new family | [Transfer seed](evidence/TRANSFER_SEED) · [complete ledger](evidence/transfer.json) |
| Preserve fresh-process repeats of the primary timing run | [16eee34](https://github.com/nampara-ai/chip/commit/16eee3484c8334b170f09d01a089ab08379f4922) · [second](evidence/repeat2.json) · [third](evidence/repeat3.json) |

Both remote freeze trees were checked against local Git trees before their draws. The compiler freeze tree is `da9df8ad43beb4cb588c3f6bd2d1e60aaf6559e3`. The transfer freeze tree is `eeeed9a9fd610b5e914b31ed8d97c0a4374f797d`. The transfer protocol's local compiler commit c20bfee maps to the first published tree. The compiler developers knew the first generator families. The separate evaluator designed the converging-stream family after the compiler freeze using public interfaces and a development seed. This is an internal independent implementation within the same project. Timing replications reuse the same workloads.

## What the math establishes

A layer can export the exact number of pulses through a requested tick and the precise arrival of a numbered pulse. Suppose its recurring schedule produces r pulses in L ticks and an outgoing link selects every d-th pulse. Each repeated schedule moves the selector by r modulo d. Its starting phase returns after d/gcd(d,r) copies. Thus L times that factor gives a valid period for the selected stream. The initial pulse total and phase determine the first selected ordinal. The receiver computes that ordinal directly.

The compiler merges selected inputs in declaration order at ties. It proves a controller return at a repeated reset or through an autonomous cycle, then verifies an affine payload transformation over integers modulo sixteen. A translated basis determines every column because the permitted primitive operations already establish affinity. Applying a power of the map gives the payload after complete periods. A prefix and a partial period account for either end of the interval. The resulting node exports the same counting and positioning operations. Induction proves the rule for every accepted layer. The proof includes the state after all deliveries at the first watched mark.

This construction charges work for selected deliveries and stored transformation frames. It can handle an enormous period with very few relevant deliveries. A dense union of clocks can exceed the construction budget. Relevant limits include 4,096 selected events and 262,144 estimated matrix entries by default. Unresolved feedback cores and failed guards lead to alternate execution. Exhaustion of all available methods raises an explicit error.

* [Hierarchical composition, guard conditions and proof obligations](sdk/Hierarchy.md)
* [Native scheduling, verified guest instruction costs and recurrence](sdk/Native.md)
* [Automatic selection and reuse of a verified return](sdk/Selector.md)

The arguments assume the documented Mosaic semantics and closed intervals between interventions. The compiler consumes program declarations and snapshots. The lab supplies seeds, workload identities, independent answers and scoring rules. Planner thresholds are tuning choices. The results concern program observations at discrete boundaries. A simulation tick can contain many ID4 instructions or none. All host measurements below use wall time.

## Held-out correctness

| Panel | Coverage | Observed outcome |
| --- | --- | --- |
| Mixed | 256 systems, eight equal cohorts, 1,610 requests | 9,660 complete comparisons matched. 98 hierarchy acceptances and 158 declines |
| Chains | 128 graphs, 32 at each depth, 1,280 primary deadlines | All compiled to requested depth. All answers and rechecked certificates agreed with the arithmetic reference |
| Independent transfer | 60 eight-machine graphs, 828 requests | 5,448 comparisons matched, 240 watched hits and 180 misses |
| Separate scaling panel | 16 additional chains | All four short and wide query groups matched independent endpoints. Every designated wide automatic query chose hierarchy |

[Mixed tests](sdk/Panel.md) used 31,715,038 literal guest steps across both coordinate systems. They included 256 splits and edits, 165 first hits with predecessor checks, 91 misses and 32 tie cases. The [depth oracle](lab/depth.js) computed reset deadlines and followed functions on sixteen digit values independently of engine matrix powering. It also checked 390 short endpoints literally. Each of the 128 chains received an extra payload substitution, a first-hit check and a distant automatic request. The largest generated output spacing occupied 926 bits, the largest deadline 2,959 bits. The largest selected delivery count during construction was 126. These are bit lengths and construction counts. No literal run traversed the enormous deadlines.

The [transfer evaluator](transfer/check.js) combined irregular bursts, finite pulses followed by silence, ordered simultaneous commands and changes to controller state and counter residues. The 48 required graphs each reached depth five from reset and from an edited state, for 96 accepted builds. A separate literal return search established 48 large endpoints. The twelve additional feedback graphs produced 24 unresolved-core declines. Every bounded fallback agreed with the literal reference. Those cases supply evidence for refusal and recovery. Deep compilation of those feedback structures remains unachieved.

## Primary comparisons

Linux 6.18.64, AMD EPYC 9V74, logical CPU 3 pinned, one OpenMP thread, Node 24.24.0, GCC 14.2.0. Raw times use integer nanoseconds. Each ratio is reference median divided by candidate median on one graph, then geometrically averaged over graphs. Larger than one favors the candidate. The first run is primary. The next two columns show new processes on the same CPU. Each main ledger records 3,894 samples and 46 overlapping summary groups. The [measurement protocol](sdk/Measurements.md) fixes order, cost boundaries, population and reference methods.

| Reference / candidate | Wins on first run | Primary | Repeat 2 | Repeat 3 |
| --- | ---: | ---: | ---: | ---: |
| Mosaic calendar / Strata native, fixed applications | 6/6 | 86.864 | 94.818 | 78.701 |
| Fastest fixed Strata series / automatic, feedback | 1/16 | 0.775 | 0.815 | 0.833 |
| Mosaic checked product / Strata hierarchy, feedback | 16/16 | 1.692 | 1.766 | 1.788 |

**Native scheduling.** With recurrence skipping disabled, the warm calendar handled every occupied tick. Its skipped total was zero. Across two applications at three sizes each, the geometric mean latency for 1,024 ticks was 130.37 µs. Mosaic took 11,324.23 µs. The frozen specialized C++ event control took 20.85 µs, giving it a 6.25 times advantage over the new calendar. That control omits guest cost accounting, watch support, timed input validation and the language boundary. This comparison includes all those differences. No individual source of the gap has been isolated. All six application hierarchies declined. Their hierarchy-labelled timings include fallback.

**Automatic selection.** On sixteen feedback pairs, fresh five-request sessions at increasing deadlines took 496.14 µs automatically, 1,980.92 µs with Mosaic's adaptive scheduler, 756.79 µs with forced native and 384.46 µs with forced recurrence. Automatic beat Mosaic on 16/16 and forced native on 14/16. Its geometric mean elapsed cost exceeded the fastest fixed method chosen separately per graph by 29.1%. Forced recurrence was fastest on 15/16 in all three processes. The primary series contained 200 native and 200 recurrence choices, 60 return-law checks and 75 law reuses. The selector made zero hierarchy construction attempts on this series. The result measures scheduling and return reuse.

**Feedback hierarchy.** All sixteen pairs produced a single checked core at depth one. The runner reused the existing feedback proof and avoided general product assembly. Its warm latency was 61.44 µs versus 103.96 µs for the Mosaic product. Forced native recurrence took 31.82 µs. The deep hierarchy test below measures actual cross-layer composition.

## Further timing results

| Reference / candidate | First-run wins | Primary | Repeat 2 | Repeat 3 |
| --- | ---: | ---: | ---: | ---: |
| C++ event / Strata native, applications | 0/6 | 0.160 | 0.187 | 0.195 |
| Mosaic adaptive / automatic, increasing feedback | 16/16 | 3.993 | 3.854 | 3.930 |
| Mosaic adaptive / automatic, nearby feedback | 16/16 | 90.412 | 79.671 | 85.287 |
| Fastest fixed / automatic, nearby feedback | 7/16 | 0.959 | 0.802 | 0.998 |
| Mosaic product / automatic, long feedback | 13/16 | 0.912 | 0.960 | 0.923 |
| Mosaic product / hierarchy, long feedback | 0/16 | 0.677 | 0.683 | 0.717 |

The nearby sequence requests five adjacent deadlines with a shared origin. The primary automatic session used 300 verified return reuses across 80 timed sessions. The strong predecessor ratio depends on Mosaic's expense on that request pattern. For long feedback near a million ticks, automatic lost on geometric mean despite winning most graphs. A small number of slow outcomes matter. The four nonlinear pairs also required fallback in the main hierarchy panel. The [raw ledgers](evidence/) retain all rows.

## Follow-up on the largest selector loss

In feedback14 the automatic policy used recurrence in all seven long samples. Its primary median was 2.236 ms. A warm hierarchy took 0.066 ms. A [separate proof and diagnostic](review/Anchors.md) establishes a sharp bound of four times the number of payload digits in control cycles to enter an orbit under the affine core assumptions. Applying that bound after establishing the laws reduced summed residual calendar boundaries on the long panel from 58,031 to 11,759. Using the widest independent payload block tightened the bound and reduced the count to 11,119. This exploratory count excludes discovery and verification. The frozen policy and all reported timings predate this follow-up.

## Scaling by depth

Four new graphs per depth. The reference is the faster warm median of native event and native recurrence on each graph. Short queries cover roughly 100,000 ticks. Build time measures the checked hierarchy on a precompiled program once per graph. Warm execution uses that hierarchy. Fresh automatic time includes program compilation, selection and the answer. The wide column measures a separate large deadline. Each value is a geometric mean. Times are milliseconds.

| Depth | Build | Warm | Warm advantage | Fresh automatic | Fresh advantage | Fresh wins | Wide warm |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 4 | 0.695 | 0.060 | 18.02× | 1.037 | 1.04× | 3/4 | 0.048 |
| 9 | 1.481 | 0.127 | 28.54× | 3.034 | 1.19× | 2/4 | 0.166 |
| 17 | 2.365 | 0.346 | 53.72× | 4.821 | 3.85× | 4/4 | 0.379 |
| 33 | 5.244 | 0.610 | 73.04× | 8.017 | 5.56× | 4/4 | 0.908 |

Warm execution won on 16/16. Fresh execution won on 13/16. The weakest fresh ratio was 0.1845 on a four-stage system. All four 33-stage fresh ratios fell between 5.13 and 5.92. The four deepest serialized proofs occupied 28,793 through 63,631 bytes each, excluding caches. The native comparisons apply to the short panel. Wide latencies stand alone. This is one timing pass on a structured family with sparse divided resets and scalar affine payloads. The sample supports a result for that family. More general clock mixtures can produce large joint periods with many relevant input events.

## Verification and replay

The fixed native suite exercised 899 requests, 446 literal comparisons, 6,735,091 guest steps, 30 malformed public inputs and 12 rejected native packets. The standalone kernel also ran with AddressSanitizer and UndefinedBehaviorSanitizer. The JS binding ran in the optimized process. The 19-system panel included analytical checks at one billion ticks, eight billion guest calls, 138 billion guest instructions and a separate 4.096 trillion rejected deposits. The hierarchy suite made 648 comparisons and rejected sixteen altered claims. The selector suite ran 29 checks including twelve refusals.

The [audit](review/Protocol.md) tested thirteen one-expression implementation changes. All thirteen were detected. The frozen timing checks reject eighteen main-ledger mutations and five scale-ledger mutations. A separate Python implementation recomputes timing summaries with 60-digit decimal arithmetic. These checks establish consistency and sensitivity to the named faults. The proof and test scope includes trusted shared primitives, runtime and toolchain assumptions. The implementation has no end-to-end formal verification.

From this directory on a supported Linux host with the [SDK prerequisites](README.md), run

~~~sh
make -f Release.mk replay-all
make browser CHROME=/path/to/chromium
make app
~~~

The first command verifies manifests, builds from source, runs deterministic tests and sanitizer checks, reproduces both draws and executes the [supplemental checks](review/). The browser test uses Python Playwright. The app binds locally. To collect fresh timings separately choose an available logical CPU and run `make measure CPU=3` with that CPU number. The output goes into the build directory. The checked-in observations remain unchanged.
