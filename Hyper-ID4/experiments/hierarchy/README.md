# Hyper-ID4 · Adaptive event queries and processor groups

[Experimental protocol](Protocol.md) · [Proof of quiet intervals](Proof.md) · [Group semantics](Tree.md) · [Automatic partitioning](partition/README.md) · [Timings](bench/README.md) · [Blind ROMs](blind/README.md) · [Network checks](network/README.md)

This research branch builds on the [first-event experiment](../events/README.md) at 6b7b061. The v3.8 product, native JIT and packaged SDK are unchanged. The work targets observable instruction boundaries in a deterministic virtual machine. The architectural state is 92 bits per processor. Physical waveforms, asynchronous devices and general shared-memory traffic are outside this model.

The host asks for the earliest event or a deadline. It can change the observation, read and edit the returned state, and resume. The runtime shares a ROM's transition and clock expressions across different observations. A parent can treat a group of communicating processors as one source of externally visible events. With explicit wiring the supplemental mapper can find independent groups automatically.

## What worked

A [designed thirty-processor system](partition/README.md) had a joint period of 8,215,695,369,481,600 clocks. Its complete state could never repeat within the chosen 1,000,000,000,000,123 clocks. The mapper found fifteen local groups from the flat link masks. The scheduler verified smaller recurrences and returned all thirty states after executing 16,554 scalar instructions. The leaves had all symbolic acceleration disabled. The arithmetic test checked 1,470,361,187,598,240 logical link firings, an external edit, the next two simultaneous signals and their effects. Median query time including grouping was 114.549 microseconds on this host. At the separately measured 65,536-clock horizon the same approach took 112.406 microseconds against 25.383 milliseconds for the direct synchronous C control. The fixture has unusually favorable local periods and a long interval without a public event.

A separate [three-processor trial](Tree.md) combined a symbolic alarm with a pair exchanging private messages. The alarm forced the scheduler to discard a speculative run and replay the pair to clock 93,824,992,236,874. All 37,529,996,894,749 logical transfers and the full state matched the independent calculation.

Across four distinct watch requests on each of two ROMs, shared forced composition took 7.31 and 7.80 milliseconds. Rebuilding for each request took 65.09 and 81.01 milliseconds. The initial four requests have no repeated watch. The shared transition work survives a changed question. This comes with a memory cost. The live shared runtimes held about 10.64 MB each and the compact pools of four older plans held about 0.49 MB each. The timed trial retained all scratch storage. On a separate small fixture explicit trimming reduced the retained allocation from 10,546,288 to 61,776 bytes and subsequent graph expansion still worked.

## Where the current policy loses

A generated register monitor won every charged sequence against both automatic modes on the sixteen fixed catalog cases. That comparator already had native code for the specific ROM and observation. Dynamic plans paid construction inside the measurements. AUTO used scalar stepping as its fallback. Seven of sixteen warm medians favored AUTO. The forecast variant won eight warm medians and improved charged wall time over AUTO on fourteen programs. Both automatic modes spent effort compiling Ripple32 and Hist32 without using a single certified block. The two additional long sequences favored AUTO over the register monitor by 19.80 and 9.19 in total wall time. See [measurements and all samples](bench/README.md) for setup, warm timings, guard misses and outliers.

Grouping has a cost too. The direct synchronous C control won at 128 clocks on the partition fixture. In the separate dense 128-leaf control, manual grouping increased leaf calls. Replay can spend work twice. The first randomized tree study got every answer right and missed a coverage goal because all trial folds were discarded. The [recorded extension](network/README.md) exercised committed folding in sixteen calls. The original cohort and its coverage miss remain separate.

These are exact state and event queries. The runtimes count certified and repeated intervals as modeled clocks. All comparisons here use latency or actual host work. The study establishes no native processor frequency, universal crossover, instruction-level electrical fidelity or speed estimate for application software.

## Embedding

Compile a C17 application with [runtime.c](runtime.c) and include [runtime.h](runtime.h). This translation unit includes the parent event implementation, so link it once. Add [tree.c](tree.c) for groups and [partition/map.c](partition/map.c) for automatic partitioning. The standalone comparison programs show the interfaces in use. Both an individual runtime and a tree may be called repeatedly. The host must serialize access to shared mutable runtimes.

Initialize a ROM using `id4_rom_init`. Create an `Id4Runtime` with `id4_runtime_new`. The runtime copies the image. Zero options select AUTO, 262,144 graph nodes and eight observation slots. A node limit of one forces scalar stepping. The maximum is 4,194,304 nodes with up to 64 slots. A failed initial allocation or invalid option returns null.

Call `id4_query` with the runtime, watch array and count, initial state, guest deadline, action budget, expected comparable uses including this one, and output pointer. Use one expected use for a single request. Valid flags and flag masks fit four bits. Each of up to 64 watches compares selected bits of the executed opcode and resulting state. Bits outside the mask are ignored. A null array is permitted when the count is zero. An empty list requests the deadline state.

A false return denotes invalid arguments. On success a nonzero hit mask marks the first matching clock. Every set bit identifies a match in the current array order. Otherwise a returned elapsed count equal to the requested deadline completes the query. A smaller count means the action budget stopped it. Resume with the returned state and the remaining deadline. A zero budget or deadline makes zero progress. Each accepted jump and each individual instruction consumes one action. Compilation consumes host resources separately. Use `UINT64_MAX` actions to finish any representable guest deadline, subject to available host time.

The result obeys `elapsed = scalar + certified` and `scalar + blocks <= actions`. Inspect `id4_stats` for graph levels, binding builds, cache hits, evictions, resource failures and allocated bytes. A cache hit may refer to a binding still using scalar execution. The byte counter covers allocations retained by the runtime, excluding temporary frontier space, allocator overhead, scheduler workspace and code. Call `id4_runtime_trim` to compact retained graphs and release construction tables. Later specialization can recreate those tables. Release the runtime with `id4_runtime_free`.

For group calls, create leaves and give their parents explicit links and a public mask. Use [the tree interface](Tree.md) to specify nested groups or [the partition interface](partition/README.md) for flat input. Link payloads are fixed signed increments to a selected RAM digit. At the earliest public clock, every instruction has completed, all ties have been collected and all triggered writes have committed. Host inputs must be scheduled at call boundaries. The implementation executes sequentially on the host.

## Selection and cache policy

STEP always executes ordinary watched instructions. COMPOSE attempts to construct powers up to the bit length of the remaining deadline within the graph limits. AUTO uses a deterministic cost heuristic. It keeps elapsed guest clocks for the cached observation and adds the product of current deadline and forecast uses with saturating arithmetic. A new core requires at least 2,097,152 demand units. A new observation on a live graph requires 65,536. A cold qualifying request first tries up to 4,096 ordinary instructions, bounded by the deadline and one quarter of its action budget.

The estimated cost of growing a level is 2,048 plus 24 times the number of nontrivial decision operations charged by the builder on the preceding growth. The runtime debits observed construction work for additional levels and certificates. This is a structural estimate in heuristic units. The selector uses a compiled binding when the largest level's lower bound on clock cost covers eight units per changed output or variable price bit plus eight. The lower bound is the larger of the number of complete returns and the sum of the price bits always set. All constants are global. The selector receives no image names, special addresses, expected outcomes or known periods. Correctness rests on the [certificate proof](Proof.md) even when a cost estimate is poor.

The cache uses least recent use and recognizes mutual clause coverage, including reorderings, duplicates, masked-out value changes and some redundant conditions. A new observation can reuse previous transition powers. The builder tracks all live observations when collecting graph nodes. Exhausting a resource can stop further growth for a binding or core until eviction or reconstruction. Earlier certified levels and individual stepping stay available. Short calls with changing observations and tiny local periods need separate measurement.

## Verification and reproduction

The [primary manifest](FROZEN.sha256) at af5aa82 preceded the blind draw. The [partition manifest](partition/FROZEN.sha256) at cacfc6a preceded the independent wiring draw. Both freezes are local Git records. The [evidence manifest](EVIDENCE.sha256) covers this directory except itself. Generation recipes were known before their random seeds. All campaigns are reproducible finite samples.

The [runtime controls](results/runtime.txt) recorded 11,310 comparisons including 11,200 pressure cases. They encountered 138 resource failures and injected 25 allocation failures. Deliberately changing the event veto, cost or state caused a detected disagreement in each case. The [distant tests](results/far.jsonl) replayed 2,745 scenarios under each of two policies using a two-slot cache and the earlier [counter](../events/Distant.md) and [timer](../events/Mixed.md) oracles. Each scenario has a complete run, a bounded prefix and a continuation. Per policy, 1,553 results exceeded a trillion clocks and six first hits occurred at the maximum unsigned 64-bit clock. Each image built a single shared graph.

The [blind trial](blind/README.md) checked 1,080 jobs on 36 images under four profiles against the Python instruction model. All states, times and ties agreed across profiles and both builds. The trial rejected 19,440 damaged records. Four of eighteen distant masked cases missed adaptive jumps after a reuse hint. All four involved wrapping layouts. The [tree controls](results/tree.txt), [independent Python schedules](network/README.md) and [fresh partition draw](partition/README.md) test scheduling and simultaneous effects. Counts include repeated trajectories under different settings.

Run from this directory using Linux, GCC, Python 3.12, Make and coreutils. The original measurements used GCC 14.2, one OpenMP thread and CPU three. Set CPU to an available logical index for timings. Build products and fresh outputs go under the product's build directory.

```sh
make verify
make replay
make race CPU=3
make world-race CPU=3
```

Verification checks the archive and the primary timing ledger. Replay also builds the runtime, tree, distant and partition tests at O3 and with address and undefined behavior sanitizers. It regenerates the blind release and undefined behavior audit transcripts and the Python tree schedules. The sanitizer runs disable leak detection. Timing commands generate new measurements and run their integrity checks. Timing variation never fails an otherwise correct comparison.

The next experiment should give the selector a fast register-based execution path for short queries, account for its generation cost, and test varying public event density on freshly generated networks. Hold the observation contract constant and charge speculation, replay, planning and memory separately.
