# Fresh weighted execution study

Freeze this protocol, [study.py](study.py), [run.js](run.js), the Makefile, the compiler and all executable dependencies before sampling 32 fresh local bytes. Publish those bytes as 64 hexadecimal digits in SEED. Development uses the all-zero seed. The generator families are public. This draw tests unseen instances from known distributions. Seed selection has no independent custody or externally verified timestamp. Retain failures. Correctness gates use deterministic answers and work accounting. Timing has no acceptance threshold.

The Python process sends descriptors, initial states, requests, interior cuts and preflight flags to Node. All expected answers stay in Python. Reuse the [Projection lab](../../projection/lab/draw.py) helpers, the [synchronous routing oracle](../../dispatch/lab/campaign.py) and its [scalar Python machine](../../../reference/ID4-3G/verify/id4.py). These check post-instruction watches, payloads from one shared snapshot, the last SET in declaration order, all XORs, all additions modulo 16, one count per firing wire and the full vector of public masks. Check every architectural bit and every counter in declaration order.

## Two independent arithmetic models

Generate 20 delayed-history programs and 12 digit cascades. Vary start PC, padding, branch displacements, physically disjoint RAM addresses, direction and input state. The ROM repeats a rotated tile of width W equal to 16 or 32 bytes. Each traversal advances PC by W modulo 256. Both families have private self assignments. Require distinct round costs in the first 256 history or 512 cascade traversals.

### Delayed history

Let x be the initial head digit, b the odd operand in R1 and s the direction, +1 or −1. At boundary n the head equals H(n) = (x + sbn) mod 16. Each traversal moves digits from high to low index in the copy loop, preserving the previous value at each source. Digit j after n traversals equals H(n − j) when n ≥ j. Earlier in the transient it equals initial digit j − n. The final store copies the head into a separate sink. A second watch tests equality with a sampled pulse value. Its payload vanishes modulo 16. Its firing count equals the number of pulse values among H(1) through H(n). Odd b gives one occurrence per block of sixteen, with at most fifteen remaining comparisons. The final update determines R0 and the arithmetic flags. Boundary zero preserves the complete initial state.

For addition, carry fires A(n) = floor((x + bn)/16) times. Each wrap removes 16 from the unbounded sum. For subtraction the carry flag indicates absence of borrow. Reflect the head through 15 to obtain A(n) = n − floor((15 − x + bn)/16). A zero branch reads the updated head on half the programs. The others test the oldest digit just before shifting. For depth d, that sequence starts with initial digits d down to 1, followed by H(0), H(1) and subsequent heads. Count the first n zero observations Z(n) directly from the transient and the sixteen-term blocks. A carry skips g instructions and a zero skips h, in disjoint parts of the path. Thus

    C(n) = Wn − g A(n) − h Z(n).

### Carry and borrow

Pack k logical digits in radix 16 with digit zero least significant. After n updates the packed value is (x + sn) mod 16^k. Define v = x for increment and v = 16^k − 1 − x for decrement. A carry or borrow into position j occurs whenever the lower j transformed digits cross their modulus. Hence the number of updates at j is

    T_j(n) = floor((n + (v mod 16^j)) / 16^j).

This includes T_0(n) = n. Each update writes a private mirror. Untouched mirrors retain their initial values. The highest j with T_j(n) > T_j(n − 1) supplies the last R0 result and flags for n positive. A skipped update leaves the branch flag intact. At stage j ≥ 1 the untaken update skips g_j bytes. The increment path skips one additional jump on each taken update. The total is

    C(n) = Wn − sum over j ≥ 1 of [g_j (n − T_j(n)) + I(s = +1) T_j(n)].

Widths range from two to four digits. Start one program of each width and direction within eight updates of complete rollover. Require every carry depth to appear among the sampled costs on those six programs.

### Inverting the budget

C(0) = 0 and every traversal has positive cost. Binary search with unbounded Python integers for C(n) ≤ t < C(n+1), reconstruct the boundary and use the scalar oracle for the residual t − C(n) clocks. Check each small clock request through 65,536 against a second scalar run from the original state. For every history and two-digit cascade also verify inversion by quotient and remainder after the history transient. The successive costs repeat with a period of 16 or 256 by the formulas above. Check all offsets of a complete period and the elapsed sum for a second period from each offset.

Use these 24 programs for the distant queries. Require folded work during a scalar-checked preflight near 32,768 clocks before each program's long requests. Probe clocks around 2^32, a random exact boundary C(m) with 2^39 ≤ m < 2^39 + 4096, and the final two legal budgets through 2^48. Request rounds directly at m and 2^40. Require positive weighted work on each analytical program and positive weighted work plus folding on every distant forced request. Compare completed rounds, partial clocks and cut flags to the arithmetic inversion on each weighted clock query. A guarded cache reuse counts as weighted work. Count calls with new compiled steps separately.

## Scalar campaigns

Generate eight boards in each of six families with two or three asynchronously progressing devices. Exercise simultaneous assignments interleaved with XOR and ADD, feedback into future arithmetic, real backwards branches, tied publications including bit 63, absolute PC predicates and payloads, and 256-clock return barriers. Vary caller state between requests on a shared plan. Require observed wraparound, tied high bits, simultaneous publications, public stops at a deadline, private-only transfers, mixed operations, conflicting assignments, PC payloads and multiple matching trigger bits on a single transfer.

For each round probe follow positive returns of device zero to its starting PC modulo the ROM's shortest repeated byte tile. In these boards an observed PC uses the full 256 addresses. Use one-clock scalar calls and confirm the entire answer again in a continuous scalar run to the observed deadline. A public hit ends the query after all transfers of that clock. A return on clock 256 completes the round. An unfinished round at clock 256 records one cut and 256 partial clocks, including on simultaneous publication. A prior public stop records its true partial duration.

## Cross-checks

Run forced weighted and automatic policies on all 80 boards. Verify descriptor snapshots by damaging caller data after compilation. Check untouched state inputs and retained results across subsequent calls. For every clock request of at least two, compose two calls at an interior cut and stop on the earliest hit. For every direct round measurement run again to its reported elapsed clock and require identical state, counts and masks. Check round lengths between one and 256 clocks, skipped rounds bounded by completed rounds, nonnegative integer work, folded clocks bounded by elapsed device clocks, and full charges with equality absent replay.

On each final round query and policy demand rejection of damaged state fields, elapsed time, missing work, high hit bit, completed rounds, partial length, cut count and a count moved to another wire where possible. Retain input and oracle digests, coverage, forced work totals and supporting arithmetic parameters. Exclude adaptive timing observations from the replay record.

Separately replay all archived Projection boards under forced weighted execution. Require both prior input and prior answer digests before reporting per-family coverage. This second sample measures compatibility on previously seen cases.
