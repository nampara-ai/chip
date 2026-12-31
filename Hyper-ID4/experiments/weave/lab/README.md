# Interior matches on 32 new ROMs

[Protocol](Protocol.md) · [First draw](SEED) · [Results](results.json) · [Scorer](study.py) · [C17 audit](../native/README.md)

After verifying the frozen manifest at `5479c09e0c904f9a1941f057c8e84b71fe274958`, the first draw produced 32 ROMs distinct from one another and from 244 earlier images. The four program families were known. Each image ran with and without public events. A scalar interpreter executed eight distinct inputs per configuration and checked all three plan variants.

**The engine identified a common future up to 2,645 guest clocks before the next interaction.** In Outer-left image zero the Early edit reached the same state at clock 76 as Base at clock 114. The next interaction boundary occurred at clocks 1,388 and 1,426 respectively. The entire 1,312-clock intervening segment was available for sharing.

Nested-left image zero forced the lag digit to wait for carries. On the Early trajectory the common state first appeared at return 58, clock 806. The matching Base position was return 60, clock 832. Child and Branch agreed by clock 390 after 28 returns. The marker kept both trajectories separate from Base until the first terminal transaction. Distant Child queries then followed two links.

## Eight starting states per plan

| Plan | Paths with interior links | Anchor links | Shared replies | Extensions built |
| --- | ---: | ---: | ---: | ---: |
| Full | 320 | 64 | 4,992 | 2,128 |
| Anchor only | 0 | 384 | 4,736 | 2,128 |
| Sharing off, three routes of space | 0 | 0 | 0 | 9,592 |

The 64 full plans each retained one Base, five inputs joining inside an interval, one joining at the first interaction and one separate input with a permanent bit change. One interior match per plan began at source clock zero. Another joined a route which already had a parent. The scorer checked both histories, the shared full state, source and donor identity, edge type, pin counts, graph order, resource accounting and every query result. A total of 768 replies used two links.

For interior links the distance from the crossing to the source's next interaction ranged from 223 to 2,645 guest clocks, with a median of 1,217.5. The sum over both publication modes was 411,298. Each image contributes five such positions per mode. The two sharing plans built equal interval counts. The interior method could start sharing earlier within the shortened interval. Both plans probe their own boundary windows. The pressure plan uses a distinct access schedule and tested 512 evictions. Timing requires a [separate experiment](../bench/README.md).

## Validation

All 19,776 endpoint checks passed across 192 plans. They include 5,952 arbitrary-precision calls, 4,512 public stops with tied bits and delivery, 9,536 partial returns and 1,152 restorations. Categories overlap. The scalar model walked 3,493,782 instructions through publication or repetition, plus 70,558 suffix and control ticks. The scorer rejected 19,456 individual changes to distant answers.

The test deliberately creates finite orbits, shared intervals and protected differences. Its link frequency describes this constructed panel. Run `make check` here to reproduce input and output commitments from the retained draw and compare the regenerated file.
