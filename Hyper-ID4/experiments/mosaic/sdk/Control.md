# Conventional event-driven control

The C++17 control measures end-state evaluation from reset for the same timed machines, sorter cells and wires as Mosaic. It implements the host equations directly. The comparison covers each final machine and cell field and the delivery count on each wire. Guest instruction totals, external edits, history and stopping on a watch fall outside this timing contract.

## Run one case

From the Mosaic directory on Linux with GCC, run

```sh
mkdir -p ../../build/mosaic
g++ -O3 -march=native -std=c++17 -Wall -Wextra -Werror lab/control.cpp -o ../../build/mosaic/control
printf '2 1 6\nM 1 1 0 2 1 1 1\nC 3 0 1 10 0 2\n0 pulse 1 deliver 0 0 1 0\n' | ../../build/mosaic/control
```

The machine adds one every two ticks and sends one item to the cell. Services occur on ticks 3 and 6. At tick 6 the cell serves its queued item before accepting the third delivery. The nine raw timings precede the remaining fields `3 0 0 3 3 3 0 0 0 1 1 2 0 1`.

## Protocol

Each invocation reads one whitespace-delimited case from standard input. Indices start at zero. All numeric tokens use decimal integers. Encode Booleans as 0 or 1.

| Input | Meaning |
| --- | --- |
| `N W T` | 1 to 512 nodes, 0 to 4096 wires and deadline 0 to 1,000,000,000 inclusive. |
| `C period phase m` | One cell with m from 1 to 16. Read m triples `period phase capacity` in lane order. |
| `M width rows` | One machine with width 0 to 16 and 1 to 256 rows. For each row read `next delay emit`, then width times (width + 1) coefficients in row-major order. |
| `from event to op index value every phase` | One wire. Read all W wires after the N node records in declaration order. |

Periods and delays range from 1 to 1,000,000,000. A clock fires at positive ticks where tick plus phase is divisible by period. Phases start at zero and stay below their divisor. Capacities range from 1 to 65,535. Matrix coefficients and digit values range from 0 to 15. A successor indexes the machine's rows.

A cell source selects `shipped`, `blocked` or `full` with every = 1 and phase = 0. A machine source selects `pulse` and accepts every from 1 to 1,000,000,000. A pulse qualifies when the updated pulse count plus phase is divisible by every.

| Target | Operation | Index | Value |
| --- | --- | --- | --- |
| Cell | `deliver` | Lane | 0 |
| Cell | `feed` | Lane | Boolean |
| Cell | `pack` | 0 | Boolean |
| Machine | `goto` | 0 | Row |
| Machine | `add`, `xor`, `set` | Digit | Nibble |

The parser rejects invalid fields, missing values and trailing tokens. A failed run returns a nonzero exit status. The output occupies one line in the following order.

1. Nine elapsed nanosecond samples in measurement order. The median is the fifth value after sorting a copy.
2. One delivery count per wire in input order.
3. One state per node in input order. A cell writes `turn bus idle`, then `q enabled shipped blocked` for each lane, then `packing`. A machine writes `q age rounds pulses` followed by its payload in digit order.

## Execution and measurement

Initial registers, queues, counters, turn and bus are zero. Every gate and packing switch starts enabled. A union-find pass groups the graph into weakly connected components. Different groups have disjoint state and action targets, so each can run independently to the shared deadline. Each group keeps the original relative order of its wires.

For each event time, a linear scan finds the earliest pending dock, feed or machine transition in the group. The engine processes all due nodes before any wire action. Each cell toggles bus bit 3 on a dock tick, serves one queued item by round-robin when packing is enabled, then handles simultaneously due feeds. Every feed clock adds its odd lane weight to the bus modulo sixteen, even when admission is disabled. An enabled arrival into a full queue increments blocked. A full event requires a change from below capacity to capacity over the autonomous tick. Serving and refilling an already full lane preserves its previous occupancy.

A machine evaluates the rectangular matrix on the previous payload at every transition. Its next deadline follows from the new row. A jump replaces the row and resets the entry timestamp. The engine materializes age from the final entry timestamp. Every oscillator and transition through the deadline is evaluated explicitly.

Per-event bit masks collect candidate wires. Multiple lanes producing the same event set the same bit, so each wire executes at most once per tick. Increasing bit order reproduces declaration order. A delivery bypasses the feed gate and increments blocked on overflow. The marks for this tick remain fixed throughout delivery. A simultaneous jump can change the next machine deadline.

Clock timestamps fit signed 32-bit integers because one extra period beyond the deadline reaches at most 2,000,000,000. Pulse count plus phase also fits. A lane can reject one autonomous arrival and as many as 4096 deliveries in one tick, so blocked uses 64 bits.

The process parses and groups the graph once, runs one warmup and retains all of its output fields. Each measured run starts from a fresh copy of the initial state. The steady clock brackets the advance call. Compiler fences surround the call, and each result must agree field by field with the warmup. State copying, field comparison, parsing and formatting occur outside the measured interval. Every measured duration must be positive. Pair the samples with an independent endpoint comparison to test semantic agreement.
