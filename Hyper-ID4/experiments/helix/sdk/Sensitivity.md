# Sensitivity to implementation faults

The [audit](../tests/sensitivity.py) checks whether the executable development tests detect selected errors inside the implementation. Run `python3 -B tests/sensitivity.py` after building the native dependencies. The single output line contains the unmodified control summaries, the number of faults detected and an ordered list of module, fault, suite and diagnostic. It records no timing data.

## Method

The script copies the Helix web and tests directories into a temporary experiment directory. Links to the Mosaic and Strata sources resolve their original dependencies and native build. Each unmodified suite must succeed first. For a perturbation the script requires exactly one source location, changes one expression or statement and executes the designated suite in a new Node process. It restores the original contents after that run. Every case starts from the clean source. The final unmodified summaries must match the original controls.

An expected detection requires Node's normal exception exit status, a stack entry from the designated test and either an assertion failure or a recognized semantic diagnostic. A successful mutant, unexpected exception, syntax error, timeout or missing source location fails the audit. [Anchor](../tests/anchor.js), [fiber](../tests/fiber.js) and [selector](../tests/selector.js) use deterministic inputs. The audit concerns these specific errors and paths. A common error in two implementations can survive a comparison.

| Module | Perturbations |
| --- | --- |
| Anchor | Reduce the transient coefficient, keep the old origin, invert wire qualification, bypass certificate comparison |
| Clock | Advance a selector phase twice per pulse |
| Feedback | Add an extra lap of row charges, drop pulse increments, bypass proof comparison, stop one tick after a watched event |
| Fiber | Shift the reduced exponent, omit the linear correction in the cycle translation, lose incoming high digits, force a zero stabilization bound |
| Policy | Retry a known declined build, drop a watch on a cached route, allow an extra profile |

## The initial missed fault

The first development pass detected fifteen of sixteen changes. The double phase increment survived the original fiber suite. Its active selectors started at zero residue with divisors one and three. Since multiplication by two permutes residues modulo three while fixing zero, these tests saw exactly the same qualifying pulses under both updates. The separate selector suite caught this fault on an even divisor.

The revised fiber suite tests all eight phases of a divisor-eight wire from an initial source pulse total of thirteen. With h the phase and t elapsed ticks, each tick emits a pulse. The expected wire count is the integer quotient of t + ((13+h) mod 8) by 8. The payload advances by one per tick and by five per delivery, reduced modulo sixteen. For every phase the suite checks five deadlines around the first delivery and later cycles against these formulas and literal execution. The mutation remains assigned to this same fiber suite.

The revised development pass detected all sixteen changes. Fourteen triggered test assertions. The inverted anchor selector failed the residue validation. Doubling clock phases failed the wire-order validation. Those two checks run inside the engine and prevent publishing a result for inconsistent evidence.
