# Long feedback paths and a second derivation

## Sampling and scoring

After verifying the compiler freeze, draw one 256-bit seed from the operating system and preserve its lowercase hexadecimal encoding in SEED. Development uses the all-zero seed. Save the entire first outcome. The authors control the random draw. The families are public before sampling. Each image uses sixteen RAM owners in shuffled order and a rotated placement that wraps through ROM address zero. Gaps, return jumps, arithmetic operands, register choices, unwritten bytes and payloads vary. Every image contains an active path from the last digit back to the first. The processor receives the device, watches, wire contract, state and budget. Only the Python reference receives layout metadata.

Use eight boards in each of four [families](images.py). Bridge uses a single feedback wire from the last digit. Store includes direct instructions storing later results into earlier digits plus additional feedback wires. Mesh sends competing assignments, XOR and addition to shared earlier targets, with overlaps between levels. Public adds a simultaneous publication in the upper half of the chain, exposing both the selected store and bit 63 after delivery.

Supply two profiles per image, one starting with all-zero RAM and one with an arbitrary RAM vector. Both use odd step parameters, a nonzero even XOR mask, arbitrary scratch and arbitrary flags. Check the full sixteen-value local cycles and a witness against each affine identity over bit coordinates and integers modulo sixteen for every local transition. The [driver](run.js) requires a refusal of the old Cascade certificate and acceptance via Feedback's renewal path on all 64 profiles. Any refusal, exception, mismatch or skipped request fails the study. No timing threshold applies.

Run [32 direct comparisons per profile](study.py), including 2⁴⁰ rounds, 2⁴⁸ clocks, both budget modes at 10¹⁰⁰ plus offsets, neighboring requests around a chosen trigger or public store, whole periods and adjacent offsets around very large multiples. Public execution must stop on the first visible store. Check all 92 architectural bits, masks, elapsed clocks, individual transfer counts, complete rounds, partial clocks and work accounting. Require the reported exact extrema, period and first steady boundary on quiet cases, plus the public location on observed cases. Check the hypothetical uninterrupted extrema on observed cases too.

Compare replies ending within 512 clocks against [instruction execution](../../dispatch/lab/campaign.py). Additionally check every possible terminating stage and input by instruction replay, with publication masked for this structural check. The [CPU](../../../reference/ID4-3G/verify/id4.py) executes all real opcodes. The harness prefilters watches by their PC and store guard and uses the prior delivery model. The 241 terminal cases per profile comprise fifteen stops on each of fifteen nonfinal digits and sixteen on the last. Alter 24 fields of one response per profile, one at a time, and require the scorer to detect every change.

For causal evidence, mute publication and hold the lower fifteen digits at their trigger inputs. Sweep the last input in ascending order until muting its feedback to the first digit changes that digit. Replace a direct store by a same-cost NOP or reduce the active wire to a zero addition. Require equality of every other architectural field and different numbers of rounds until the second digit next executes. Save the first witness on each profile.

## Distance potential

The [oracle](distance.py) uses an integer potential on RAM. It has no access to the compiler's rows or grammar. It needs the additional full-cycle assumption, verified exhaustively in these families. It shares the ISA, feedback architecture, signed arithmetic reference and scalar instruction suffix with other tests.

Index digits in logical visitation order starting at zero. A digit updates by XOR with the mask followed by an odd addition or subtraction. Let fᵢ be this permutation, and pᵢ its unique input producing zero. Every digit except the last continues precisely at pᵢ. The last always terminates. For the last we still distinguish p₁₅ as the marker of one lap. When the round terminates at i with local input u, all lower inputs were p values. The [whole-round calculation](distance.py) directly applies the generator expressions for each visited digit, its effects on earlier RAM, the descending return jumps and the exact event counts. Write mᵢ(u) for the resulting lower digits and vᵢ(u) for the vector comprising one round, guest cost and ordered wire counts. The digit i becomes fᵢ(u). Higher digits stay fixed.

Define a distance table in ascending stage order. Assign rᵢ(pᵢ) = 0 and visit the remaining fifteen inputs in inverse permutation order. For u distinct from pᵢ, assign

    rᵢ(u) = vᵢ(u) + rᵢ(fᵢ(u)) + Σ_{k<i} rₖ(mᵢ(u)ₖ)
    D(x) = Σᵢ rᵢ(xᵢ).

This computation uses completed entries only. In every round except the all-p round, all lower digits initially contribute zero distance. The transition replaces them by mᵢ(u), advances digit i and leaves every higher contribution unchanged. Thus D decreases by exactly the full charge vector. Its first coordinate reaches zero precisely at the all-p state.

Let y be RAM immediately after the all-p round and Ω its charge plus D(y). The all-p state occurs once per lap, so Ω gives the least eventual RAM period, its clocks and its full count vector. The supplied ROMs always restore the exact PC. The last arithmetic in each round assigns all flags and R0. One lap from the marker restores the recurring scratch values. The reported earliest full-state prefix is checked by equality one period later and, when positive, inequality one round earlier. Determinism makes an earlier equality incompatible with that inequality.

For Bridge the lower digits use ordinary base-sixteen ranks between activations of the last digit. The feedback map has odd multiplier and sends the first digit to all sixteen possible reset values once apiece over the sixteen visits. The distance lost relative to restarting at zero sums to 0 + 1 + … + 15 rounds. These boards therefore have exact period 2⁶⁴ − 120. The harness checks this identity against the independently built distance tables.

## Recovering a state

For a target measured in rounds, spend the initial distance to all-p and then divide full laps by Ω's round coordinate. The remaining point belongs to a walk from the supplied seed or from y toward all-p. Deduct spent rounds from that walk's initial distance to obtain a residual rank.

Decode the highest digit first. If the residual rank still covers the seed's local contribution, keep the seed digit and its original lower seed. Otherwise choose the largest local contribution no greater than the residual. Along the walk each digit's contributions are strictly decreasing at its updates. Immediately after such an update the lower distance is strictly below the gap between the old and new local contributions because that gap pays for one extra round. This proves the selection rule. The chosen digit's predecessor uniquely determines the new lower seed via m. Subtract the chosen contribution and descend to lower digits. Using a seed cap here handles arbitrary starts outside the eventual orbit.

Subtract the target distance vector from the initial one and add the appropriate number of wrap vectors. This gives exact cost and counts. Decode the preceding round separately for scratch fields. To invert a clock budget, divide off full laps in clock units and binary-search the remaining round interval. The first public activation at stage j follows the initial distance restricted to lower digits k < j. Cap the quiet prefix there. The scalar reference resolves any partial or publishing round.

## Exact residual extrema

For an instruction cost C(n) and period vector Ω with round count P and clock count T, define W(x) = P D(x)₍clock₎ − T D(x)₍round₎. The wrap contribution vanishes, so P C(n) − T n equals W(start) − W(current). To bound W exactly, walk the seed and restart paths. Hold the highest digit fixed while lower digits approach their marker. At each higher update, start the lower walk from m. Recursively combine the extrema of these walks with the current fixed digit's contribution. Memoizing the lower seeds avoids enumerating a full orbit. Compare both extrema to the compiler's reported scaled residuals, together with the scale, rate and bracket width.
