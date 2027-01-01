# Resumption results

[Current results after the precision fix](../precision/README.md) · The measurements below describe the first freeze.

[Design](Protocol.md) · [First draw](SEED) · [Records](results.json) · [Separate segment checks](../segments/results.json)

The frozen Prism control made 4,104 continuation attempts across 1,368 pauses on the 32 published images. It answered 3,336 correctly. It refused 384 BigInt calls targeting 300,000 clocks and 384 targeting 2^64 clocks. All 384 corresponding ordinary calls at the shorter horizon delegated to Weighted. These were losses of coverage. Each accepted answer was correct.

| Continuity panel | Matched | Fresh plan | Shared plan | Published stops | Deliberately altered replies caught |
| --- | ---: | ---: | ---: | ---: | ---: |
| Published 32 | 6,829/6,829 | 1,733 | 5,096 | 1,152 | 256 |
| New 32 | 6,799/6,799 | 1,733 | 5,066 | 1,152 | 256 |

Both expanded panels include the original three budgets at every interior pause plus state edits, publication boundaries, late pauses and independent fresh plans. The new panel used the bridge 4,802 times, dense execution 1,195 times and a direct Prism specialization 802 times. The original phase counters were unknown on those bridge calls. The exact comparisons cover every architectural field, elapsed ticks, all delivery counts and public hit masks.

The [quiet challenge](../segments/Protocol.md) used a separate stream of the same first draw. All 1,196 queries on 60 programs matched a direct interpreter over 7,445,611 requested guest ticks. The segment engine stepped 23,307 ticks and folded 7,422,304. Checks include 140 resumptions and 128 rejections of stale answers. The new input instances were drawn after the compiler and generator freeze. Generator families were known. Repeated checks on one program are statistically dependent.
