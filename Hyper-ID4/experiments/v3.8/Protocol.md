# Hyper-ID4 v3.8 study design

The development control is the complete [v3.7 tree](https://github.com/nampara-ai/chip/tree/fb72cf6ec830f4bfdc2bc706c31976e054eec779), tree ID 00982d9b34493de173fcd6ff661df7758dd25091. The pre-integration [clock lab](clock-lab/README.md) uses that tree. Its measurements precede the work here.

## Freeze

The SHA-256 manifest covers the engine, CLI, public headers, build inputs, blind generator, oracle dependencies, old-image lists, testing driver and timing plan. Verify it from the Hyper-ID4 directory. Publish the manifest and sources before drawing a 256-bit seed. Retain that seed and all cases from the first draw. Apply the [campaign rules](blind/Protocol.md). Any changed engine requires another freeze and a new campaign. Archive old and new receipts in that event.

## State verification

The reverse full-orbit checker is fixed from v3.7. Run proof.py with a scratch path, using a newly generated mark file or one validated by the checksum in the checker. The instrumented driver appends two exported test functions to the actual compiler output. These inspect the ordered checkpoints, verify their reverse references and deliberately change a clock, a word and the lap price one at a time. The checks require a positive match, a mismatch under each fault, then restoration to the original result. The test covers all 524,280 checkpoints per 32-bit fixture, boundary stops across laps, edited register, flag and RAM values, random intervals, split calls and the largest unsigned 64-bit budget. Each check compares the PC, registers, flags and RAM. A statement about the physical response of a transistor would require separate evidence.

Run component and graph tests as supplemental development checks. The 28 archived v3.7 images informed development and stay separate from the fresh draw. Keep failures and unsupported cases in their respective denominators.

## Paired measurement

Use a single logical CPU and one OpenMP thread. Each side compiles the identical 16 fixed byte strings with the selected source tree. A C driver invokes the native or exact JIT function directly outside of the CLI cost. The native API executes every guest clock with layer two and three absent. At one billion guest clocks check all final states between versions and modes. Record compilation and first invocation separately. Time five more native resets per ROM. For exact plans outside the stream trio, time five batches of 256 identical reset queries. The command-line check and compilation costs stay outside those batches.

For each stream, use five fresh exact modules per version with alternating build order. Use the default single-query estimate for the first one-billion-clock call. Then request one trillion clocks and require a published index. Record construction wherever it occurs. Check three measured warm batches of 2,048 varied reset budgets against the independent reference after one untimed batch. Include the maximum unsigned budget. The timed loops write every state. Initialization, counters and comparisons are outside. The reported warm value is the median batch average within each trial followed by the median across trials. The monotonic wall-clock brackets must contain the internal measurement. Raw times are nanoseconds. A slower result is valid. Keep all samples including outliers. No time or speed threshold determines correctness.

The estimator ranks routes in work units. Machine timing, probe distance, forecast quality and reuse affect the realized result. These tests do not certify optimal crossover or speed on other hardware. The analytical routes give state at a stop. External events require new boundaries. Never report skipped clocks as native throughput.
