# Decision graph integrity probe

[Laboratory source](structural.c) · [Compiler](events.c)

This white-box probe came from a separate review of compaction and query execution. Keep its results separate from the blind ROM campaign. From `Hyper-ID4/experiments/events`, build it as one translation unit so it can inspect the compiler's private graph.

```sh
mkdir -p ../../build
gcc -std=c17 -O2 -Wall -Wextra -Wpedantic -Werror structural.c -o ../../build/event_structural
../../build/event_structural
```

A fixed seed drives 1,400 draws of short programs with an optional setup, a one-to-eight instruction body, a return jump and up to four masked watches. Branches can leave the intended body. Node budgets range from 80 to 1,379 and from 1,537 to 15,536. These draws deliberately include irregular capacities and small budgets to exercise the builder's limits. Duplicate images are possible. For each plan, 48 queries mix loop entries with arbitrary program counters, random state with guard-matching registers and short action limits with full execution. Printed counts describe this run.

For every retained level the probe validates root bounds, constant and variable clock masks and the exact set of output bits that require reconstruction. It independently marks all roots and walks allocated nodes backwards. Every nonterminal must be reachable, test a valid input, have distinct earlier children and respect strict variable order on both edges. This verifies the graph structure after compaction. It checks the published graph, leaving intermediate scratch storage outside the inspection.

The comparison follows every returned instruction through `id4_step`, using the original ROM and its own predicate evaluation over the original watches. It rejects an earlier hit, a wrong tie mask, any state mismatch, inconsistent accounting or an early stop without an exhausted allowance. A bounded query certifies its returned prefix. The scalar path shares the processor's instruction model. The comparison specifically tests graph compilation, query execution and event timing.

The output counts compiled plans, compiled plans with fewer than ten levels, retained nonterminals across all plans, calls, calls ending in hits, calls with any certified work, scalar reference instructions and query actions. Each accepted block or single scalar instruction costs one query action. These counts measure coverage and work. They impose no wall-time threshold.
