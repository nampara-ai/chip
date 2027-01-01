# Second freeze and results

[Protocol](Protocol.md) · [Regression tests](../tests/contracts.js) · [First evidence](https://github.com/nampara-ai/chip/commit/e505facb49a8f6f98ca451ae702894dc8c65cb1f) · [Revised freeze](https://github.com/nampara-ai/chip/commit/cb51a930b55eaacd5f7634b1fdfa8716b3bb8a77) · [Second seed](SEED)

An extra long-return example found a one-clock error in ordinary Number output after the first campaign. The requested count fit in 40 bits. Multiplying by the return length exceeded the safe integer range. Both elapsed and the count of a wire firing on every tick rounded up. The new guard checks elapsed before combining the work counters and checks the delivery and work fields before exposing a reply. Above the safe range ask for a BigInt receipt. The 70 regression comparisons include seven directly verified laps, the last safe return count for each, the following request and the eight largest permitted Number requests. The exact wide result in the original case is 14,110,032,719,236,575 clocks and deliveries.

## Transfer after the correction

The second frozen tree is 2fcf2688d9d5f91d40f9007a1716cb0c4c403234. One new operating system seed produced 32 resumption images and 60 quiet images. The [draw checker](draw.py) tests distinctness across both draws. Tests reuse the original families. The [resumption log](resume.json) contains 6,916 correct replies, including 1,742 fresh starts and 1,152 publication stops. The comparator rejected 256 altered replies. The [quiet log](quiet.json) contains 1,196 direct comparisons including 140 continuations. It rejected 128 stale answers. The guest totals were 7,506,759 clocks with 24,332 stepped and 7,482,427 folded.

Across the published set and both draws, the revised compiler is checked on 20,544 continuations. The quiet challenge covers 2,392 comparisons across both draws. There are 184 distinct new images in total, 92 drawn after each freeze. Only the second set was still unseen when the precision guard was added. The catalogs, programs, known panels and test families remain fixed.

## Measurements on the revised engine

The [new timing ledger](ledger.json) and [score](summary.json) follow the original [paired protocol](../bench/Protocol.md) on logical CPU 3. Each observation includes a fresh plan and 24 queries. All 18,816 replies matched. The table gives sums of within-episode medians in milliseconds. Ratios divide Prism time by Continuity time. The paired win counts use the median ratio of each episode's six paired observations.

| Panel | Prism ms | Continuity ms | Ratio | Paired wins | Typical paired ratio | Ratio of raw totals |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original 40 | 61.650 | 58.650 | 1.051 | 33/40 | 1.079 | 1.084 |
| Mutual feedback 16 | 18.959 | 17.917 | 1.058 | 4/16 | 0.920 | 0.807 |
| All 56 | 80.609 | 76.568 | 1.053 | 37/56 | 1.047 | 1.013 |

The combined ratio through the first answer was 1.113 with 41 paired wins. Reuse over the next 23 calls had a ratio of 0.905 with seven paired wins. Continuity took 10.45% longer on that window. On mutual feedback the median episode and raw aggregate favor Prism. Aggregates based on episode medians are sensitive to a few expensive programs. The [first run](../bench/README.md) and the second show similar reuse costs. Variation between runs cannot establish the cost of the precision guard in isolation.

The [volatile nest](../separate/README.md) kept its identical clock result, 541 checkpoint states, 96 continuations and execution counts. The [new query record](evaluation.json) on CPU 7 gives 10.807634 ms median for 17 fresh plans and 31.117 µs for 17 immediate repeats. The first fresh plan took 40.313083 ms. Fresh times ranged from 4.120432 to 40.313083 ms. Repeat times ranged from 16.776 µs to 3.411639 ms. The direct native and host measurements predate this guard and are unchanged. Query durations exclude translation, computing the requested deadline, loading Node and checking the answer.

Run `make -j4 replay` from the Continuity directory for the two campaigns, original comparator controls, independent references, sanitizer fixtures, catalog, timing rechecks and the ROM-only arrival check. Executing the complete replay regenerates the semantic evidence and verifies the archived timing arithmetic.
