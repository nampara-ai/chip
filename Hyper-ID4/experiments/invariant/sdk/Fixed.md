# Fixed Observer checks

Run `node tests/observer.js` with Node 24 and the native worker built. The [test](../tests/observer.js) uses fixed declarations and the public compiler API. It prints one summary line after every assertion passes.

## Transient clocks

The receiver starts one tick into a three-tick row. Its recurring rows take three and five ticks. One source enters its cycle at tick 23, another finishes emitting at tick 26 and a fourth machine stays silent throughout. The receiver enters its cycle at tick 2. Six selected contributions to the persistent digit arrive after tick 2 during source transients. The compiler must account for these once. Five recurring progressions remain. All phase and pulse arithmetic includes the entering counts.

The first receiver pulse triggers a tied ADD, XOR and SET. The XOR and SET share a digit. The complete batch ends with six on that digit. Reversing declaration order gives one. A watch must include the batch. Four runners cover direct feedback, feedback after a probe, and verification of each certificate. The suite checks every tick through 90, larger deadlines near selector boundaries and watches on all machines. It compares states and hits with native execution, including edits that preserve the guard and four edits requiring a fresh law.

Nine proof mutations run against both certificate types. They change the projection, lap, counts of transient and recurring streams, dimensions, retained suffix, clock lead, entry phase and program. For each of steps, work, space and tape, the measured grant must suffice and a reduction of one unit must yield a refusal. The suite checks that verification also fails under each reduced grant.

## Wide deadlines and reuse

The second receiver completes a row every tick. Its simultaneous affine update over the integers modulo 16 is

\[
(x,z)\longmapsto(3x+1,x+2z+7).
\]

Four sparse self wires first coincide at tick 11. Two ADD commands target x. An XOR followed by a SET targets z. The [reference](../tests/observer.js) computes x four ticks before the deadline using the entering term and the separate bias and ADD contributions. An increment b at time u contributes \(3^{t-u}b\) at time t. Each arithmetic progression splits into four residue classes with constant weights since \(3^4=1\pmod{16}\). Integer division counts the terms in each class. Starting with the correct x and arbitrary z gives exact z after four steps. Each row raises the power of two dividing a z difference by one, XOR preserves all matching low bits and SET erases the difference. The reference executes the last four ticks with ordered writes. Short deadlines start with the supplied z.

Queries cover \(10^{18}\), the two sides of a large joint batch, its exact deadline, a 4096-bit duration and the maximum absolute time. A one-tick native watch from the computed predecessor checks the entire large tie. A one-slot session must reuse the law after a payload edit and a full selector period of pulse changes. One additional pulse forces a rebuild and eviction. Reentering the original phase then requires another proposal. Separate assertions check the default automatic runner.

Four negative cases expose the persistent digit to XOR or SET, introduce a return from the SET digit to x, or make the SET digit survive under the free lap. Each must decline within the test grant and still execute a bounded fallback correctly. A final declaration uses negative zero as the successor and SET value, with negative zero also in the entering controller, age and payload. Strict comparisons check native zero normalization at entry, on delivery and at a large repeated tie.

The native counter covers direct feedback comparisons with unskipped native answers. The wide counter covers comparisons with the scalar reference. Additional watch, fallback, reversal and reference checks run outside these counters.
