# Steward performance record

[Design](Protocol.md) · [Primary readings](ledger.json) · [Scores](summary.json) · [Ablation readings](factorial.json) · [Effects](effects.json) · [Burst readings](burst.json) · [Routing costs](compared.json) · [Heap](heap.json) · [Heap scores](memory.json)

The primary comparison favored Steward by 1.498× on forty known episodes. The separate eighty-episode route test exposed a large prediction error. We kept the first sample in each study. All reported times sum the episode medians in milliseconds for one AMD EPYC 9V74 logical CPU, number 3, running Node 24.24.0 on Linux. Each panel used a warmup and eight measured repetitions with order balanced within each episode. Time includes construction, input edits and evaluation. No speed threshold determines acceptance.

## Original episodes and churn

| Host behavior | Forced Weave | Weave auto | Steward auto | Weave auto / Steward | Paired wins for Steward |
| --- | ---: | ---: | ---: | ---: | ---: |
| One return per edit | 5.144 | 5.966 | 1.607 | 3.71× | 8/8 |
| Long interval and changing active state | 6.483 | 6.601 | 7.245 | 0.91× | 1/8 |
| Changing persistent RAM | 14.489 | 14.798 | 6.526 | 2.27× | 8/8 |
| Revisiting six independent starts | 7.871 | 8.154 | 6.003 | 1.36× | 8/8 |
| Revisiting convergent starts | 5.556 | 5.952 | 6.301 | 0.94× | 2/8 |
| Original forty | 39.542 | 41.471 | 27.682 | 1.50× | 27/40 |
| Eight additional churn episodes | 12.760 | 14.398 | 6.389 | 2.25× | 8/8 |

The median paired ratio on the original episodes was 1.401 with median absolute deviation 0.563. The first call including setup cost 21.387 ms for Weave auto and 20.789 ms for Steward. The remaining calls accounted for much of the observed improvement. The long active-state track cost 9.7% more with Steward and convergent revisits cost 5.9% more. The one-return improvement includes the new direct evaluator. Both automatic engines chose scalar for all 144 requests there. The separate Weave dense control took 4.806 ms.

On persistent edits, projection reduced extensions from 2,410 to 209. Across all original tracks, Weave auto built 3,661 extensions and Steward built 817. Weave auto performed 98 interior comparisons. Steward used ordinary anchors on these quiet programs and performed zero interior comparisons. Each policy has access to a different set of retained paths.

Under churn, the last three revisits per program took 1.547 ms for Weave auto and 0.129 ms for Steward. The nine intervening starts exceed the eight-root limit. Steward restored 24 of 24, fixed retention with projection restored 8 and Weave auto restored zero. With projection disabled, adaptive retention still restored all 24 and saved 408 extensions against the fixed policy. These are single-pass work counts over the same schedules.

Across 48 simultaneously retained plans the median increase in JavaScript heap was 17.896 MB for Weave auto and 13.263 MB for Steward, a 25.9% reduction. Forced Weave retained 18.599 MB. These are post-collection samples in four fresh processes per treatment. Host peak memory and scratch usage remain unmeasured.

## How much came from projection?

A separate balanced run on the original forty with the same Steward dispatcher and scalar core in all four configurations gave the following sums.

| Projection | Fixed retention and full search | Adaptive retention and search |
| --- | ---: | ---: |
| Off | 40.230 ms | 35.689 ms |
| On | 27.378 ms | 27.456 ms |

Projection saved 12.853 ms under fixed retention and 8.234 ms under adaptive retention. Averaging the two orders attributes 10.543 ms of 12.775 ms net savings to projection, with 2.231 ms attributed to the combined retention and search policy. The interaction is large. Once projection was active, adding adaptation cost 0.078 ms in aggregate and won 25 of 40 paired comparisons. The timing evidence for a further general gain from adaptation is weak. The design cannot isolate the timing effect of eviction from that of deferred searches.

## Choosing the evaluator

The budget study used fresh plans for each episode and announced the exact number of requests. The retrospective reference selects the faster of two forced Steward episode medians per case. This comparison has the advantage of hindsight.

| Returns per call | Calls | Best forced sum | Steward auto | Weave auto | Correct first Steward choices |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 1 | 1.009 | 0.938 | 3.090 | 8/8 |
| 1 | 16 | 1.502 | 1.502 | 6.152 | 8/8 |
| 8 | 1 | 1.084 | 1.392 | 3.549 | 8/8 |
| 8 | 16 | 4.194 | 4.260 | 25.786 | 8/8 |
| 64 | 1 | 2.535 | 2.707 | 13.241 | 8/8 |
| 64 | 16 | 8.594 | 27.225 | 8.878 | 0/8 |
| 512 | 1 | 5.488 | 13.051 | 5.959 | 0/8 |
| 512 | 16 | 8.029 | 187.424 | 8.734 | 0/8 |
| 4,096 | 1 | 5.667 | 94.262 | 6.100 | 0/8 |
| 4,096 | 16 | 7.712 | 8.256 | 8.640 | 8/8 |
| All | | 45.814 | 341.017 | 90.128 | 48/80 |

Steward auto cost 7.44× the retrospective reference and 3.78× Weave auto. Forcing Steward compiled throughout cost 63.761 ms. Forcing scalar throughout cost 1,898.787 ms. Weave auto's first choice agreed with the retrospective Steward winner on all 80 episodes. Every Steward miss selected scalar. In particular the 512-return, sixteen-call group alone accounted for 179.396 ms of excess cost. A caller who knows it will request long bursts can force the graph with the steward policy.

The three timed panels validated 86,688 answers including warmups. The scripts check commitments, control mutations, ordered work, positive timings, order balance, score computation and endpoint parity. Correlated repetitions and the limited set of eight known programs constrain any broader statistical claim. All times concern digital endpoint evaluation.
