# Transfer panel for Spectrum

Run `node transfer/check.js <32 hex seed>` from Spectrum. The development key is the literal word `development`. The draw for each profile takes the first unsigned 32 bits of SHA-256 over a JSON array containing the domain string, lower-case seed, zero-based profile and zero-based draw counter. Each selection reduces the draw modulo its range. The program gives Spectrum the physical machine declaration and entering state. The verifier knows the generating coordinates.

## Matched intervention

Six register profiles have private depths (1,1,1), (1,2,2), (1,2,3), (1,1,2,2), (2,2,2,2) and (3,3,3,3). Each register has one pulse port. Its private stages shift with odd multipliers, return twice an odd multiple from the last stage and mix even taps throughout the register. Private shears scramble the stages across registers. A random physical permutation also moves the ports. Each port receives ordered pairs of ADD and XOR operations on every selected pulse. Wire divisors are 41, 43, 47 and, for four registers, 53. Pulse offsets exceed 23 decimal digits.

The second controller row takes a sample of the preceding register's port into the first private stage of every register. Each profile uses the same draw at three gains.

* Gain 0 isolates the registers.
* Gain 8 changes the private dynamics. Relative to gain 0 every private difference stays divisible by eight. Every return tap into a port is even, so the ports remain identical at every tick.
* Gain 1 opens a path carrying a unit impulse through odd shifts to the even return tap. This stresses discovery in the presence of cross-register effects. Acceptance and refusal are both recorded.

## Independent reference

In generating coordinates every linear row modulo two is strictly lower triangular, with ports first. The checker verifies the basis inverse, the port identities and this condition after changing each submitted physical matrix back. Suppose two starting payloads agree modulo 2^j. After i row completions their first i coordinates agree modulo 2^(j+1), capped at the width. Indeed every odd coefficient for these coordinates in the next step comes from an earlier coordinate. All even terms already preserve the extra bit. Common translations cancel. The port operations preserve congruence at every power of two through sixteen and leave private stages alone. Four passes of width w thus erase all payload dependence in 4w completions.

The short reference starts at entry. The long reference skips whole controller laps arithmetically, retaining at least 4w full laps and the partial final lap. Quotient differences count deliveries during the skipped prefix. The remaining calculation uses the physical matrices, individual row completions and ordered deliveries. Two distinct suffix starts, all zero and all fifteen, must agree. All timestamps, counter offsets and deadline quotients use integer arithmetic.

## Deadlines and score

The short deadline lands exactly at a sampling row. The first register begins that sample odd because its preceding row has even linear coefficients and odd translation, and its wires are idle on that preceding pulse. Relative to gain 0, gain 8 therefore changes the first private stage of the next register by eight. Its old value contributes an even multiple of an eight-divisible difference. The invertible scramble preserves at least one physical private difference. Check this witness at the short deadline and port equality at both deadlines.

The long lap count starts at ten to the power 80, 93, 106, 119, 132 or 145 plus a draw below 65,536. Advance to a lap count whose last full lap delivered to a designated register at the first completion. Add an offset cycling through zero, one completion and one tick before the next lap.

Each of 18 declarations earns one checked case when the short native state and both deadlines of the original and certificate-replayed feedback runners match the reference in every field, including null hit. Require an actual feedback route, guard matches and intact entries. Record the coordinate count among checked cases from the reported local type. Both counts use 18 as the denominator when expressed as shares. A refusal must have a null proof. Retain its reason and reference digests and give it zero credit. An incorrect answer, exception or invariant violation fails the run. The ledger records physical input and state digests using SHA-256 over JSON with big integers encoded as decimal strings ending in n. Its digest includes refusals. Timings are outside this score.

For an external cross-check, require `./transfer/check.js` and call `panel(i,profiles[i],seed)` for index i from 0 through 5. Each case c supplies `spec`, `start`, `near` and `far`. Compare the full state against `reference(c,c.near)` and `reference(c,c.far)`. The optional third argument selects the suffix fill. The routine uses direct completion stepping through a million ticks and applies the suffix rule at longer horizons. This calculation assumes the generated controller cycle, start and wire conventions.
