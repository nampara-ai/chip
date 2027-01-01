# Native scheduler audit

From the Cadence directory run the following command with Node and GCC on Linux.

```sh
ASAN_OPTIONS=detect_leaks=0 node tests/audit.js
```

The driver builds the C kernel twice using C17 and warnings as errors. One build uses `-O3 -march=native`. The other uses `-O1`, AddressSanitizer and UndefinedBehaviorSanitizer with recovery disabled. This command disables leak detection. The driver writes the packets, kernel variants and executables to a temporary directory and removes it on exit. It exercises the native packet interface directly. The separate end-to-end campaign checks the application interface, including its handling of multiple cells.

## Generating expectations

The test obtains the production cost image through `web/costs.js`. It generates expected outputs in JavaScript using a sorted pulse calendar in `tests/oracle.js`. The calendar combines simultaneous events before advancing each cell. The test compares each short reference answer with frozen Foundry executing the ID4 instructions directly. It checks the state, complete first hit, logical call count and clock sum. The actual number of stepped guest instructions must equal the predicted clock sum.

The short corpus has three parts.

* The 9,216 two-lane cases cover every combination of service and arrival phases for periods 2, 2 and 3, every pair of legal initial queue lengths at capacities 2 and 3, both cursor positions, all three gate bits and all four watch modes. Each case starts at absolute tick \(2^{93}+29\) and requests seven ticks. The initial telemetry nibble encodes the gate bits and cursor position.
* Eight simultaneous cases use sixteen capacity-one lanes and service every tick. All queues start together, either empty or full. The cursor starts at the last lane. Each watch mode sees both starts.
* In 112 burst cases a service period of 97 and phase of 96 put visits at ticks 1 and 98. Initial cursor placement rotates over sixteen lanes. Their capacities exercise the hexadecimal width boundaries and the maximum queue length. The seven query lengths include zero and the ticks immediately around the first two visits.

Ten long cases use two independent counting arguments. With every lane full, enabled and replenished each tick, every service visit ships one unit and the cursor advances one position. For each lane, blocked arrivals equal raw arrivals less shipments. With every lane empty and disabled, every visit counts as idle and raw arrivals still affect telemetry. These two configurations exercise aggregate arrivals and aggregate visits respectively. Each calculation includes the overlap of feeds and service for routine accounting. Both fixtures begin 29 ticks before tick one billion. The driver cross-checks each formula at 47 ticks with both short references and requires at least one service visit and a pulse from every lane during that prefix. The long horizons are \(2^{32}-1\), \(2^{32}\), \(2^{32}+1\), \(2^{36}-1\) and \(2^{36}\). Their expectations rely on the formulas. Direct guest execution covers the short corpus and the two short prefixes.

## Native checks

Each packet holds 144 binary64 words. The generator verifies safe integer representation of every input and expected output. For every valid packet the C harness checks the scheduler return status and every word except block usage against its reference, including preserved fields, time, lane mask, cursor, bus, idle visits, service visits, raw arrivals, logical calls, guest clocks and every lane's queue, shipments and blocked count.

Block usage is specific to the scheduling algorithm. The harness checks that it is an integer within budget, then reruns with that exact budget and requires a byte-identical result. When usage is positive it also reruns with one fewer block and requires exhaustion with the input unchanged.

Each build receives 542 invalid cases. Each of the 89 editable header and lane fields gets a NaN, positive and negative infinity, a fraction and a value outside each bound. These 534 malformed packets must return the error status with all bytes preserved. Eight further checks cover null pointers and incorrect packet or image lengths.

## Checking the checker

The driver compiles fifteen deliberate kernel changes individually under both sanitizers. They perturb arbitration, cursor movement, packing, service and arrival ordering, immediate refill, the inclusive deadline, simultaneous hits, shipment time, calls on a tie, selection clocks, the digit correction, integrated summary clocks, blocked volume, telemetry and idle counts.

A successful detection requires a normal exit with status 7 and exactly one numeric mismatch report. The driver verifies the packet index, word index and expected integer against the original reference buffer. It requires a different actual integer. Each source replacement must match exactly once. A compilation failure, timeout, signal, sanitizer report, unexpected status or surviving change fails the audit.

The JSON result counts each reference packet once. Its `instructions` field counts the 9,336 short direct cases, excluding the two prefix checks. The `hits` count includes `ties`, where at least two lanes fire the watched event together. Each witness records zero-based packet index `i`, zero-based word index `j`, observed `value` and expected `want`. The first disagreement can occur in clock cost even for a change to queue ordering.

The corpus covers selected periods, capacities and batch shapes. Its exhaustive portion fixes the periods, capacities, time origin and horizon. The mutation results measure sensitivity to those fifteen changes. The integer bounds and the algebra of the production scheduler still require separate reasoning.
