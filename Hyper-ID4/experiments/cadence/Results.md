# Cadence results

**Cadence won the predeclared timing endpoint on 32 of 32 fresh irregular schedules.** The geometric mean speedup over Chronicle was **2.819×**. The separate sustained-service experiment measured a **4.271×** gain from enabling mathematical projection inside Cadence. All reported configurations returned the required observations.

[SDK](README.md) · [Primary protocol](Protocol.md) · [Proof](sdk/Coordination.md) · [Raw pairs](evidence/race.json) · [Projection trial](evidence/scale.json) · [Follow-up](aligned/Protocol.md) · [Follow-up triples](evidence/aligned-race.json)

## What changed

The parcel sorter reads queues in round-robin order, ships before admission and exposes a complete state at tick boundaries. Small differences in arrival phase can change the winner, the first full buffer and the clock cost of the guest code. Each execution method preserves the selected stopping time, all tied lanes, the complete application state and the exact number of calls and ID4 clocks issued by Foundry.

Cadence converts the time between two service pulses into one update per affected lane. Its native kernel prices consecutive queue values through digit prefix sums. The digit carry and borrow charges cancel down to a function of the two endpoints. The compiler derives the prices from Foundry's emitted code. A separate BigInt layer proves sufficient conditions under which service assignments can be computed from the clocks. It can then settle entire intervals by summing over each lane's progression. Closed gates still contribute raw pulse costs and telemetry.

The guest is a digital coprocessor in a host-driven application. The scope covers Foundry's six operation families on valid sorter configurations. Absolute clocks, edits and observations have explicit boundaries. The claims concern query time and equality to the program semantics. Electrical behavior, continuous external I/O, general ROM acceleration and physical guest frequency lie outside these measurements.

## Paired host measurements

The [primary freeze](https://github.com/nampara-ai/chip/commit/7a38a96c83c4373ecd02de18c9e1abcfc5f1fcae) descends from [frozen Foundry](https://github.com/nampara-ai/chip/commit/c5e0fe46d179f4128dca3def7d3d6f99a7754d96). The [seed](evidence/SEED) was drawn after publishing that freeze. Public plans ran on Linux x64, AMD EPYC 9V74, CPU 3, OMP_NUM_THREADS set to one, Node v24.24.0 and GCC 14.2.0. Cadence used a C17 Node module built with -O3 and -march=native and a JavaScript coordinator. Chronicle used its unmodified automatic JavaScript scheduler. One forced rebuild of the native module and verified ROM table took 366.28 ms and produced a 32,544-byte local binary. That one-time installation cost is separate from the following query and module-load figures.

For each system take the median paired ratio of Chronicle elapsed time to Cadence elapsed time. Weight every system equally in the geometric mean. A ratio above one favors Cadence. The varied panel uses three advances and two gate edits per measured batch, from a new input snapshot each time. The short panel uses eight calls per batch. First process use includes module loading, plan creation and one answer inside a fresh Node process. It excludes starting Node itself. See [Timing](sdk/Timing.md) for the exact estimator.

| Fresh panel | Wins / 32 | Geometric mean | Smallest to largest ratio |
| --- | ---: | ---: | ---: |
| Varied snapshots and edits, primary | 32 | 2.819× | 1.494 to 8.914 |
| Repeated request | 32 | 4.333× | 1.491 to 50.436 |
| First-event watch | 32 | 3.477× | 1.602 to 16.526 |
| Short batches | 26 | 1.259× | 0.735 to 1.912 |
| Resident construction and first answer | 32 | 3.284× | 1.596 to 7.683 |
| First process use, one pair per case | 28 | 1.709× | 0.417 to 12.309 |

The four primary strata, in order of increasing lane count, measured 3.023×, 2.233×, 2.581× and 3.626×. Leaving out any single system gave a geometric mean between 2.716× and 2.877×. These are descriptive sensitivity checks on this one host. The short and first-use losses matter for interactive deployments. The one-to-two-lane stratum averaged 0.933× on fresh process use. No build time is amortized into these ratios.

### Where the observed gain came from

A [post-run path replay](evidence/paths.json) verified the recorded logical counts and physical block totals. All 960 varied advances used native windows with optional whole-cell recurrence. Their budgets were below the analytical projection threshold. The 2.819× ratio measures the combined effect of implementation language, data movement, event grouping and calendar policy. A [separate replay](evidence/recurrence.json) found 22 systems on which neither scheduler recorded repeated cell ticks in any varied trial. These 22 all favored Cadence with a geometric mean of 2.785×. This subgroup was selected after measuring.

## Measuring projection within the same implementation

Sixteen additional fresh systems used enough arrivals to sustain rotating service. Each timing covered about 32,768 service slots. The same binary and runtime were used with projection enabled and disabled. All six execution orders appeared twice per system. Frozen Foundry checked every result outside the timed region.

| Control divided by projected Cadence | Wins / 16 | Geometric mean | Smallest to largest ratio |
| --- | ---: | ---: | ---: |
| Chronicle automatic | 16 | 13.106× | 3.381 to 65.154 |
| Cadence with projection disabled | 16 | 4.271× | 1.119 to 9.139 |

The second comparison isolates enabling the four analytical methods and their prefix probes. All 16 systems used [rotation](sdk/Rotation.md). Eight full starts needed zero native blocks. Eight empty starts needed two to seven blocks to establish the service order. The unprojected evaluator processed 6,249 to 32,770 blocks. Its own recurrence cache remained available.

All 16 also reached $2^{256}$ ticks plus a fresh offset. The number of native blocks and the reported summary term count stayed identical to the ordinary horizon in every case. Integer operand size still grows with time. A separate check advanced Foundry through the ordinary horizon, then simulated individual feed and rotation periods, verifying stock at every local service and return to the required boundary. It agreed with both a single long call and a split at one third. The median of the 16 individual observed latencies was 238.62 microseconds, ranging from 95.20 to 3,657.86 microseconds. There is no timed long-horizon comparison. This is a test of a particular guard and stock regime.

## Historical failure and follow-up

The first trial lost the historical four-cell trillion-tick workload. It crossed the JavaScript/native boundary 52 times and processed 576 blocks. Cadence sampled each short calendar until it observed a repeated cursor and queue state. Here the pulse period was shorter than the eventual control period.

The [second freeze](https://github.com/nampara-ai/chip/commit/7bcc271bb89ce2d4f132bcdd4b84633936afbe88) adds an optional [aligned evaluator](aligned/factory.js). It puts the deadline remainder first, groups several pulse periods into one candidate stride, checks every cursor and queue, and multiplies rewards only on proven recurrence. On the same historical case it used eight native calls and 1,252 blocks. The reduction in host crossings came with extra local work.

Time columns below are medians in microseconds per full request or edit sequence. Ratio columns are medians of paired ratios. Dividing two separately computed medians need not produce the median ratio. The first study and follow-up had different warm-ups and trial orders. Compare programs within each study.

| Historical workload | First Chronicle | First Cadence | First ratio | Follow-up Chronicle | Follow-up Cadence | Follow-up aligned | Chronicle / aligned |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Trillion ticks | 145.01 | 298.19 | 0.59× | 140.92 | 161.94 | 49.97 | 2.63× |
| Irregular, 180,000 ticks | 133.96 | 47.34 | 2.83× | 179.48 | 43.27 | 43.59 | 3.75× |
| Eight edit intervals | 504.75 | 260.41 | 1.98× | 517.21 | 216.00 | 232.50 | 2.13× |
| Steady, 180,000 ticks | 54.32 | 22.08 | 1.78× | 53.08 | 19.69 | 11.73 | 4.56× |
| Short, 1,800 ticks | 3.90 | 3.80 | 1.08× | 3.56 | 2.90 | 3.00 | 1.19× |

The original irregular case charged 79,254 routine calls and 1,635,453 ID4 clocks per request. Cadence used 1,856 native blocks per query. The historical trillion-tick case charged 675,555,555,516 calls and 13,361,111,110,902 guest clocks in both Cadence versions.

The follow-up also drew [a separate seed](evidence/ALIGNED_SEED) for 24 unfamiliar multi-cell systems with a common clock unit. Aligned Cadence won 21 of 24 against Chronicle at 1.591×, range 0.762 to 5.811, and 14 of 24 against original Cadence at 1.202×, range 0.691 to 2.936. Nine used the new recurrence rule. In a post-run breakdown, the speed ratio over original Cadence was 1.760× for those nine and 0.956× for the other fifteen. The selector stays optional. Call `require("./aligned/factory.js").create(spec)` to use it. The original scheduler remains `require("./web/cadence.js").create(spec)`.

## Verification ledger

| Campaign | Recorded outcome |
| --- | --- |
| [Guest images](tests/library.js) | 51 ROMs, all 3,404 legal input rows and 263 price bytes verified. All 20 stale-source checks rejected. |
| [Public correctness](evidence/blind.json) | 512 draws plus directed cases. 5,185 queries including 3,072 exhaustive tiny cases, 5,177 literal comparisons, 1,262 first-hit predecessor checks, 31 ties, 536 splits and 1,024 edits. All matched. |
| Quiet and single supplier | 128 draws each. 1,718 total literal comparisons, 64 large comparisons. Fixed checks included 179,712 floor sums, 896 weighted curves and 79,380 phase comparisons. |
| Rotation | 10,689 of 16,000 proposals certified, including 1,556 with a slower supplier. 42,756 observation comparisons matched. The guard declined 5,311. |
| Separated arrivals | 4,096 draws plus 18 fixtures. 2,556 accepted, 1,558 declined, 10,224 observation comparisons matched. Also 18,827 pair counts and 20 large repeated queries. |
| [Independent shift changes](evidence/transfer.json) | 32 configurations and 32 translated clocks. All 416 queries, 192 edits and 224 watched hits matched. |
| [Aligned checker](evidence/aligned-check.json) | 256 draws plus directed cases. 2,117 queries, 267 aligned skips, 758 hits, 26 ties, 265 splits, 59 literal comparisons and 10 range failures as expected. |
| [Native safety and sensitivity checks](sdk/Audit.md) | Release and address/undefined-behavior sanitizer builds each passed 9,346 packets and 542 invalid inputs. All 15 deliberately wrong native variants produced numerical mismatches. Leak detection disabled. |
| [Analytical sensitivity checks](evidence/laws.json) | All 16 deliberately altered mathematical routines produced a wrong number, including four unsound admissions. Each directed reference also ran on direct ID4. |
| Measurement checks | The frozen ledger checker rejected 11 corruptions. A separate Python program recomputed ratios using rational medians and high precision products, covering 1,330 warm pairs, 192 projection triples and 522 follow-up triples. |

The direct guest instruction tallies for the public, quiet, single-supplier, shift-change and aligned checks sum to **161,932,810**. This sum includes fixed cases and excludes the separate sanitizer audit, reruns and analytical comparisons. The longest cases rely on mathematical references and split consistency. Direct interpretation covers bounded intervals.

Two watch errors surfaced during development. A same-tick full replacement was incorrectly followed by a reported full edge, and a blocked arrival before service could be missed at equal rates. Both have fixed regression cases. The [shift-change generator](transfer/Protocol.md) was designed independently after the primary freeze using the public contract. It was [published](https://github.com/nampara-ai/chip/commit/3ad29821fcfdb72fcb0a0ad601e56f6a2f0e0fca) before drawing its own seed. The analytical mutation checks and subgroup analyses were added after the original timings.

## Reproduction

From this directory use `make -f Release.mk replay-all` to verify the frozen source and evidence manifests, rebuild the native evaluator, run the correctness and mutation suites, replay the three campaigns and recompute the stored statistics. The [primary protocol](Protocol.md) and [supplement protocol](aligned/Protocol.md) describe fresh timings. Measurement replay validates arithmetic, dimensions and reproducibility of answers. The raw wall times remain host observations.

Resource limits matter. A system that defeats the guards can still require work proportional to the number of services and reach the two-million-block cap. Each edit starts a new query. A promising next experiment is to prove recurrence for subsets of cells with different stabilization times, then measure the cost of testing that decomposition before making it automatic.
