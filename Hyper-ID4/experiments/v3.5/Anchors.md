# Electrical checks of rare RAM transitions

[anchors.py](anchors.py) compares sampled outputs from the bundled [ID4-3G nodal simulator](../../reference/ID4-3G/cpu_mna.c), its [Python ISA](../../reference/ID4-3G/verify/id4.py), the release JIT in both modes and separately instrumented copies. The experiment starts each ROM at reset. All initialization uses ID4 instructions. The simulator fetches instructions using its own sensed PC. The ID4-3G circuit and the JIT thus reach the boundary through their own execution paths.

## Test points

The four valid counters force maximum propagation depth on their first round. Every continuation digit takes its rare branch. The 64-bit cases exercise the two modular wraps. The 32-bit fields occupy slots 4 through 11 with A in slot 3 and 5 in slot 12. Both cross a signed overflow boundary on the high nibble. Subtraction complements R0 after storing the result, which exercises flag reconstruction independently of the value in RAM.

| ROM | Stops from reset | First return | RAM at first return, hex | Registers, hex | Flags, hex | Stops using region per mode |
|---|---:|---:|---|---|---|---:|
| carry64 | 112 | 98 | 0000000000000000 | 1000 | 3 | 15 |
| borrow64 | 114 | 97 | ffffffffffffffff | 1000 | 1 | 18 |
| carry32 | 69 | 55 | 000580000000a000 | 1008 | c | 15 |
| borrow32 | 72 | 55 | 00057fffffffa000 | 1008 | e | 18 |
| seeded | 42 | 30 | 0000000000002000 | 1012 | 0 | 0 |

The fifth fixture embeds the original 30-byte seeded witness, SHA-256 `e2d230a3000be2ab837897561d7254fe94840ed0ab9e6d900e3e6bd765521c3f`. After cycle 9 the low twelve RAM bits are ones, R1 equals one and R2 equals zero. Its fourth stage XORs both into R0 before adding one. That sequence produces a high digit of 2 at the first return. An ordinary packed increment would give 1. The test requires both modes to exclude the carry kernel and the exact evaluator to debit zero cycles for the whole witness.

## Auditing which code ran

The program invokes the local CLI once per ROM and mode at the longest budget. A temporary GCC wrapper saves the emitted C and the resulting shared library. The script builds a second copy with `ID4_AUDIT`. For every budget from 1 through the trace length the script starts both copies from a fresh zero state. The entire PC, registers, flags and RAM must match the nodal sample and Python state. Each trace also checks cycle number, instruction address and fetched byte. The two release libraries and two counted copies share 409 distinct electrical reference samples.

For a chain of length $n$, let $j=5$ for addition and $j=6$ for subtraction. The first return occurs after the setup and $jn-1$ guest cycles. The terminal stage saves a conditional instruction. Each of the next short rounds costs $j$. At the longest stop the post-return budget is $3j-1$. Native executes one packed round and sends the remainder to the instruction tail. Exact evaluates three rounds and sends the remaining $j-1$ cycles to the tail. For every stop the audited round count, region debit and plain-instruction count must match these path costs, including the zero-round prefixes. The release exact counter is checked for each budget too. The audit distinguishes prefixes ending before the optimization can run from the 66 stops per mode that actually use it.

## Electrical scope

The matched-device model uses 2,626 transistors, 1,016 nodes and 0.1 fF storage. The [bus definition](../../reference/ID4-3G/cpu_bus.h) specifies a 3 GHz clock and 1,000 simulation intervals per cycle. Including initial samples, the five runs contain 410,780 time samples. Each run must report success, positive sampled logic margins and a peak Kirchhoff current residual at most $5\times10^{-13}$ A. The reported margin is the simulator's excess over its 0.3 V criterion. The script challenges this checker by copying each trace and separately corrupting PC, registers, flags, RAM, instruction address, instruction byte, cycle number, voltage margin, current residual and success status. All 50 corruptions must be rejected.

All 409 sampled states matched the Python ISA and each of the four JIT variants. The smallest reported excess margin was 50.4397 mV on carry32. The largest peak current residual was $4.99965\times10^{-13}$ A on borrow32. The trace checker rejected all 50 injected faults.

The experiment checks one device model, default storage, one clock waveform and five finite reset histories. It provides a separate numerical cross-check of the sampled architecture at rare boundaries. Physical hardware, fabrication spread, all possible histories and asynchronous interventions lie outside this experiment. The [arithmetic proof](Proof.md) and [broader differential tests](Checks.md) address other parts of the correctness claim.

## Reproduction

Run these commands from the Hyper-ID4 root with GCC and a temporary filesystem that permits execution. Choose a new directory for a fresh electrical run. The first command after the build creates five ROMs and their raw JSONL traces. Replay keeps the traces and regenerates the JIT code. The report records ROMs, trace and source hashes, first returns, final states and audit rows ordered as budget, rounds, region cycles, plain cycles.

```sh
make build/hyper_cpu
python3 -B experiments/v3.5/anchors.py /tmp/v35-electrical > /tmp/v35-run.jsonl
python3 -B experiments/v3.5/anchors.py --replay /tmp/v35-electrical > /tmp/v35-replay.jsonl
cmp /tmp/v35-run.jsonl /tmp/v35-replay.jsonl
```
