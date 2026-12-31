# Interactive execution on forty known episodes

[Preregistered protocol](Protocol.md) · [Timing ledger](ledger.json) · [Statistics](summary.json) · [Work replay](replay.json) · [Heap samples](heap.json) · [Heap summary](memory.json) · [Per-return samples](live.json) · [Per-return summary](one.json)

**Retaining six independent histories paid off when the host revisited them.** Weave finished the rewind track 1.71× faster than Confluence. Across all five tracks, the ratio was 1.10×. The pressure track cost 14.5% more with Weave. A post hoc sensitivity check excluding rewind leaves 30.986 ms for Confluence and 32.314 ms for Weave, a 4.3% regression.

## Episode costs

Each episode applied eighteen sequential host inputs. The controller read the last actual guest endpoint and supplied the next edit or chose a saved input. Each method built a fresh plan. The [input script](inputs.py) generated the independent Python scalar reference using eight previously known programs. Local freeze `5479c09` preceded the first live readings.

Times below are sums of per-episode medians in milliseconds. One AMD EPYC 9V74 logical CPU, number 3, ran Node 24.24.0 on Linux 6.18.64 with OMP_NUM_THREADS=1. The main run used one warmup and eight measured blocks in balanced order. Edge uses the same eight-root budget with interior matching disabled. Tight allows four roots and 48 slots. Ratios divide Confluence by Weave. A paired win requires that episode's median within-block ratio to exceed one.

| Input schedule | Confluence | Edge | Tight | Weave | Ratio | Paired wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Live, one return | 4.915 | 6.129 | 5.055 | 5.074 | 0.969 | 5/8 |
| Flight, long spans | 6.226 | 5.936 | 6.254 | 6.158 | 1.011 | 5/8 |
| Pressure, persistent changes | 13.505 | 15.321 | 14.026 | 15.459 | 0.874 | 0/8 |
| Rewind, six separate histories | 13.277 | 7.913 | 13.055 | 7.776 | 1.707 | 8/8 |
| Fork, six converging histories | 6.340 | 5.458 | 6.227 | 5.623 | 1.128 | 7/8 |
| Total | 44.263 | 40.757 | 44.616 | 40.090 | 1.104 | 25/40 |

The median of forty paired Confluence-to-Weave episode ratios was 1.040, with median absolute deviation 0.080. The sums below separate initial construction and recurring calls. The first input includes construction. Each timing component uses its own median.

| Timing window | Confluence | Edge | Tight | Weave |
| --- | ---: | ---: | ---: | ---: |
| Plan construction | 4.939 | 4.917 | 4.757 | 4.745 |
| Construction and first input | 22.271 | 22.064 | 21.683 | 21.685 |
| Next five inputs | 6.495 | 6.096 | 6.390 | 6.648 |
| Final twelve inputs | 13.499 | 8.649 | 14.092 | 9.653 |

## Work and memory

Each method answered 720 requests in one pass of the full panel. Extension counts include preparation up to the next event. Slots below are private extensions plus one anchor per retained root, summed at episode end. The maximum is the highest occupancy observed after any request on a single plan. Slot content and auxiliary maps vary between methods.

| Method | Built | Restored | Evicted | Final slots | Maximum | Median retained heap |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Confluence | 5,494 | 16 | 624 | 919 | 36 | 11.837 MB |
| Edge | 3,806 | 192 | 240 | 2,597 | 144 | 13.911 MB |
| Tight | 5,494 | 16 | 576 | 1,015 | 36 | 12.104 MB |
| Weave | 3,805 | 192 | 240 | 2,597 | 144 | 14.593 MB |

The six-state rewind needed 804 extensions with Weave and 2,412 with Confluence. This accounts for 1,608 of the 1,689 saved extensions across all forty episodes. Fork saved another 80. Increasing a preserved digit on the pressure track produced zero joins. All methods built 2,410 extensions there. The default Weave budget kept additional states even when the host never revisited them.

On Weave, 176 new links included 60 interior matches. The engine used a shared suffix in 256 answers, traversing 258 links. Across this schedule, interior discovery extended suffix reuse by 6,108 guest clocks relative to Edge and saved one extension. The aggregate Edge-to-Weave timing ratio was 1.017. Its paired median was 0.971 and Weave won 15 of 40 pairs. Removing the live track in a post hoc check gives 34.628 ms for Edge and 35.016 ms for Weave. Live had zero joins under either setting. These data leave the timing benefit of interior matching unresolved.

The separate heap study retained all forty completed plans in each child process. Four independent processes per method contributed readings. The median heap delta was 23.3% higher for Weave than for Confluence and 4.9% higher than for Edge. MB denotes one million bytes. The [full record](memory.json) includes post-release drift, resident memory, external allocations and array buffers. These are post-collection snapshots. Peak temporary usage remains unmeasured.

## A controller intervening after every return

In a separate process, the one-return schedule covered 144 host inputs across eight programs and 3,804 guest ticks per pass. The sum of episode medians was 4.610 ms for forced scalar, 5.999 ms for automatic selection, 7.464 ms for forced Weave and 8.325 ms for forced Confluence. Automatic selection chose scalar execution on all 144 requests. This comparison used two timer reads per episode and a different set of methods in the runtime. Compare these readings within this auxiliary run.

## Reproduction

The primary and auxiliary timing runs verified 25,920 and 5,184 exact replies including warmups. All forced calls used the specified route. All input states, endpoint fields and transfer counts matched the Python reference. Replay checks 2,880 primary and 576 auxiliary calls. The main driver detected 210 corrupted controls, the memory reader detected ten and the auxiliary control detected a wrong answer digest. The [second scorer](audit.py) checked relative times, balanced schedules, paired ratios, construction totals and heap statistics independently. Run `make check` here to replay the study or `make race CPU=3` for fresh readings under the build directory on an eligible logical CPU. Wall time varies with the host and JavaScript runtime.
