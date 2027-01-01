# Automatic selection on the known panel

[Current results after the precision fix](../precision/README.md) · The measurements below describe the first freeze.

[Protocol](Protocol.md) · [Raw observations](ledger.json) · [Scores](summary.json)

One Node 24.24.0 process on AMD EPYC 9V74 logical CPU 3 ran both automatic selectors. Each episode uses a fresh plan and 24 calls. All 18,816 replies matched, with 16,128 timed replies contributing to the score. Each episode has six scored pairs with alternating order. Both selectors receive the same reuse hint. The prior panel uses the original eight programs. The added panel uses eight programs with deliveries in both directions. All sixteen were known during development.

| Group | Prism ms | Continuity ms | Ratio of sums | Paired episode wins for Continuity | Median paired ratio | Ratio of raw totals |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original 40, primary | 65.012 | 62.685 | 1.037 | 21/40 | 1.007 | 1.044 |
| Mutual feedback 16 | 20.932 | 18.647 | 1.123 | 6/16 | 0.953 | 0.848 |
| All 56 | 85.945 | 81.333 | 1.057 | 27/56 | 0.995 | 0.986 |

Times sum each method's per-episode median. Ratios divide Prism time by Continuity time. The primary aggregate favors Continuity by a small amount. The paired median across all programs is close to parity. Pooling the raw samples gives Prism 721.047 ms and Continuity 731.212 ms. For the combined set, the construction-through-first-answer ratio was 1.101 with 38 paired wins. Reusing each plan for 23 calls gave 0.905 with eight paired wins, a cost increase of about 10.5% for Continuity on that window. These measurements support no general speed advantage.

One host, process and schedule supply these observations. Episodes share code and trials. Timing has no pass threshold. Frozen Prism's published Relay comparison used forced methods. Its reported zero cold episode wins counts paired episode medians. Individual raw runs can favor either method. The present comparison uses auto throughout. The [scorer](score.py) and [independent checker](review.js) verify the stored arithmetic, the schedule and damaged records. The reference checks compare actual inputs, states, counts, hits and elapsed time.
