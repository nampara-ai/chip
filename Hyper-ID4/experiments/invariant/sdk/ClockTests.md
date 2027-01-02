# Cross-clock trajectory checks

Run `node lab/clocks.js 00000000000000000000000000000000` from Invariant with Node 24 and the native worker built. The all-zero key is for development. The CLI requires one seed of 32 lowercase hexadecimal digits, prints one deterministic JSON record and exits with status 1 if any graph loses credit.

## Generated networks

The [generator and checker](../lab/clocks.js) use the public compiler interface. Each graph takes little-endian unsigned 32-bit words from successive SHA-256 digests of `invariant/clocks/seed/index/block`, reduced modulo the requested range. Both decimal indices start at zero. Shuffles use descending Fisher-Yates.

The 20 graphs rotate through five sets of pairwise coprime controller periods. Their products give the sample span S.

| Periods in ticks | S |
| --- | ---: |
| 4, 5, 7, 9 | 1260 |
| 5, 7, 8, 9 | 2520 |
| 4, 5, 7, 11 | 1540 |
| 5, 7, 8, 11 | 3080 |
| 4, 5, 9, 11 | 1980 |

Assign the periods in shuffled order, swapping the first two if needed to give machine 1 an odd period. Each controller traverses three to five rows in a shuffled cycle, with positive delays summing to its assigned period. The first row in traversal order lasts at least two ticks. Machines 0, 1 and 2 emit on their first rows and stay silent on their last rows. Machine 1 emits on the second row as well, giving exactly two pulses per cycle. Machines 0 and 2 independently draw intermediate emission flags. Machine 3 stays silent throughout.

Machines 0 and 1 each receive three wires, one from every emitting source, including themselves. Each gets a permutation of ADD, XOR and SET acting on separate blocks of widths 1, 2 and 3 in shuffled order. Each wire writes a random digit of its block. Machines 2 and 3 have one autonomous block of width 2 and 3 respectively. A permutation interleaves all digits within each machine. Each wire independently selects a divisor d from 2 through 11 dividing S divided by its source period, and a phase from 0 through d−1. Machine 1 uses odd divisors. Its two pulse gaps sum to an odd period and thus differ. Selecting every odd number of pulses preserves the alternating gaps. The wire list has random declaration order.

Each row has dense coefficients within every block, zeros between blocks and a random bias digit per output. For each block at each row entry, choose a permutation assigning physical digits to positions. Give each coefficient connecting equal positions from current to successor entry an odd value. Give all remaining coefficients within the block a positive even value. In width two, one randomly selected row per block also uses a positive even coefficient at matching position zero. This construction includes singular maps and allows parity dependencies to change physical digits at successive rows.

The aligned start enters every first row one tick before it ends. The source pulse totals make all three wires into machine 0 fire on tick 1. The shifted start enters each last row at age zero and increases each pulse total by one. Both carry independently drawn payloads, round offsets, wire counts, time and guest counters. These are arbitrary legal snapshots. Each graph gets one detached proof replay shared across both starts.

## Whole-network oracle

The interpreter increments ages one tick at a time. Each completing row applies its declared rectangular matrix modulo 16 to the old augmented payload, enters its successor at age zero and records its counters and pulse. After all rows complete, each eligible wire acts in declaration order if its updated source pulse total plus phase is divisible by its divisor. A watch stops after this entire tick with the absolute hit time and empty lanes. Guest counters stay fixed.

The reference saves full states at ticks 0, S, 2S through 20S. At 4S and 20S it requires equality of every controller, age, payload digit and outgoing pulse residue. These fields determine the next tick and all counter increments. Hence the observed difference in additive counters over the 16 spans repeats exactly. For a request of (4 + 16k + j)S + r ticks with 0 ≤ j < 16 and 0 ≤ r < S, start from sample 4 + j, add k times the measured differences and interpret r ticks literally. Earlier requests run literally. A separate native comparison at 41S + 101 tests two skipped returns and a nonempty final interval for each start.

The generator guarantees this return. Every controller completes whole cycles per span, and every source emits a multiple of each outgoing divisor. Thus the schedule of rows and writes repeats. Fix one bit level of the payload. Given the lower bits, the output bit of an affine row equals the binary linear map on the input bits at this level plus a term determined by lower bits and biases. In the chosen permutations, that linear map copies each position to itself or erases it. ADD and XOR retain the input bit with a possible flip determined by the constant and lower bits. SET erases it. After a span each block returns to its entering permutation. Each bit therefore either keeps its own previous value with a possible flip or receives a value independent of all input bits at this level. The choice of retention or erasure is fixed by the schedule.

If the lower bits repeat after a transient of h spans with period dividing p spans, the sequence of flips and replacement values does too. A retained bit repeats after 2p spans because two copies of the same flips cancel. An erased bit repeats with period dividing p after one further span. Starting with h = 0 and p = 1 for the empty lower levels, four applications give transient at most four and period dividing sixteen. The interpreter checks the actual return on every start.

The module exports `generate(seed,index)` and `oracle(g,t)`. The latter gives the full unwatched state and null hit at relative BigInt duration t from `g.start`. Replacing the start is supported. A cached evaluator is reused only after deep comparison of the specification, span and start to a detached snapshot.

## Requests and scoring

Every start has 20 requests in this order.

1. Seven unwatched deadlines of 0, 1, 2, S−1, S, S+1 and 4S+7.
2. For each emitting machine in index order, watches ending one tick before, at and one tick after its first future pulse. A silent watch on machine 3 ends at S+3.
3. One unwatched request of 10¹⁸ ticks.
4. One unwatched deadline G and a silent watch ending at G+1. For exponents 2047, 2303, 3071 and 4094 in rotation, take the largest multiple of S below two to that power and add 1 through 256 spans to obtain G. At the aligned origin the last watched tick completes every first row and all three deliveries into machine 0.

The 680 bounded requests require native agreement with literal execution. The 40 long and 80 giant requests require a successful return and native lift check at their start. Each execution credit requires strict deep equality of the complete state and hit, unchanged input and watch, and route `trajectory` from the verified law.

Each graph also has three separate admission controls. One adds a coefficient between two input digits in a single row. One extends the driven width-three block by a bidirectionally coupled digit. One changes a command to goto. All 60 require an explicit refusal. The 40 proof controls change one induced row coefficient or replay the original proof on a declaration with one selector phase incremented modulo its divisor. Each must raise the trajectory mismatch RangeError.

The denominators include all refusals and failures. A complete graph requires successful admission and replay, all 40 endpoint credits, both lift checks and all five controls. The JSON identifies refusals and stage failures. Numeric stages name the zero-based start and request. Each case hashes its declaration, starts, request lists, control declarations and lift duration together. The answer digest covers the reference lift sample followed by the 20 reference answers for each start in order. Digests use SHA-256 on compact JSON in construction order with BigInts encoded as decimal strings ending in n. The two panel digests hash the respective ordered arrays of hexadecimal case digests.
