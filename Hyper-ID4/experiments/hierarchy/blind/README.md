# First-draw results for adaptive events

The [seed](SEED) was drawn after local freeze af5aa82214b6bb78bd9f7a546154e2d868d08e9b. The [draw record](results/draw.json) binds it to the SHA-256 manifest. The [protocol](Protocol.md) specifies generation, checks, formats and replay. All 36 distinct images stayed in the sample. Twelve program recipes each have three address placements. Eleven of the twelve designated wrap trajectories actually crossed the program counter boundary. The unrestricted byte stream at index 32 took a different path.

All 1,080 scripted jobs agreed with the independent reference in each of four profiles, in both builds. The same jobs recur across the profiles and builds. Of those jobs, 780 reached an event and 123 reported simultaneous hits. Six duplicate-watch trials returned every bit of the 64-bit mask. The [release](results/release.jsonl) and [undefined behavior audit](results/audit.jsonl) transcripts are byte-identical.

The independent Python model supplied 324,450 steps. Shared traces yielded overlapping windows. The comparator rejected all 19,440 damaged records. Substituting a stale target changed 21 primary results. Moving observation to the previous state changed 33 first times or masks. Retaining an old hit-bit order when the watch list changed would have corrupted 21 of 36 competing-watch results.

## Adaptation

AUTO built zero transition graphs on the first unhinted requests. All 36 first hits used ordinary stepping. The next request forecast the largest representable reuse count for every image. This intentionally strong hint induced 18 graph builds. Fourteen of the 18 late cases used certified blocks on this request and on the subsequent repeat. The same 36 initial events cost 130,806 guest clocks per pass. AUTO certified 44,262 clocks on the forecast pass and 101,514 on the subsequent repeat. The early scalar probe is charged to the forecast pass.

The first six recipes produced all 18 intended distant partial-mask hits between clocks 6,522 and 7,986. Forced composition earned credit on all 18. AUTO's four uncovered late repeats were the two wrapping increment images and two wrapping reload images. Both regular-capacity profiles recorded six graph resource failures, all on wrap layouts in the increment, reload and feedback families. The lower summaries remained available when applicable. Every answer matched, including every case with a resource failure. These findings make placement sensitivity a practical follow-up.

## Rebinding and eviction

The automatic and forced profiles each recorded a watch-cache hit for every one of the 36 masked-out value changes and all 36 reordered watch lists. In the forced profile, changing to the earlier target caused 21 new bindings, 15 cache hits and zero additional transition powers. Some streams revisit the same masked value at the earlier and later positions.

By the final revisit of the original target, all 36 regular-capacity runtimes in each profile had missed their watch cache. The forced profile performed 36 new bindings. AUTO performed 18. Neither profile built another transition graph or added any transition powers on this revisit. Each retained its existing per-image transition work. A cache lookup hit can refer to an entry that still has no compiled certificate.

## All jobs

Across all 30 jobs per image each profile covered the same 2,648,243 elapsed guest clocks. The jobs include 72 zero-deadline cases. A credited job used one or more certified blocks across its initial call and possible continuation. Counters include all repeated windows and both portions of interrupted jobs.

| Profile | Credited jobs | Positive ordinary-only jobs | Pauses | Certified clocks | Build attempts | Bind attempts | Cache hits | Evictions | Resource failures |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| AUTO | 361 | 647 | 204 | 1,338,834 | 36 | 330 | 717 | 315 | 6 |
| STEP | 0 | 1,008 | 273 | 0 | 0 | 0 | 0 | 0 | 0 |
| COMPOSE | 769 | 239 | 193 | 2,427,376 | 36 | 459 | 706 | 315 | 6 |
| Scarce | 217 | 791 | 244 | 671,121 | 24 | 172 | 183 | 156 | 17 |

AUTO and COMPOSE each generated 363 transition powers across all images and recorded a maximum live byte count of 3,028,912 at the sampled boundaries. Scarce combined different capacity limits across recipes. Its aggregate cannot identify a causal effect for any one limit. The [full inputs and oracle answers](results/cases.jsonl) and [summary by job](results/summary.json) retain the individual cases. Separate host timings are needed to interpret performance. Coverage alone cannot rank the policies for latency.
