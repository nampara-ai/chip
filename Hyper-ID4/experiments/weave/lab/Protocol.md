# Interior matches and trajectory graphs

Freeze [the generator](boards.py), [scorer](study.py), [driver](run.js), [build instructions](Makefile), parent references and candidate before sampling. Use the all-zero development seed. After checking the freeze, take a single 32-byte operating-system draw and store lowercase hexadecimal in SEED. Run `python3 -B study.py "$(cat SEED)" >results.json`. Keep the first draw, including failures. Run `make check` to regenerate the results. The experiment uses fresh parameters and bytes within declared program families. All 32 ROMs must be distinct from one another and 244 earlier Context, Quotient and Confluence images.

## Programs

Construct eight 256-byte images in each combination of lag placement (outer, nested) and shift direction (left, right). Randomize RAM addresses, mask, phase step, live instruction placement, padding, wiring and initial data. Half the images cross the PC wrap. Conditional gates use addition by one or subtraction of fifteen. Each gate also XORs with a random even mask before or after the arithmetic, with opposite order at the two gates. Every gate map is checked by enumerating all sixteen digits. Each has a single 16-cycle and exactly one continuing input. The high gate is visited on continuations from the low gate. In outer programs the lag digit shifts on each return. In nested programs it shifts on each low continuation. A marker digit retains a transient tag across independent returns.

The terminal phase advances by an odd step after both gates continue. Its store triggers simultaneous SET, XOR and ADD deliveries, including a shadowed SET. The low digit receives a function of terminal data or fixed parameters. The high digit receives a fresh input that emits a pulse after one to three visits. The lag resets to zero and the marker receives a third tag, distinct from both starting tags. Public variants stop at the seventh through thirteenth terminal visit, with bits 14 and 63 tied and a delivered XOR at the deadline. Quiet variants run to full-state repetition.

In the base run, the low gate first continues after w in 9..13 returns and the high gate requires h in 5..8 such visits. The first interaction thus takes w + 16(h − 1) returns. Other starts shift this distance by at most five. The longest initial span is 127 returns. After a terminal store the phase and static fields determine every mutable digit, R0 and the flags. The terminal phase visits all sixteen values. Therefore the seventeenth terminal return repeats the first, with at most 48 returns per subsequent interaction. The scalar walk has a separate 1,000-return guard, above 127 + 16 × 48. Use the [parent scalar instruction and delivery model](../../confluence/lab/scalar.py) and independently check the first 47 ticks of every start with [the CPU reference](../../dispatch/lab/campaign.py).

## Crossing witnesses

Each quiet and publishing board receives eight distinct starts on one plan. Compare actual scalar states at **every complete return** through the first interaction for both starts. Select the first matching source return and the earliest corresponding donor return. An anchor-only control searches the initial and post-terminal states. Compare every reported crossing field, including donor identity, full 92-bit state, separate prefix clocks, returns and wire vectors.

| Admission | Required behavior with interior search |
| --- | --- |
| Base | Seal a new path. |
| Early | Low continuation two returns earlier. Shift out a bit in four visits. Match inside the donor interval with different clock and return counts. |
| Late | Low continuation two returns later. Shift out a bit in three visits. Translate in the opposite direction. |
| Shadow | Shift out a bit after two to four visits. Equal clocks and return counts, distinct transfer vectors. |
| Branch | A different marker survives until the first interaction. Link at the resulting anchor. |
| Child | Shift out a bit inside Branch's private interval. Follow the two links to Base on distant queries. |
| Apart | A passive bit stays different forever. Build a separate path. |
| Inner | Begin at Base's fifth return. Discover the interior match with zero source history. |

The first marker is unique to the pre-terminal portion of Base and its matching variants. Branch and Child alone have the second tag. Early, Late and Shadow link before completing an interaction. Their shortened prefixes cannot supply a competing full interval. The direct membership and per-wire checks test the choice of crossing and both translated histories. Record the clock distance between each interior match and that run's first interaction. This distance describes guest position. Construction work and elapsed wall time have separate units.

## Requests and controls

Run with eight roots and 256 slots first with interior matching, then with anchor-only sharing. Seal each input with an alternating clock or return target at least 2^1024. Check earlier requests including zero and one tick or return on either side of each match where valid, ordinary upper limits 2^48 and 2^40, public deadline windows or 2^389-lap windows, and both sides of Child's second link. Revisit all eight starts. A third plan disables sharing and constrains slots to exactly three complete independent routes. Load all eight roots, then replay selected inputs. Verify every graph in request order against the expected identifiers, direct parents, depths, pin counts, slots, tails and eviction order.

Check state, elapsed clocks, hits, completed and partial returns, ordered wire counts, work accounting, link creation and use, translation depth, history reuse, restoration and bounds. For each new input on the full plan corrupt individual fields of its distant answer and require rejection for each modification. Both publication modes must agree on the five interior witnesses. Retain per-program input and output commitments and the full generator seed. No timing target determines acceptance.
