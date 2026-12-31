# Exact handoff checks

The [protocol](Protocol.md) and engine were locked in local freeze `b0be2d4ca57932dfe251586abb934363787c020b`. A [single fresh seed](SEED) supplied 24 new ROMs distributed over four declared families. The prior group contains the eight known controls refused by Context. All 64 profiles received handoff-budget refusals from forced Context and successful certificates from forced Quotient. Every [result](results.json) matched.

**One example of why preserving the payload matters.** On Triple image 3, profile 1 (zero-based), force first-digit residuals zero and two at the final handoff. Both take the same even branch. The terminal digit has the same input, the wire payloads and counts agree and all returned architectural fields except the low digit agree. The final low digits remain zero and two. On subsequent execution the second stage activates after ten rounds in one case and three rounds in the other. The compiler shares the final decision while retaining the distinction that affects future timing. All 40 profiles in the prior, triple and four groups supplied such a witness. A second intervention muted the conditional wire in all 64 profiles. In Mesh image 3, profile 1 this shifted the next second-stage activation from round three to round fourteen.

| Family | ROMs | Profiles | Replies | Wide | Cartesian positions | Leaves | Classes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Prior | 8 | 16 | 672 | 480 | 204,800 | 4,352 | 4,352 |
| Triple | 6 | 12 | 504 | 360 | 153,600 | 3,264 | 3,264 |
| Four | 6 | 12 | 504 | 360 | 533,760 | 3,264 | 3,264 |
| Mesh | 6 | 12 | 504 | 360 | 533,760 | 9,792 | 7,680 |
| Public | 6 | 12 | 504 | 360 | 533,760 | 9,792 | 7,584 |
| **Total** | **32** | **64** | **2,688** | **1,920** | **1,959,680** | **30,464** | **26,144** |

Each position is a combination of earlier handoff values and one local digit. The table sums across all stages and profiles. Leaves count proved local traces. Classes count distinct interned outcomes. Four averaged 44,480 positions per profile, with 272 leaves. The resulting 163.53× ratio concerns row counts. The system also stores decision structure, payload maps, interval summaries and per-wire data. Time and memory require their own measurements.

The quiet Four trajectories encountered 199 to 225 distinct incoming vectors at terminal visits, with 225 possible on each board. They needed 722 to 1,204 indexed intervals to close a cycle. For all quiet profiles the engine's cycle lengths and charges agreed with the Python model. The scorer compared all state fields, wire counts, public hits, elapsed time, completed returns and partial clocks. Across profiles, 104 answers reached at least 10^100 clocks. All 336 replies terminating for publication included tied high bits and the delivery. Twelve hit the exact deadline.

In addition to the main endpoints, the study checked 384 bias-muting replies, 160 equal-class replies, 11,700 scalar forced terminal returns and 576 short scalar answers from the original input. It rejected 2,792 damaged records. All numbers include known controls unless marked otherwise. The Python model and the compiler share pulse-counting mathematics. The Python side uses generator layout, its own interval map and an independent interpreter for instruction semantics. [C17 checks](../native/README.md) separately exercise the actual exported decisions. These are internally sampled families, with the generators available during development.

Use `make check` here to regenerate the results from the retained seed and compare every byte.
