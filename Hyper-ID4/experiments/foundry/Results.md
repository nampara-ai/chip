# Foundry results

On the known Chronicle ROM, a warm call from Node fell from 27.312 to 2.319 microseconds for the state at one billion clocks. Three newly drawn two-control programs also passed the billion-clock test. They each had a different state at every clock through the deadline. The longest part of the first mathematical query was proving the transition.

The interactive factory runs real ID4 routines with direct and analytical execution paths. Its host controls the application schedule. Chronicle's specialized host scheduler was faster on all five panels. The measured application cost is a significant remaining limitation.

[Compiler freeze](https://github.com/nampara-ai/chip/commit/632a20aa75e309659bb59662044c345d42f93c4d) · [Primary evidence and matched C protocol](https://github.com/nampara-ai/chip/commit/918c6523d5bc467f4d0475db0f8cc55ee88ae9b0) · [Design and sampling](Protocol.md) · [Native derivation](sdk/Native.md)

## Digital execution

Every row below asks for the entire 92-bit ID4 state at clock 1,000,000,000. The JIT column times the ordinary compiled guest loop after JIT construction. It evaluated zero analytical cycles and rounds. The throughput divides one billion by the elapsed seconds and is expressed in billions of guest clocks per host second. The exact columns report latency per query. They include the Node interface. Claim plus first starts from an emitted candidate and checks it. Infer plus first starts with the executable and entry state and discovers the decomposition. Warm is the next call on a checked plan.

| ROM | JIT ms | Guest Gclocks/s | Claim plus first ms | Infer plus first ms | Warm µs | Residual instructions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Known | 26.090 | 38.33 | 2.259 | 2.490 | 2.319 | 84 |
| Draw 17 | 32.878 | 30.42 | 16.378 | 18.306 | 2.319 | 110 |
| Draw 25 | 30.333 | 32.97 | 14.420 | 17.086 | 1.943 | 115 |
| Draw 36 | 30.820 | 32.45 | 11.752 | 13.778 | 1.428 | 30 |

On the three fresh cases a full inferred first query used 45 to 56 percent of a warm JIT run at the median. Individual results overlapped. On draw 17, discovery and verification alone reached 71.2 ms in one trial. Each JIT build cost between 0.967 and 1.455 seconds across the four programs. The ordinary and exact paths have different startup costs. Source lowering, Node startup and building the native shared library sit outside both query measurements.

The physical host reported an AMD EPYC 9V74, Node v24.24.0 and GCC 14.2.0. The runs used core 3 and OMP_NUM_THREADS=1. Core affinity leaves host scheduling and frequency variation possible. The JIT executed an ideal digital model. These measurements support no electrical timing or physical frequency claim. See [all primary samples](evidence/race.json).

### Why early repetition cannot explain this result

The known case has a separately reconfirmed full-state period of 1,059,815,848 clocks. In the new screen 37 candidates were examined in order. Sixteen had a controller cycle shorter than the predeclared 80 phases. Eighteen had an early complete-state recurrence. The remaining three were accepted. This screening deliberately selects long trajectories. It is separate from the unscreened correctness draws.

| ROM | Controller phases | Guest clocks per controller lap | Complete returns at deadline | Matrix applications | Private plan bytes after fixed query |
| --- | ---: | ---: | ---: | ---: | ---: |
| Known | 16 | 4,043 | 3,957,457 | 11 | 16,736 |
| Draw 17 | 112 | 25,045 | 4,471,950 | 11 | 108,000 |
| Draw 25 | 89 | 20,105 | 4,426,759 | 7 | 102,112 |
| Draw 36 | 152 | 34,155 | 4,450,300 | 10 | 117,984 |

The controller repeats with a changed payload. Each lap's matrix transports that payload to the next lap. The scalar C check executed every tick and captured the state at the requested deadline. The first-return permutation argument in the protocol makes its initial-state check sufficient to rule out any earlier repeated state. On each run the entire state agreed across the scalar scan, ordinary JIT, native mathematical kernel, public API and an independent point-image calculation. The raw JIT also answered each of 1,024 variable and rotating queries, whose ordered full-state digests are checked during replay.

### Sustained queries and phase changes

Times below are median microseconds per call across twelve batches of 128. Each batch was timed outside the checking loop. Changing the payload and deadline tests whether the same mathematics works for a new question. Rotating also changes the starting control digit, which can select an entirely different cycle.

| Program and engine | Fixed | Variable | Rotating |
| --- | ---: | ---: | ---: |
| Known, Chronicle | 20.861 | 10.523 | 21.453 |
| Known, Foundry | 1.390 | 1.887 | 1.976 |
| Draw 17, Foundry | 1.441 | 1.406 | 8.029 |
| Draw 25, Foundry | 1.227 | 1.242 | 7.397 |
| Draw 36, Foundry | 0.871 | 1.314 | 1.305 |

The one-controller baseline supports the known case. For that case the measured gain was 11.78 times on an immediate warm call, 15.01 times on a fixed batch and 5.58 times on a varied batch. The per-query batch means with changed payloads ranged from 1.681 to 2.922 microseconds on the known Foundry case and 1.201 to 2.795 across the new cases.

The [post hoc cache diagnostic](evidence/cache.json) explains much of the remaining exposure to starting phase. On the second rotating batch, the default four profiles caused 32 evictions and 2,358 matrix builds on draw 17, then 24 evictions and 2,165 builds on draw 25. Draw 36 required zero of either. Eight profiles reduced both counters to zero on all three, with final native storage of 224,928, 234,400 and 224,576 bytes respectively. Every result still matched the JIT digest. This is a work diagnostic. A time benefit at eight profiles remains to be measured. A useful next policy would weigh the actual reuse distance between cycles against retained bytes and reconstruction cost.

### Matched C control

The [frozen Chronicle control](evidence/period.json) measured 2.153 microseconds for a cached specialized C query and 4.858 microseconds with uncached powers. In the primary runner the general C kernel on that ROM took 4.041 microseconds when interleaved with billion-clock JIT runs. Those experiments had different neighboring operations and cache states. The [paired supplement](paired/Protocol.md) placed the two C implementations in the same process, alternated their order and checked the output of every batch. It was designed after the initial timings. The known source family is built into the specialized control. Foundry consumes a checked executable description.

| Same-phase queries | Specialized C ns | Foundry C ns | Batches faster for Foundry |
| --- | ---: | ---: | ---: |
| Fixed | 654.07 | 645.23 | 22 of 24 |
| Varied payload and deadline | 934.07 | 1,054.17 | 3 of 24 |

The fixed medians differ by about 1.4 percent. I treat those as comparable on this host. The general kernel needed 12.9 percent longer on changing inputs. Both figures concern steady throughput with precomputed powers on a single known ROM. Verification is outside this C comparison. The [paired ledger](evidence/paired.json) includes all samples and state digests.

## Checking the checker

The [primary seed](evidence/SEED) was drawn after the compiler and generator freeze. The [blind ledger](evidence/blind.json) covers new samples from specified families. A successful row check exercises a sampled payload. The proof that a row applies for every payload rests on the [symbolic derivation](sdk/Discovery.md).

| Check | Observed result |
| --- | --- |
| Automatic discovery | 128 emitted ROMs and 128 separately assembled inner-loop ROMs. All had variable costs. All 65,536 controller entries agreed, including 18,181 published rows. |
| Additional native programs | 96 ROMs, 3,252 dense state and clock comparisons, 84 split runs, 84 edits, 156 successful bridges, 525 evictions and 84 wide comparisons up to 385 input bits. |
| Fixed boundary suite | 6,698 deadlines, 2,244 return counts, 204 wide phase comparisons and 2,921 expected budget refusals. Separate cases include the unsigned 4,096-bit maximum and 64-bit simultaneous masks. |
| Instruction and kernel controls | 2,048 arithmetic operand cases and 31 rejected source or certificate errors. The sanitizer build passed 1,017 packets. All nine faulty C builds produced a detected numerical discrepancy. |
| Factory compiler | 44 distinct routines, 3,292 exhaustive input rows, 78,360 independently interpreted instruction prefixes and 46 rejected faulty variants. |
| Factory transfer | 192 configurations, 797 comparisons of three routes, 27,307,479 interpreted instructions, 576 edits, 364 watch hits including 19 ties, 192 split checks and 48 wide cases. |
| Interface | Four control replays, 71 rejected corruptions and five invalid windows. Chromium reproduced desktop and mobile behavior and matched the Python disassembler on all 250 bytes in the 13 active routines per viewport. |

Two initial mutation tests survived the development workload. A strict comparison at a return boundary escaped until the suite targeted the exact edge. Ignoring high words of the power exponent escaped on short payload orbits. An additional recurrence with an odd factor in its period exposed that error. A ninth control reverses suffix product order. A separate review identified and corrected guard-dependent budget enforcement and premature LRU eviction on refused queries before the freeze. These checks exercise realistic failure modes. They leave common-mode implementation mistakes possible.

## A separately designed family

After the primary freeze, a separate reviewer used the public SDK and instruction semantics to design a family of programs without reading Foundry's implementation, tests or generators. The [second protocol and harness](https://github.com/nampara-ai/chip/commit/9e2336166e50d99569918bd1c1ebc621e1fa52f7) were published before drawing a [separate seed](evidence/TRANSFER_SEED). The reviewer was a separate model instance in this development session. External replication remains open.

Each program occupies all 256 ROM bytes, crosses the address boundary, and updates all fourteen payload digits. An odd eight-bit stride visits all 256 controller phases. Branches create 112 to 239 clocks per traversal. The [reference derivation](transfer/Protocol.md) counts carry events and set bits independently, then constructs payload predictions from arithmetic source equations. The compiler receives raw ROMs, observation definitions and start states.

All 64 distinct programs passed [16,384 phase checks and 16,896 native queries](evidence/transfer.json) with 19,664,115 dense reference clocks. Checks included 32 simultaneous-channel hits inside a traversal and 32 on a return boundary. Each draw also tested a 193-bit lap count. Flipping one input payload bit produced a different long-return result in all 64 draws and both results matched the independent model.

The harness then changed two bytes in each program. For each variant, three one-digit perturbations independently changed the cost, giving 192 timing witnesses. The two-controller solver declined all 64 variants. The inherited fallback returned the same state as direct execution at 2,049 clocks in each case. This is evidence of transfer to an independently constructed family within the stated mathematical domain. The cost witnesses apply to this coordinate-based decomposition. They leave other possible representations open.

## The application cost

Factory medians are in milliseconds for the whole request or edit sequence. The specialized host uses Chronicle's existing scheduler. Direct interprets each emitted ID4 call. Checked uses the same issued program with verified summaries and logical clock accounting. The [factory ledger](evidence/factory.json) also records construction, scalar times, and all work counters.

| Workload | Direct | Checked | Specialized host | Checked construction |
| --- | ---: | ---: | ---: | ---: |
| Short, 1,800 ticks | 0.524 | 0.147 | 0.025 | 5.549 |
| Steady, 180,000 ticks | 24.198 | 0.643 | 0.300 | 3.787 |
| Four cells, eight intervals with edits | 108.276 | 5.752 | 0.434 | 4.194 |
| Irregular, 180,000 ticks | 57.754 | 6.645 | 0.149 | 1.951 |
| Four cells, one trillion ticks | Unmeasured | 1.549 | 0.194 | 1.928 |

Checked queries ran 3.56 to 37.63 times faster than direct interpretation in the four comparisons. The specialized host ran 2.14 to 44.56 times faster than Checked. The largest loss came on the irregular schedule. Foundry processed 5,641 event blocks and performed 45,548 lookups there, with zero whole-cell repetitions. On the trillion-tick run it used 4,668 lookups and accounted for 13,361,111,110,902 logical guest clocks. Repeated cell ticks are summed across cells. The wide panel compared the two accelerated routes. The browser replay checks a bounded interval from a common checkpoint.

The next application experiment should derive totals and next observations over irregular arrival and service schedules without walking every pulse. It must preserve dispatch order, full edges, tied hits, exact guest costs and external edit boundaries. That is the open performance question with the largest measured application penalty.
