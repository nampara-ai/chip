# Cascade transfer study

The compiler and [protocol](Protocol.md) were frozen at c9cbb63. After checking the [manifest](../FROZEN.sha256) we sampled [one seed](SEED) using Python's operating system randomness. The [record](results.json) and both replay checks reproduced byte for byte on CPU 1. The authors controlled the code and random draw. These are fresh instances from six known test families, plus targeted eligibility controls. This is a correctness study. There is no timing threshold.

**All 2,118 direct requests across 63 distinct ROMs matched.** The compiler accepted every positive configuration, including 16 dense configurations on eight full-width boards. Every high-budget request ran. We observed zero suppressed requests and zero positive fallbacks. The engine also produced correct answers on all 150 short control calls.

| Family | ROMs | Direct replies | Cascade | Fallback | Clock inversions | Long split checks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Dense | 8 | 312 | 312 | 0 | 88 | 16 |
| Irregular | 8 | 312 | 312 | 0 | 88 | 16 |
| Transient | 8 | 312 | 312 | 0 | 88 | 16 |
| Echo | 8 | 312 | 312 | 0 | 88 | 16 |
| Optional | 8 | 312 | 312 | 0 | 88 | 16 |
| Public | 8 | 408 | 408 | 0 | 136 | 0 |
| Controls | 15 | 150 | 30 | 120 | 0 | 0 |
| Total | 63 | 2,118 | 1,998 | 120 | 576 | 80 |

Each of the 48 positive programs received two starting configurations, with different register parameters. Each plan also revisited the first input. Both profiles requested 2^40 completed rounds and 2^48 clocks. The 80 quiet configurations reached both targets. Each of the 16 public configurations returned at the first visible store on either large request. Of the 1,968 positive calls, 1,584 had positive folded work. All checked replies include every RAM digit, register, flag, PC, wire total and public mask, plus the elapsed clocks. Complete-return counts and residual length were checked on every positive request. The engine driver also recomposed 80 quiet maximum-clock calls across an interior return, rechecked 576 round replies by deadline and asserted that callers' inputs remained unchanged.

## Dense paths

Each dense program has 16 distinct shuffled stages and 15 opportunities to advance. The first register profiles emit three through thirteen events per sixteen local activations at every nonterminal stage. The alternate profiles extend the observed range to one through fifteen. Gates test carry or its complement. Each stage applies an even XOR mask and adds or subtracts an odd register value. A taken continuation can involve an extra unconditional jump. The generator changes addresses, gaps, arithmetic direction, gate polarity and operand registers.

The reference verifies every local cycle exhaustively. In all sixteen configurations every local period is 16, its transient is zero and every nonterminal event count is odd. The first digit requires exactly sixteen root updates to return. During that interval the second digit advances an odd number of times, so exactly sixteen such intervals are required for a joint return. That completed block sends the next stage an odd number of visits again. Inductively the minimum RAM period is 16^16, or 2^64 completed rounds.

At 2^40 rounds these dense configurations cost 7,396,202,853,231 through 27,615,265,837,235 clocks. The final digit received between 28 and 273,322,336 visits. The independent answer includes all sixteen digits in every dense program. The generated images and expected results are reconstructible from the seed. The compiler receives board and query descriptors exclusively.

## Additional shapes and publication

The irregular family included local periods of 1, 2, 3, 4, 6, 7, 8, 9, 10, 12, 14, 15 and 16. Optional writes produced local transients covering every length from 0 through 15. Some stages became permanently unreachable. Echo programs issued up to two stores per activation, including repeated equal-value writes that still contribute transfer counts.

Each public program begins with all active digits zero. Exactly every sixteenth activation emits one continuation. Its tenth digit first receives a visit on round 2^36. Each stage in this family spends five forward instructions. A traversal visiting j stages also executes j return jumps, so the first N complete quiet rounds cost six times the sum of all their stage visits. For N = 2^36 − 1 that gives 439,804,651,050 clocks. Nine preceding stages consume 45 clocks on the next traversal. The tenth store takes four more. **Both publication bits 9 and 63 must appear on clock 439,804,651,099**, with the wire counts already updated. All 128 positive requests that returned a visible event matched, including adjacent deadlines and round budgets.

The controls combine aliasing, mismatched storage destinations, register parameter changes, nonlocal wire delivery and foreign digit predicates. In a supplemental inspection of the 97-clock calls, the three adjacent-alias programs ran through Cascade. Two adjacent operations on a single shared digit can form one local machine. The remaining control types handed off to Weighted. Every control answer was compared with scalar execution.

## Independence and controls

The Python reference derives local transitions from generator semantics, tabulates powers by doubling and performs deadline inversion one binary place at a time. It uses the signed arithmetic reference from the [earlier Python CPU](../../../reference/ID4-3G/verify/id4.py) and the [prior synchronous scalar implementation](../../dispatch/lab/campaign.py). Cross-checks exercised 35,712 stage and operand combinations including complementary scratch values. Another 918 short complete replies received scalar checks spanning 72,100 guest instruction steps. Long checks use the local semantic decomposition and scalar residual execution. These checks share the architectural specification and the decomposition assumption. The Python and JavaScript methods have different aggregation and inversion algorithms.

The primary scorer rejected 1,008 answer corruptions. The supplemental [mutation test](faults.py) subjects clean and damaged engine copies to the same zero-seed probes. The clean source produced 162 correct answers. All 22 single-source mutants produced actual returned field differences. The test requires a successful process exit and a reply of the expected shape. It rejects crashes, unchanged results and ambiguous edit sites. The [record](faults.txt) lists each mutation, mismatch count, zero-based first failing probe and affected fields. The probes cover repeated and residual charges, multiplicity, transfers, terminal selection, input guards, transients, flag preservation, publication, tail execution and unsafe local assumptions. During development a zero-branch flag probe failed to exercise an earlier overwritten flag. A carry-controlled variant forced both preservation and overwrite and detected the defect. This control development used the all-zero seed, independent of the primary draw.

Run `make check` in this directory for the primary replay. Run `make -f extra.mk check` for source mutation controls. Use Python 3.12 and Node.js 24. Both write scratch records beneath the product build directory. Use `make dev` for the all-zero development seed.
