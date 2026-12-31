# Confluence on 32 held-out ROMs

[Protocol](Protocol.md) · [First draw](SEED) · [Results](results.json) · [Scalar oracle](scalar.py) · [Scorer](study.py)

The first draw after local freeze `6ac074df5b85f15a16506c1d0065647ce2e94788` passed all 10,682 endpoint checks. Each of the 32 images had a quiet and publishing configuration. Their ROM bytes were distinct across the draw and from all 212 earlier Context and Quotient images. The four program families were known in advance. Each of the 512 paired plans received two inputs and checked the actual crossing against independently executed scalar states.

## Three encounters on add-left image zero

The first path reached a particular 92-bit state after 32 clocks, one return and fifteen transfers. Changing the first digit delayed the other path by one return. It arrived at precisely the same state after 38 clocks, two returns and sixteen transfers. At the crossing, a subsequent query for clock 100 on the delayed path can use clock 94 on the first path. Each caller retains its own prefix counts. Reversing the roles tests translation with the opposite sign.

A separate bit in RAM 7 lasted two terminal visits. The processor erased it at the second shift. At the following return both paths had reached clock 103 and completed five rounds. They had executed 36 and 37 transfers respectively. The extra firing survives in the answer even after the bit disappears.

Changing a bit in RAM 11 gave a negative control. This image preserved every bit of that cell. All post-interaction states remained distinct between starts. The engine built a separate route. This full-state matching rule protects arbitrary subsequent RAM inspection.

## Work by pair

The frozen driver primed the first start and then the second at horizons of at least 2^1024 clocks or returns. The figures count index extensions. Each row aggregates 32 quiet and 32 publishing plans.

| Change to second start | Verified joins | First extensions | Second extensions |
| --- | ---: | ---: | ---: |
| Delay one local return | 64 | 960 | 64 |
| Shift out a bit over two to four visits | 64 | 960 | 184 |
| Advance phase by one to eight visits | 64 | 960 | 64 |
| Edit a passive RAM digit | 0 | 960 | 960 |
| Flip a flag | 64 | 960 | 64 |
| Flip a scratch bit | 64 | 960 | 64 |
| Begin exactly at a stored interior state | 64 | 960 | 0 |
| Reverse the delay pair | 64 | 960 | 64 |
| **Total** | **448** | **7,680** | **1,464** |

Of the 10,682 replies, 5,824 used a shared suffix and 1,024 restored a previously used input. The study checked 4,096 arbitrary-precision calls, 5,858 partial returns and 2,816 delivered public stops with tied bits. These sets overlap. Every check included the complete RAM, registers, PC, flags, ordered transfer counts, public mask and clock and return position. The scorer rejected all 23,552 individual field corruptions.

The Python model walked 612,576 scalar instructions to full-state repetition or publication, plus 57,219 instructions in residual and control steps. It extrapolated long horizons by repeated full return states. The programs were deliberately constructed with short orbits and known opportunities to share. The join frequency describes this panel. Wall-clock cost requires the [paired timing study](../bench/README.md).

From this directory run `make check` to verify the freeze, regenerate answers from the retained seed and compare every recorded byte.
