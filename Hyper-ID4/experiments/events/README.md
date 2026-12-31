# Hyper-ID4 first-event experiment

This research branch adds a first-event query and a synchronous scheduler alongside [Hyper-ID4 v3.8](../../README.md). The packaged SDK and the processor's endpoint API remain at v3.8. This directory contains the additional sources, tests, command line client, protocol and evidence.

The caller gives a processor state, ROM, deadline and up to 64 watch conditions. A query returns the first matching instruction boundary, the complete state there and the bit set of every watch that fired. If the deadline arrives quietly, the returned state is the exact deadline state. Independent devices can now discover their next interaction time and commit together.

The compiler lowers the actual instruction graph into reduced ordered binary decision diagrams. Each summary represents a state transition, an integer clock charge and a predicate that forbids a jump. The predicate includes matches at **every** intervening instruction, including a store that overwrites a location with its previous value. Repeated functional composition builds larger summaries subject to resource limits. The compiler uses no workload names, image hashes, application-specific addresses, periods or event answers. The test laboratory knows its programs and derives independent answers.

Read the [proof](Proof.md), [frozen protocol](Protocol.md), [blind results](blind/README.md), [distant-event oracle](Distant.md), [supplemental masked timer](Mixed.md), [decision graph audit](Structural.md), [synchronization design](Group.md) and [performance analysis](Timing.md).

## Try a query

From this directory on Linux with GCC and Make, build the command line client. Paths below are relative to this directory. The first invocation observes the next store to RAM digit six in the published RAM64 image. The next two use a constructed starting state and an exact upper write. Their deadlines differ by one clock.

```sh
make watch
../../build/events/watch ../../roms/ram64.rom 100000000 512 reset 'c6,*,*,*,*'
../../build/events/watch ../../roms/ram64.rom 18446744073709551614 512 4d,1000,3,4000000000000000 'cf,50,8/f,*,*'
../../build/events/watch ../../roms/ram64.rom 18446744073709551615 512 4d,1000,3,4000000000000000 'cf,50,8/f,*,*'
make demo
```

The client accepts a raw image of one through 256 bytes, a decimal guest deadline, a decimal work allowance and a starting state. Use `reset` or four hexadecimal fields in the order PC, packed registers, flags, RAM. Each further argument declares one watch in the order opcode, post-PC, packed registers, flags, RAM. Use a hexadecimal value for exact equality, `value/mask` for masked equality or `*` for any value. Shell quoting preserves wildcards. Bits outside a mask are ignored. An empty set of watches requests the deadline.

A response begins with `event`, `deadline` or `paused`. Feed the printed state back as the start argument and subtract the elapsed clocks to resume an unfinished query. In the first example the match occurs on clock 89,478,479. In the second the accumulator holds eight while the high digit remains seven. The last example matches on the maximum unsigned clock. The demonstration then runs three controllers through transfers and external edits to inventory and timers.

## Embedding

Compile [events.c](events.c) with your C17 client and include [events.h](events.h). For groups also compile [group.c](group.c) and include [group.h](group.h). The experiment reuses the frozen instruction semantics, control graph and symbolic gates directly. It has no link dependency on the runtime JIT.

Create a plan with `id4_events_new`. Set each watch's state mask and value, opcode mask and opcode value. Bit zero in the return mask denotes the first watch. The plan copies the ROM and all watches and is read-only during queries. A zero node argument selects the default of 262,144. A one-node limit forces scalar execution. Invalid input or failure to allocate the plan returns null. Temporary allocation or compilation failure can leave a valid scalar plan. Use `id4_events_info` for retained bytes, header, node count and number of powers. The count includes the base level if present. The published byte count excludes compiler scratch space. The default builder reserves approximately ten MiB of temporary graph and table capacity plus the frontier and plan. Allocator overhead and process memory vary.

Pass a live plan and a valid state to `id4_until` for a complete answer or `id4_until_bounded` for interruptible work. Each accepted jump or ordinary instruction consumes one action. A bounded response with zero hits and elapsed time below the deadline guarantees silence through that prefix. The allowance excludes compilation and counts actions of varying host cost. It provides no wall-time guarantee. In particular, use bounded calls when testing a large deadline on an unfamiliar ROM or changed guard. A maximum deadline on a scalar route can take an impractical time.

Every result satisfies `elapsed == certified + scalar`. A reported event always comes from a final ordinary instruction. The `blocks` count measures whole accepted summaries, including repeated uses of the same short summary. Watch conditions have level semantics and can match on consecutive calls. The engine never invokes a user callback speculatively. Apply external effects once after the scheduler commits, with a deterministic ordering for simultaneous events. Keep all plans alive across every concurrent call, then release with `id4_events_free`.

## Reproduction

Use Python 3.12, GCC 14, GNU Make, taskset and GNU sha256sum for the measured configuration. The trial used logical CPU three. Select an allowed CPU on the reproducing host.

```sh
make -s frozen
make -s replay
make -s race CPU=3
make -s paired CPU=3
make -s registers CPU=3
```

The [manifest](FROZEN.sha256) covers the engine and trial inputs at the local freeze commit `9f540ce5b0bdf77e6c6b9c5ed6f8d71a874ae1e2`. The generator author drew the [seed](blind/SEED) after that commit. The freeze is a local Git record with checksums. It has no independent timestamp authority. Replaying the draw regenerates both builds and compares the entire evidence directory. Correctness checks use release and sanitizer builds, structural validation, state and ledger comparisons and deliberate faults. AddressSanitizer and undefined behavior checks run with leak detection disabled because LeakSanitizer fails under this host's process tracer. The blind audit uses the separately specified undefined behavior build.

The three measurement commands write fresh records under `../../build/events` and preserve the original evidence. Each uses a single logical CPU. The two supplemental measurements check their outputs against the archived primary study. The SDK can be verified separately with `make -C ../.. sdk-verify`.

## Scope

The proof applies to the deterministic 92-bit architectural model at clock boundaries and the declared observation set. One header is selected from the reset trajectory. Incoming PCs elsewhere can require ordinary stepping. Some ROMs have no useful summary. The compiler does not model shared mutable memory between actors, external changes before the next scheduled deadline, analog waveforms or continuous output between instruction boundaries. The host must declare every observable event and schedule all incoming changes.

## Verification record

The [evidence manifest](EVIDENCE.sha256) covers the recorded outputs, supplemental study programs and measurement drivers. Run `make verify` to check those hashes, timing medians and the agreement of the two blind ledgers.

The [release and sanitizer log](results/checks.txt) includes 1,048,576 opcode and input comparisons, 42,290 guard, budget and resumption profiles and three detected compiler mutations. The structural probe compared 67,200 calls from 1,400 seeded draws against 64,405,911 reference steps and checked 170,877 retained nonterminal nodes. The group suite includes 7,453 lockstep comparisons and four analytical calls. The separate blind run matched all 2,574 query outcomes. See the linked protocols for which observations overlap or use the same execution model.

The [distant cases](results/distant.jsonl) and [supplemental timer cases](results/mixed.jsonl) use separate analytical arguments to locate events billions of cycles away and through the entire unsigned budget range. For the large-input studies, the command line client and C tests can interrupt a query at an action limit. This makes unexpectedly expensive fallback visible without using a noisy wall-time threshold as a correctness check.
