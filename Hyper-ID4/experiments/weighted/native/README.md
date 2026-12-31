# Verified native prefix evaluation

The native extension checks a graph of guarded state transitions and answers any clock deadline covered by its root. This is a supplemental deployment experiment on one device with inactive observation channels. The portable engine handles network transfers and public stops.

## Scope and contract

[weighted.h](weighted.h) defines the image and [weighted.c](weighted.c) implements verification and evaluation. Supply 256 ROM bytes, an array of up to 65,536 nodes in child-before-parent order and the phase mask. Each state packs the registers in RAM-like nibble order. A guard carries its reference PC, a patch carries the PC displacement. Field masks have a full nibble wherever the corresponding field is present. The verifier computes both masks independently. It checks the claimed phase period against the supplied bytes. The caller owns immutable storage and binds the correct ROM and unobserved configuration. A verified image certifies its final node, including the stated round and clock counts. The application must also check any intended round count against that node.

Call weighted_verify once. Pass a verified, unchanged image, any candidate state, the clock deadline and an output pointer to weighted_prefix. A false result leaves the output untouched. The caller can then select ordinary execution or construct another image. Guard failures can occur even on close initial states. The method can accept large changes outside the guard. The original PC must be congruent to the start modulo the proven period. The prepared graph covers one root domain. A power-of-two request from a cold certificate gives the complete root as the last node. For other lengths the portable API emits a forest and application order.

At each split, consume the left child when its clock cost fits and descend into the right child. Otherwise descend into the left child. A full node requires one masked update. A partial primitive executes the remaining guest instructions with the earlier C reference. Composition proves that each sibling precondition holds where it is used. At depth d the query descends at most d times, executes at most d + 1 patches and replays at most 255 instructions. Full-image verification takes linear work in the number of nodes plus the sum of primitive lengths.

## Checks

[emit.js](emit.js) exports the eight shuffled 64-bit cases and one constant tile per opcode. It checks the power-of-two root and full state using the independent arithmetic model. [test.c](test.c) reads the trusted local test stream, verifies the graphs, and checks arbitrary deadlines, stops either side of binary boundaries and edits to the high digit. All eight generated roots cover 2^40 rounds. The 256 one-step images exercise verification of every opcode. The [record](checks.txt) covers 1,628 primitives, 23,194 joins, 2,416 query comparisons and 96 rejected changes. They include guard, clock, write, parent order, round count, PC and coverage failures. The release and address/undefined-behavior sanitizer builds reproduced these checks. LeakSanitizer cannot run under this host's tracing environment and was disabled. The verification argument and scope are in [the derivation](../Proof.md).

## Measured costs

[Raw C batches](samples.csv), [deployment spans](deploy.json), [reduction](verify.py) and [summary](summary.json) describe one local experiment with GCC 14.2.0 at -O3 on logical CPU 3 of an AMD EPYC 9V74. Each of eight images compares direct scalar C stepping of the same ROM with prepared prefix evaluation. Each 32-call batch varies R3 and requests H down through H − 31 clocks. The two orders alternate. Compare every output field after each pair of batches. Keep the first pair as warmup and take medians over six further pairs per image, then across the eight images. The bodies use small hot working sets and nearby deadlines. This experiment measures repeated queries into a prepared index.

| Upper clock budget H | Direct scalar C per call | Prepared prefix per call | Median paired ratio | Estimated calls to repay deployment |
| ---: | ---: | ---: | ---: | ---: |
| 64 | 145 ns | 130 ns | 1.13× | 14.5 million |
| 4,096 | 12.33 µs | 143 ns | 90.87× | 19,877 |
| 131,072 | 556 µs | 319 ns | 1,562× | 460 |
| 1,048,576 | 4.39 ms | 410 ns | 10,520× | 59 |

Each [deployment trial](deploy.py) launches a new Node process, generates and serializes one proof, transfers it through Python, launches the compiled C loader, parses and verifies the image and answers the full endpoint. The timed span includes both process launches. Compiling the shared C implementation, the Python launcher startup and subsequent Python result comparison fall outside it. Three trials per board gave a median of per-board medians of 247.72 ms. The rule arrays occupied 269,808 to 270,952 bytes. Median first verification inside the separate C timing experiment was 121 µs. These distinct timing scopes explain why deployment dominates startup.

For each board divide its median deployment time by the positive per-call saving and take the ceiling. The table reports the median of these per-board estimates. Small differences at 64 clocks amplify noise considerably. These estimates assume a fixed workload and resident image. The deployment trial used a rebuild of the same evaluator with the additional loader mode. This analysis is separate from the JavaScript selector and from instruction throughput. The ordinary scalar baseline performs each guest instruction. The prepared query computes the endpoint and can omit almost all intermediate execution.

Run `make check` to regenerate the stream, run both C builds and verify the archived measurement ledger. Use `make race CPU=3` to collect fresh timings under the product build directory.

## Replication

A [separate run](repeat/summary.json) rebuilt the final harness and repeated both [batch execution](repeat/samples.csv) and [process deployment](repeat/deploy.json). The same eight images took 228.05 ms median to deploy. At the largest measured budget the median per query was 4.49 ms for scalar execution and 380 ns for a hot indexed prefix. The estimated deployment crossing was 53 calls. At the shortest budget, small timing changes moved the estimate from 14.5 million calls to 5.2 million. We treat the short-budget crossing as too unstable to guide scheduling.
