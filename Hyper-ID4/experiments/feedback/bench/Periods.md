# Whole-period accounting for the grouped fixtures

This is a post-freeze supplement for the four uninterrupted grouped programs in [the timing protocol](Protocol.md). It uses the original deterministic fixtures. The [test](periods.js) obtains a local period and outgoing carry count by following the reference transition of each pair or triple until its first repeated local state. The subsequent derivation uses arithmetic on whole periods. The [record](periods.json) contains all sixteen store counters per program.

## Least period

Let the joint lower state repeat after P visits and send E events over that interval. Any steady joint return after including the next block must first restore that lower state, so it takes a multiple m of P. For the next block with local period L, a joint return requires L to divide mE. For these fixtures E and L are coprime at every step. Consequently m = L is the smallest multiplier. If the local block sends F events per cycle, the new full interval sends EF events. Start with P = E = 1 and repeat.

| Program | Pair cycle length and carries | Triple cycle length and carries | Least RAM period in rounds | Clocks per period |
| --- | --- | --- | ---: | ---: |
| gain | 192 and 25 | | 1,846,757,322,198,614,016 | 19,208,486,096,596,699,376 |
| toggle | 128 and 91 | | 72,057,594,037,927,936 | 2,986,226,609,199,487,664 |
| copy | 27 and 7 | | 282,429,536,481 | 3,968,048,227,303 |
| triple | 192 and 25 | 3,776 and 125 | 3,720,232,776,952,184,832 | 35,311,810,774,158,723,312 |

## Wire totals and clocks

A block receiving n visits makes n/L complete cycles. Its final digit emits nF/L carries. For the terminal block the same arithmetic defines a hypothetical carry count at its last addition, even though there is no successor. The first digit may receive backward writes. Every other digit advances by the local XOR and addition at every activation. Directly enumerating this latter map establishes a sixteen-cycle with exactly k unsigned carries for step k. Thus each inner digit has exactly sixteen activations for every k outgoing carries over a period. Recover activations of inner digits from the last carry count backward up to the second digit. The first digit receives n activations by definition.

Every activation of digit zero charges six clocks, and every other activation charges seven including its share of the return ladder. Each activation emits one store. The copy program's terminal activation in a pair also stores into that pair's first digit. Its extra store is already inside the instruction charge. Multiplying and adding these local counts gives the period costs and all wire totals.

## Entry and endpoint checks

The grouped reference walks forward to the first boundary where every reached block has consumed its local transient. At least one round is necessary for the full state. The input R0 value is absent from initial RAM, and the final active digit leaves its result in R0 and in RAM on every traversal. For copy, the last block reaches its local cycle on round 6,326. Earlier boundaries still have at least one transient block. For the other three boards all blocks start on their cycles.

The frozen dense CPU checks the candidate boundary directly. The supplemental test checks full closure there and requires the compiler to report that exact prefix. It asks for one period and then 10¹⁰⁰ + 3 periods from the steady boundary, including the prefix in each budget. Every request starts from the initial state. It compares the direct return answer and each of the next 112 clock positions, offsets zero through 111 inclusive, to a dense suffix from the steady boundary with the arithmetic wire totals added. Together these checks produce 904 replies. They share local fixture semantics and the original scalar CPU with the other checks.

Run `node periods.js | cmp periods.json -` in this directory for a byte-for-byte replay.
