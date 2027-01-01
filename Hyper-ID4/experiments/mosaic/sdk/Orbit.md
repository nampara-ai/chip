# Machine recurrence control

Orbit adds bounded Brent cycle detection to the [C++ event control](Control.md). Each query begins at reset with an empty search history. The control accepts graphs containing one to eight machines, up to 4096 wires and a deadline from 0 through 1,000,000 ticks. Feedback, self-wires, silent rows and multiple selectors from the same source are allowed.

## Invocation

From the Mosaic directory with GCC, run

```sh
mkdir -p ../../build/mosaic
g++ -O3 -march=native -std=c++17 -Wall -Wextra -Werror lab/orbit.cpp -o ../../build/mosaic/orbit
printf '1 0 1000000 M 1 1 0 1 1 1 1\n' | ../../build/mosaic/orbit
```

Use the event control's whitespace [protocol](Control.md#protocol). On success standard output contains nine raw nanosecond samples and the complete endpoint fields in the same order. Standard error contains a single decimal integer giving the number of ticks skipped by recurrence in each run. A zero records a run with no jump. An error exits with nonzero status and a diagnostic.

In this example every tick increments the digit modulo sixteen. The first successful search window compares the checkpoint at tick 15 to tick 31. The control jumps 999,968 ticks and executes the remaining tick. The endpoint fields are `0 0 1000000 1000000 0`.

## Algorithm

The source includes the event control with its entry point renamed. Both use the same parser, row arithmetic, action interpreter and output layout. Orbit constructs one global calendar with one candidate bit per wire in declaration order. It processes all machines due at the earliest deadline, then applies each qualifying wire once. A checkpoint always refers to reset or a state after all deliveries. There are no pending actions at that point.

The search keeps one checkpoint. Starting at reset, it compares the next 1, 2, 4, 8 and successively doubled numbers of event boundaries against the checkpoint for that window. Each failed window ends by moving the checkpoint to the current state. The search stops after a match or 8191 comparisons, enough for a final window of 4096 comparisons. Remaining events run through the same calendar. Workspace for a checkpoint consists of one timestamp, eight fixed machine snapshots and up to 4096 delivery counters. The size stays fixed as the deadline grows.

At each comparison the two states must agree on every machine's row, age and all payload digits. These determine the next relative transition time and the effect of its matrix. They must also agree on every outgoing selector phase. A selector accepts pulse number p when (p + phase) mod every equals zero. Its phase constant is static. The dynamic condition for two checkpoints is equality of the source pulse counts modulo every. Equality for all selectors on that source is equivalent to equality modulo the least common multiple of their divisors. The parser precomputes that modulus per machine. A source emits at most once per tick. Any modulus above the deadline thus requires exact equality of the two counts and can be represented by deadline + 1. Each intermediate product fits a signed 64-bit integer.

Suppose the match spans h positive ticks. The next relative due times, row results, selector decisions and wire actions agree. Induction through the next h ticks repeats the same sequence of event boundaries and returns to the same tested state. Rounds, pulse totals and wire counts therefore gain the same increments in every copy. The engine adds as many whole copies as fit, translates the absolute entry and due timestamps by the skipped duration and scales the measured increments for all counters. The payload stays at the matched value. The final partial copy executes event by event. Absence of a match within the budget gives an ordinary event scan through the deadline.

## Measurement

Graph validation and calendar wiring occur once. Each run starts with a fresh initial state. The timed call includes the initial checkpoint, the whole search, all remaining event processing and final age materialization. One warmup precedes the nine measurements. Every result and skipped-tick count must match the warmup. Only the fixed graph and initial state survive as inputs to the next call. Compare every endpoint with a separate evaluator when reporting results.

A match requires equality over the entire machine graph. Long joint periods and long transients can exhaust the search budget. The implementation evaluates scalar rows at actual event times and uses observed recurrence as its sole way to skip those events.
