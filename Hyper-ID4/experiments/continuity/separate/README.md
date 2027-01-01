# Running the supplied eight-deep volatile loop

[Current results after the precision fix](../precision/README.md) · The measurements below describe the first freeze.

[Unchanged C](nested.c) · [Translation, counts and native probes](Lowering.md) · [Host](host.json) · [Guest JIT](measurements.json) · [Exact queries](evaluation.json) · [First arrival](arrival.json)

The innermost body runs 6 × 15 × 16⁶ = 1,509,949,440 times. Across all levels there are 100,663,297 initializations and 1,711,276,033 condition evaluations. Each failed condition still decrements its unsigned byte from zero to 255. The 155-byte guest program first enters the terminal self-jump at clock **14,998,831,097**. PC is 20, packed registers are 31, flags are 4 and every RAM digit is 15.

## Measurements

AMD EPYC 9V74, logical CPU 7. The host executable and guest engine used GCC 14.2.0. The JavaScript engine used Node 24.24.0. The first two rows run different instruction sets. The last two answer a specified clock from reset with the guest image in memory.

| Work | Median wall time | Sample |
| --- | ---: | --- |
| Unchanged C executable on x86-64 | 1.383804212 s | Five launches including process startup, exit zero and empty output |
| ID4 v3.8 JIT, skipping disabled | 7.400389311 s | Three warm runs after a separate cold run |
| Continuity automatic, new plan | 12.543086 ms | Seventeen plan constructions and first queries |
| Continuity automatic, same plan | 35.383 µs | Seventeen immediate second queries |

The guest JIT executed all 14,998,831,097 clocks. Requesting the v3.8 exact mode also used JIT execution throughout. The ratio of JIT to host medians is 5.35. The runs were separate and use different startup boundaries. The C program exposes no final counters to its caller. The guest validation uses instruction and arithmetic checks described in [Lowering](Lowering.md).

The [query timer](evaluate.js) excludes process startup, module loading, translation, computing the requested deadline and answer checks. The first fresh query took 68.618 ms. New plan times ranged from 4.662 to 68.618 ms. Repeat times ranged from 18.568 µs to 10.345 ms. Each fresh plan executed 2,694 individual ticks and applied 1,499 guarded segments covering 14,998,828,403 ticks. Its next query used 17 individual ticks and six applications. These counts describe a logical execution. Host work includes constructing, checking and composing rules. A caller requiring every intermediate volatile transaction has a different observation contract.

## Separate checks

The supplied example motivated the [guarded segment engine](../web/segments.js). It was available during development. The [post-freeze challenge](../segments/Protocol.md) uses other programs. The evaluator sees the actual instruction bytes and starting state. No nesting depth, bound, exit PC or iteration count enters the rule generator.

The [checkpoint test](evaluate.js) uses the arithmetic costs of child invocations plus individual instruction steps. It checks 541 requested states including the final transition, 96 resumed executions, 16 edited initial digits and four additional short direct comparisons. The JIT records include the final two preterminal clocks and the following clock.

A supplemental [arrival check](arrival.js) added after the freeze asks a distinct question. Starting from the bytes and zero state alone, it finds the first unconditional zero-offset jump. For a quiet ID4 this predicate stays true forever once reached. Exponential search followed by integer bisection locates the first such tick, bounded by the unsigned 64-bit maximum. A separate single-step interpreter checks the predecessor and stationary successor. The test reads the calculated answer and JIT states after finishing its search. It found the same deadline in 70 queries with the native fallback disabled. This search shares the frozen engine with the timed test and has its own scope and cost.

From the Continuity directory, `make separate-check` regenerates the guest bytes, rechecks recorded timing arithmetic and executes the checkpoint tests. Then `node separate/arrival.js | cmp - separate/arrival.json` checks the supplemental search. The [source translator](lower.py) supports the specified loop syntax with up to eight byte variables. General C compilation, arbitrary bodies, external writers, interrupt-driven I/O and volatile bus traces are outside its contract.
