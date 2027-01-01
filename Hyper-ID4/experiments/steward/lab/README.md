# Fresh program results

[Protocol](Protocol.md) · [First seed](SEED) · [Results](results.json) · [Independent C totals](../native/checks.txt)

After [freezing Steward](https://github.com/nampara-ai/chip/commit/ea06684c22daa6b45efe74ff0637e9597d10d053) the first operating-system draw produced 32 different ROMs. All were disjoint from the previous 276 images. The generator families and schedules were known. The experiments test new program bytes and parameters inside those families.

Across 64 boards and 192 plans all 35,904 responses agreed with the scalar Python and C17 reconstructions. The schedules contain 15,936 wide targets, 21,051 partial positions and 12,288 stops with simultaneous public observations. Of those, 1,440 hit exactly on the requested clock. These groups overlap. The C checker executed 2,793,910 individual ticks in each of its optimized and sanitizer builds. The Python checker rejected 30,720 altered fields and 576 damaged receipts. The native checker rejected all 627 damaged endpoint controls in each build. The [independent opcode panel](../native/README.md) covered 1,048,576 single steps.

## Construction effort

Each row represents 11,968 calls, of which 1,888 used the direct route. The four-root, 52-slot budget makes some independent full routes compete. Work counts measure logical operations. The [timing study](../bench/README.md) uses separate programs.

| Policy | Extensions | New links | Interior comparisons | Evicted | Bypassed |
| --- | ---: | ---: | ---: | ---: | ---: |
| Default | 3,638 | 2,241 | 1,986 | 1,480 | 603 |
| Projection off | 39,664 | 1,028 | 7,823 | 2,370 | 1,090 |
| Projection and adaptive policy off | 22,462 | 1,344 | 3,808 | 2,688 | 0 |

The unprojected adaptive policy built 76.6% more extensions than fixed retention. Fewer evictions can coexist with expensive reconstruction of transient candidates. Absolute frequency is a poor proxy for the future value of every path on this schedule.

## Exploratory capacity study

After seeing that result we [replayed the same draw](sensitivity.py) under sixteen configurations. The three original configurations must reproduce their committed answer hashes. Every other response must match the previously verified default endpoint, including clocks, transfers, hits and partial position. This is a post hoc sensitivity analysis of correlated examples. [Complete results](capacity.json) include slot exposure and request commitments.

| Roots | Slots | Adaptive, plain | Fixed, plain | Adaptive, projected | Fixed, projected |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 4 | 52 | 39,664 | 22,462 | 3,638 | 2,963 |
| 4 | 4,096 | 24,496 | 21,374 | 3,638 | 2,963 |
| 16 | 52 | 65,729 | 21,020 | 1,712 | 1,662 |
| 16 | 4,096 | 9,425 | 8,643 | 1,712 | 1,662 |

Each value counts constructed intervals. With sixteen roots and 52 slots, the plain adaptive evaluator bypassed 3,799 admissions. With 4,096 slots and sixteen roots, all configurations retained their paths with zero evictions and bypasses. Search strategy still affected construction. Projection reduced extensions under every matched comparison. With four roots, adding slots did nothing for either projected configuration. These schedules include deliberate passive translations and reward reuse of their shared history.

Run `make -f Makefile -f lab/Analysis.mk sensitivity` from the Steward directory for this additional study.
