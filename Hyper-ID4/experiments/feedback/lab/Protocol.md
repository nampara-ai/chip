# Coupled RAM transfer study

Freeze the engine, dependencies, this document, [generator](generate.py), [reference](truth.py), [scorer](study.py), [runner](run.js) and [Makefile](Makefile) together. After verifying the freeze, draw 32 bytes once from the operating system and retain their lowercase hexadecimal encoding in SEED. Run `python3 -B study.py "$(cat SEED)" > results.json` and replay with `make check`. Keep the seed and first outcome including failures. A compiler change requires another freeze and fresh sample. The developers control the generator and draw. The test covers previously unseen programs from known families. Development uses the all-zero seed. No timing thresholds apply.

## Sampling

Generate eight ROMs per family and two state profiles per ROM. Randomize background bytes, ladder gaps, entry PC, physical RAM order, arithmetic, operands and initial states. The program first updates a digit using an XOR mask and arithmetic, conditionally reaches one or two more digits and can write to an earlier digit in that group. A terminating branch executes a chain of backward jumps. Continuations visit the next group at its load instruction. The CPU executes one instruction per guest clock. Every store has its own destination-specific transfer counter.

* **Full** uses eight pairs with an active backward wire in each. Require a single 256-state cycle and odd continuation count for every nonterminal pair. Test the entire joint period.
* **Stores** writes the later ALU output into the first digit with an additional store instruction.
* **Mixed** samples the prior digit and new digit together. Two competing assignments, XOR and addition target the prior digit on one clock.
* **Triples** mixes two-digit and three-digit groups. The middle digit of a triple stores into the first, and a visit to the third can write there again via set, XOR or addition.
* **Irregular** adds conditional logic or shifts to arithmetic. Branch choices can affect the value, flags and local clock charge.
* **Public** adds two publication bits to a deep active backward event, one of them bit 63. Include adjacent budgets in clocks and rounds. The reported state includes delivery at the stopping clock.

Twelve additional control programs place a dependency across four digits. Some add an incoming flag dependency or an upper-register modification. Check 0, 1, 9, 73 and 511 clocks directly on each profile and require at least one ordinary fallback.

## Period and causality checks

In Full, let m be an even mask from 2 through 14 and h an odd integer from 7 through 15. Update x to ((x XOR m) + 3) modulo 16. Its carry enables an update of y to ((y XOR m) + h) modulo 16. The carry from y continues to the next pair. At the y store, if the new x is zero or one and bit one of the new y equals the chosen polarity, toggle bit zero of x.

The finite control enumerates the seven masks, five values of h and both polarities. For each configuration, follow the map until its first repeated pair. Require 256 distinct pairs, return to the initial pair, 16 feedback writes and 3h continuations. Each complete lower-group cycle supplies an odd number of activations to the following pair. Restoring that pair requires 256 lower cycles since 256 and the event count are coprime. The combined period supplies an odd number again. Induction yields a minimum joint RAM period of 256⁸ = 2⁶⁴ rounds. Check the compiler's period, clock charge and wire totals on every Full profile against the reference.

For each Full profile construct two initial states differing solely in the later digit of the first pair. Set x to 13 XOR m and choose y so that its update gives either zero or two. Both updates carry. Exactly one reaction toggles the earlier x. Require the first returned x values to differ and find a later round at which the number of y stores differs by one. Check both endpoints of both trajectories using scalar execution and the compiler. The finite control repeats the reference check over all 70 parameter combinations. These interventions test the effect of a later digit on future control.

## Independent computation

Python derives transitions directly from generator semantics, using the existing [signed arithmetic reference](../../../reference/ID4-3G/verify/id4.py). Per activation, it accounts for each conditional instruction, terminating ladder and transfer. For every group and both profiles, check 64 sampled local values against instruction-by-instruction execution using the [earlier scalar CPU and delivery semantics](../../dispatch/lab/campaign.py). Alternate unmodified and complemented scratch, flags and unrelated RAM. Check complete short replies with the same scalar engine.

The long-horizon reference builds powers by doubling pairs of consecutive summaries and memoizes requested powers. Count activations in the next group from continuation totals. Compare group visit vectors at n and n − 1 to identify the final scratch writer. Test each binary place of a proposed return count from high to low to find the largest affordable prefix free of publication. Finish with scalar instructions through the remaining clocks or the first public event. This comparison shares the modeled CPU, delivery contract and decomposition into groups. The runner receives ordinary boards and requests. The oracle retains group boundaries and expected replies.

## Scoring

Start each profile with a 4,096-return preflight. Suppression of a long request or failure to use the new path on any positive reply fails the study. Test zero, one, 2⁴⁰ − 1, 2⁴⁰, 2⁶⁴ and a sampled integer above 2¹⁰⁰ as round counts. Include the first return and adjacent clocks, 257 and 1,024 clocks, a sampled boundary near 2³² returns and its neighbors, 2⁴⁸ − 1, 2⁴⁸, a wide deadline and neighbors of the wide return boundary. Revisit the first query after the second state. Check both edited descriptors after compilation and unchanged caller states. Recheck every positive round reply at its exact clock. Split two long calls on every quiet profile and compare the recomposed replies.

Compare all registers, flags, PC, RAM, public bits, ordered transfer counts and elapsed clocks. On positive programs also compare completed returns and partial instructions and reconcile folded and scalar clocks. Individually damage each preflight record, including the repeated preflight, in eleven ways and require rejection. Keep per-family counts, digest commitments for inputs, expected answers and engine answers, per-profile measurements of the formal uninterrupted dynamics, causal witnesses and first-public times. Public replies stop at the first publication even when formal profile diagnostics extend beyond it.
