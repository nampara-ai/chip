# Exact evaluation cost on the Context panel

[Protocol](Protocol.md) · [Timing records](ledger.json) · [Per-board statistics](summary.json) · [Untimed work replay](replay.json) · [Python oracle](inputs.py)

**Quotient reduced the sum of complete plan medians from 953.687 ms to 218.978 ms, a 4.355× speedup.** It won 15 of 16 paired comparisons. Edited RAM was expensive. The candidate took 4.69 times as long on the terminal digit edit and 4.95 times as long on the later restoration of the starting state.

The panel reuses known sixteen-stage programs from [Context](../../context/lab/README.md). Both engines ran with their respective acceleration modes forced. Four additional boards exceeded the Context handoff limit. We timed these separately on Quotient. All 2,268 recorded replies, including warmups, matched the independent Python reference on processor state, position in the round, clocks, wire counts and public bits. All 324 distinct plan calls passed replay. The integrity tests rejected 47 deliberate changes.

## Measurement

The compiler and timing protocol were frozen at b0be2d4. Node v24.24.0 ran on Linux 6.18.64, AMD EPYC 9V74, pinned to logical CPU 3 with OMP_NUM_THREADS=1. We kept one warmup and six measured blocks, alternating engine order. Each plan is constructed anew in a running process. This measures exact query time including any required preparation. Timing spread includes host scheduling, garbage collection and JavaScript optimization. The ratios apply to this request mix and host.

The times below are sums of sixteen per-board medians, in milliseconds. C/Q is the Context sum divided by the Quotient sum. A ratio above one favors Quotient. The paired column takes the median of the sixteen board-level median within-block ratios. The wins column counts those board-level ratios above one. Each field uses its own observations, so the medians need not add up to the total.

| Request | Context ms | Quotient ms | C/Q | Paired | Wins |
| --- | ---: | ---: | ---: | ---: | ---: |
| Plan and first clock query | 410.765 | 63.594 | 6.459 | 5.942 | 16 |
| Warm clock query | 2.691 | 1.006 | 2.674 | 2.935 | 12 |
| Warm return query | 1.932 | 0.681 | 2.838 | 3.524 | 12 |
| 2^48 clocks | 2.080 | 0.910 | 2.285 | 1.998 | 16 |
| 2^40 returns | 1.511 | 0.594 | 2.544 | 2.399 | 16 |
| Edit terminal RAM | 4.511 | 21.149 | 0.213 | 0.234 | 2 |
| Change to profile B | 401.287 | 56.578 | 7.093 | 6.006 | 15 |
| Warm clock query B | 2.317 | 0.914 | 2.536 | 3.121 | 12 |
| Restore profile A | 3.850 | 19.062 | 0.202 | 0.328 | 0 |
| Complete nine-call plan | 953.687 | 218.978 | 4.355 | 4.585 | 15 |

The first clock request is 10^100 plus a ROM-dependent offset. The second is 10^60 plus that offset. Profile B changes specialization registers and other state. A RAM edit preserves the specialization. Quotient maintains an interaction index for one starting state per specialization. The edit displaces A's index, and a later request from A builds its intervals again. Context can reuse its earlier first-passage subtrees across these edits. Retaining more than one trajectory per key warrants testing against the extra memory cost.

## Families and structures

These are per-family sums of four complete-plan medians. The last columns show ranges across the final active specializations. Context counts allocated word nodes. Quotient counts interaction intervals. These units describe different structures and cannot establish a heap-size ratio.

| Family | Context ms | Quotient ms | C/Q | Context rows | Quotient rows | Nodes | Intervals |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Single | 123.488 | 33.352 | 3.703 | 736–3,136 | 272 | 2,548–9,773 | 17–22 |
| Double | 262.377 | 96.575 | 2.717 | 3,424–3,456 | 272 | 11,360–11,737 | 51–82 |
| Mesh | 299.363 | 63.451 | 4.718 | 3,424–3,456 | 288–320 | 11,300–11,793 | 19–45 |
| Public | 268.459 | 25.601 | 10.486 | 3,424–3,456 | 288–320 | 10,820–11,525 | 1 |
| Triple controls | refused | 291.423 | n/a | n/a | 272 | n/a | 242–244 |

The shared panel's final active tables totaled 49,024 Context rows and 4,608 Quotient leaf occurrences. All four public boards stopped early on seven calls each. Their second clock queries favored Context on every board, with summed medians of 0.100 ms for Context and 0.267 ms for Quotient. Initial discovery drove the full-plan advantage in that family.

The single.1 board had the sole paired total regression, a median ratio of 0.849. Its full medians were 7.63 ms for Context and 7.72 ms for Quotient. The median absolute deviations were 21.9% and 39.6% of those medians. On the triple controls the Quotient complete-plan medians ranged from 53.15 to 91.56 ms. Their second clock queries ranged from 62.95 to 70.99 microseconds.

## Reproduce

Run `make check` here to verify both manifests, recompute the timing summary and replay the work and endpoint commitments. Run `make race CPU=3` with an available logical CPU to collect a separate sample under the build directory. See [the study protocol](Protocol.md) for the complete query sequence and oracle assumptions.
