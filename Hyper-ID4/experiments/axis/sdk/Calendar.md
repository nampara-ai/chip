# Exact ordered composition of two periodic streams

[Calendar](../web/calendar.js) handles an isolated machine with a repeated single-tick affine row H and two periodic streams A and B. It also applies to a reduced block with the same properties. Each stream comes from one emission per pure source period and a phase-adjusted pulse divisor. Its first arrival follows from the first positive qualifying ordinal. Its spacing is source period times divisor. Order the streams so a ≤ b are their spacings, retaining their original wire indices. Commands may fail to commute. The entire construction operates on functions of the payload, including singular and nonlinear functions.

For small width w tabulate full maps on N=16ʷ states. Store the identity and successive powers of H until a table repeats. Equality of two tables remains true after any common right composition. Thus Hⁿ has an exact preperiod μ and repeat length p. Table composition executes the earlier table first. Repeated squaring works by associativity. Every evaluation uses integer clocks. Domain, visit, run and arithmetic limits can abort the construction.

## From a tick tape to runs

Let u be the first A arrival and v the first B arrival. The initial interval through u contains at most one B. Compute its exact table by splitting H powers around B. At a coincident endpoint execute A and B in declaration order. The next B occurs at u+1+z with z=(v−u−1) mod b in [0,b). Thus floor(z/a) full A intervals pass before the first interval containing a B. Apply those intervals, including their A commands. The resulting clock is the head.

Every subsequent cell has a ticks followed by A at the end of its last tick. In a cell containing B, let r be its zero-based offset, so the command is just after the (r+1)st H. Each such cell starts a block containing that cell and all following B-free cells up to the next occupied cell. Integer division of r+b gives

    block length in cells = floor((r+b)/a),
    next offset = (r+b) mod a.

Within the first cell execute H^(r+1), B, H^(a−1−r), A, exchanging the last two commands when r=a−1 and A is declared first. Append the power for the remaining empty cells. This preserves intermediate states when a query stops partway through the block. With g=gcd(a,b), the offsets repeat after a/g blocks. Summing the quotient identity over this orbit telescopes the offsets, giving b/g cells or ab/g ticks. The compiler asserts both totals.

## Finite representation

Choose the representative h of b mod a of smallest absolute value, with the positive direction on a tie. Along an interval without wrap r progresses by h. Split at 0, a, the quotient change a−(b mod a), the tie point a−1, and the boundaries μ and a−μ. In the middle both H exponents have reached the periodic portion and the tie condition and block size stay fixed. Offsets p/gcd(p,|h|) positions apart have both exponents equal modulo p. Their complete block tables therefore agree. Store the prefix products of at most that many blocks in each run. The end strips with a short exponent use individual blocks. For h=0 there is one offset in the orbit.

The prefix of k complete blocks in a run is a power of the repeated word followed by a stored prefix. Divide the requested duration after the head by the full period. Apply that power, walk the remaining complete runs and divide once inside the final run by its block length. Finish with the incomplete cell sequence, including B exactly when its tick has elapsed. Before the head, use the initial partial interval and any remaining complete and partial empty cells directly. Induction on these chronological concatenations proves equality for all deadlines.

For nonzero h the residues traverse at most 1+|h|/g monotone stretches. Each stretch has a constant number of boundaries. The total number of boundary-strip offsets is bounded by 2μ+2 over a full orbit since each residue occurs at most once. Thus stored block samples grow at most on the order of (1+|h|/g)p/gcd(p,|h|) + μ + 1. Each map still costs N entries. The code charges for preperiod discovery, prefix construction and storage including these samples. Integer sizes, table setup, JS object overhead and per-query powers contribute additional physical cost. Large width or relatively large modular steps can exhaust the caps.

## Transients and evidence

All operations in a joint period are published machine instructions. On each bit plane, conditional on the lower bits, the linear action modulo two of the joint period is fixed. An XOR contributes identity, SET zeros the destination row, and ADD changes the offset. The [rank argument](../../lattice/sdk/Split.md) bounds each next transient by w additional joint periods after the lower planes have become periodic. The compiler conservatively reports head plus 4w periods. The period used to encode the instruction word can differ from the eventual payload period.

[Small tests](../tests/calendar.js) compare every ordered pair of spacings 1 through 19 in six configurations. They include transient row powers, coincident commands, both declaration orders, equal spacings, noncoprime spacings and truncated prefixes. The [legacy oracle](../lab/legacy.js) enumerates every delivery in one joint period, directly advances scalar affine gaps by composition, saves requested prefixes, then independently powers the 16-entry period map. Its first arrival calculation, absolute event merge and exponentiation use no compiler functions. This also exercises all entry digit values on the eight large pairs that exhausted the parent. The inherited inputs are development data.
