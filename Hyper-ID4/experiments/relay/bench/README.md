# Does the older routing policy transfer?

[Protocol](Protocol.md) · [Fresh ledger](blind.json) · [Fresh score](blind-score.json) · [Known ledger](known.json) · [Known score](known-score.json) · [Episode ledger](episodes.json) · [Episode score](episode-score.json)

## Fresh routing comparison

The [first draw](draw.json) after freeze produced eight new images, one per declared family. The images were distinct from one another, the 308 earlier campaign images and the 34 distinct ROMs in the 36-specification training grid. The two generators, horizon schedule and host edit sequence were known. The unit of replication for new program behavior is a ROM. Each was measured at ten related horizon and reuse settings.

Each burst row sums the eight episode medians in milliseconds. One process per panel ran on an AMD EPYC 9V74 logical CPU, number 3, with Node 24.24.0. The balanced schedule used one warmup and eight measured blocks. The timer includes construction, input edits, execution and output delivery. Validation runs outside the timer. The retrospective reference picks the smaller median of forced scalar and forced graph for each episode.

| Returns | Requests | Steward auto | Relay auto | Steward / Relay | Relay first choices matching faster forced method |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 1 | 0.852 | 1.127 | 0.76× | 8/8 |
| 1 | 16 | 1.197 | 1.424 | 0.84× | 8/8 |
| 8 | 1 | 1.223 | 1.171 | 1.04× | 8/8 |
| 8 | 16 | 3.119 | 3.991 | 0.78× | 4/8 |
| 64 | 1 | 1.984 | 1.878 | 1.06× | 8/8 |
| 64 | 16 | 14.801 | 6.476 | 2.29× | 8/8 |
| 512 | 1 | 7.679 | 3.650 | 2.10× | 8/8 |
| 512 | 16 | 75.065 | 6.029 | 12.45× | 8/8 |
| 4,096 | 1 | 37.217 | 4.871 | 7.64× | 8/8 |
| 4,096 | 16 | 5.648 | 5.533 | 1.02× | 8/8 |
| Combined | | 148.786 | 36.151 | 4.12× | 76/80 |

Relay won 44 of 80 paired episodes. The paired median ratio was 1.017 with median absolute deviation 0.182. The retrospective sum was 32.367 ms. Relay used 11.7% additional time and Steward 359.7% additional time. Always using the graph cost 43.005 ms. Always using the direct route cost 1,063.730 ms. Relay used direct execution for 216 of 680 calls. Steward used it for 484. No burst mixed both policies. Correct route selection can still cost time through pricing, host variance and plan setup.

The [additional grouped analysis](groups.json) aggregates the ten conditions per ROM. Relay's sum was lower on all eight, with ratios of 1.06× to 7.97×. The four dual-shift generator cases accounted for the four largest gains. Omitting the two largest savings groups after inspection, sixteen calls of 512 returns and one call of 4,096 returns, gives 36.504 ms for Steward and 25.251 ms for Relay, a ratio of 1.45×. This post hoc calculation shows how strongly the schedule weights large errors.

The original routing examples guided selection of the earlier policy. Repeating them in the same timing design gave 326.295 ms for Steward and 46.775 ms for Relay. The respective first-choice agreements were 48/80 and 80/80. These results describe development cases. In the two burst records, auto denotes Relay and prior denotes Steward. The scalar and steward columns force the two execution methods.

## Original interaction study

We repeated the [earlier intervention protocol](../../steward/bench/Protocol.md) through the [adapter](../tests/episodes.py). Here the inherited recorder labels Relay as steward, and auto denotes frozen Weave auto. Churn stays separate from the primary forty. Ratios compare Weave auto with Relay.

| Edits | Forced Weave, ms | Weave auto, ms | Relay, ms | Ratio | Paired wins |
| --- | ---: | ---: | ---: | ---: | ---: |
| One return per edit | 5.160 | 6.138 | 1.850 | 3.32× | 8/8 |
| Long intervals with active edits | 6.692 | 6.383 | 7.303 | 0.87× | 2/8 |
| Persistent RAM | 15.442 | 15.508 | 7.620 | 2.04× | 8/8 |
| Revisiting six saved inputs | 8.590 | 8.525 | 6.284 | 1.36× | 8/8 |
| Convergent revisits | 6.214 | 6.549 | 6.347 | 1.03× | 3/8 |
| Original forty | 42.097 | 43.103 | 29.404 | 1.47× | 29/40 |
| Additional churn | 13.042 | 13.576 | 6.655 | 2.04× | 8/8 |

## Independent checks

The two burst studies verify 48,960 timed replies including warmups, and the intervention comparison supplies 31,104 more. Each answer is checked against a Python scalar reference, including every input edit, the complete state, counters, clock and stop information. Replays check ledger integrity and route decisions. Python independently recomputes the scores. Deliberate field, receipt and measurement changes test that the checks can fail.

As an additional check after timing, [direct C execution](../tests/unroll.c) reproduced every expected reply in both burst panels without cycle reduction. Each of the release and sanitizer builds executed [16,918,396 clocks](../tests/known.txt) on the known panel and [13,590,931 clocks](../tests/blind.txt) on the new one. These totals cover 680 distinct request positions per panel, each checked once per build. They exclude repeated timings. The [separate wide-target audit](../tests/recheck.py) also passed all 35,904 earlier requests with both C builds. The finite-burst C verification and grouped analysis were supplemental checks added after the freeze. The candidate and measurement code stayed fixed.
