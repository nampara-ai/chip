# Hyper-ID4 v3.7 · Programming guide

**[Offline workbench](../Hyper-ID4.html) · [Field guide](README.md) · [Instruction card](README.md#instruction-card) · [Component catalog](Parts.md) · [Machine index](catalog.json) · [Exact queries](Exact.md)**

Use the SDK to write an assembly program, turn a ROM back into editable source, step a program one instruction at a time, or compare native execution with an independent reference. Run the examples from the Hyper-ID4 directory. Python 3.10 or later supplies the assembler, disassembler, instruction lookup and reference trace. Native execution also requires the [host build](README.md#first-run).

## Start with a carry

The [12-bit counter](../examples/counter12.asm) fits in eleven bytes. It increments R0, carries into R1 and then into R2. R3 holds the constant one. The carry into R1 gives a useful first breakpoint.

```sh
make -j2
python3 -B -m sdk assemble examples/counter12.asm -o build/count.rom
cmp build/count.rom roms/counter12.rom
python3 -B -m sdk disassemble build/count.rom
python3 -B -m sdk trace build/count.rom --cycles 53 | tail -6
python3 -B -m sdk run build/count.rom --cycles 53 --verify
```

`cmp` exits quietly on a match. Read the last six trace records as follows. The register and flag columns here use hexadecimal.

| Cycle | Address | Instruction | Next PC | Registers | Flags | Effect |
|---:|---:|---|---:|---|---|---|
| 48 | 5 | `JMP -2` | 3 | `100F` | `4` | Begin the next increment |
| 49 | 3 | `ADD R0, R3` | 4 | `1000` | `3` | R0 wraps to zero. Z and C are set |
| 50 | 4 | `JZ 2` | 6 | `1000` | `3` | Take the carry path |
| 51 | 6 | `ADD R1, R3` | 7 | `1010` | `0` | R1 receives one and clears Z |
| 52 | 7 | `JZ 2` | 8 | `1010` | `0` | Fall through |
| 53 | 8 | `JMP -5` | 3 | `1010` | `0` | Return to the low digit |

At cycle 49 the new value spans two instructions. At cycle 53 the increment is complete. For a stable count, sample after setup at PC 3 and mask the packed register word with `0xFFF`. The first sixteen increments take 50 cycles plus three for setup.

## Offline ROM workbench

Open [Hyper-ID4.html](../Hyper-ID4.html) from the extracted SDK in a browser with JavaScript enabled. All eighteen programs, the decoder and the interpreter travel inside the file. The workbench executes locally. The examples include the [sixteen published fixture images](../tests/weighted.json), Fibonacci and a three-instruction addition. Step through the branches to see where the first-return costs in [exact mode](Exact.md) arise. It reads a selected ROM only when requested. The native benchmark and the electrical solver have separate execution paths.

1. The workbench opens with the 12-bit counter. Choose **Run** for its preset 53 cycles and compare the recent instructions with the carry table above. PC and raw bytes appear in hexadecimal. Cycle counts and operands in assembly are decimal.
2. Choose **Step** to execute the highlighted row. The display reports the PC of the following instruction. A colored underline marks values that changed since the preceding display update. The latest eight records show instruction-level results, newest first.
3. Choose **Reset** to clear machine state, cycle count and history while retaining the loaded ROM. Choose another example to load its image, start at reset and restore its suggested count.
4. Paste hex bytes into the editor and choose **Load bytes**. For example, enter `97 A4 11` and run three cycles to obtain registers `007E`. Use **Discard edits** to keep the current machine state. **Open ROM** imports raw binary. **Save ROM** exports the loaded bytes, excluding address padding.

Run adds 1 through 10,000,000 cycles per request. Longer runs yield to the browser after each batch of 50,000 cycles. **Pause** leaves the unexecuted count in the input. Choose Run again to continue. The interpreter keeps every intermediate instruction in sequence. Only the last eight outcomes remain in the history.

### Maintain the workbench

[The generator](../tools/workbench.py) reads the ROMs and the addition example, uses the SDK decoder for all 256 listings and inserts the instruction effects from `ISA`. After editing these inputs, regenerate the workbench before refreshing the catalog.

```sh
python3 -B -m tools.workbench --refresh
python3 -B -m tools.workbench
python3 -B -m unittest -v tests.test_workbench
```

The [workbench tests](../tests/test_workbench.py) check that the published HTML matches its inputs. With Node.js 18 or newer they execute the embedded JavaScript for all 256 bytes with 16 incoming flag patterns and compare 5,000 successive steps on each of the eighteen programs against the independent reference. A simulated document tests control events. To add a browser test, install Python Playwright and set `HYPER_ID4_BROWSER` to the path of a working Chromium executable before running the tests. That check opens the local file with networking disabled and exercises several window widths.

## Assembly language

Each instruction occupies one byte. Use one instruction per line and separate operands with a comma. Mnemonics and registers are case insensitive. Blank lines are allowed. A semicolon starts optional text that the assembler discards. Integers use decimal or hexadecimal with the prefix `0x`. The command-line source reader uses UTF-8.

| Form | Accepted instructions | Operand bits |
|---|---|---|
| `ADD R2, R1` | ADD, SUB, AND, OR, XOR, MOV | Destination in bits 3–2. Source in bits 1–0 |
| `SHL R2` | NOT, SHL, SHR | Destination in bits 3–2. Optional source sets the ignored low bits |
| `LDI 0xF` | LDI, LD, ST | Unsigned nibble from 0 to 15. LDI uses a literal. LD and ST select a RAM cell |
| `JZ done` or `JZ +2` | JZ, JC, JMP | Signed four-bit displacement from −8 to +7 |
| `NOP` or `NOP 9` | NOP | Ignored nibble, zero when omitted |

Use R0 through R3. LDI, LD and ST have an implicit register R0. The [instruction card](README.md#instruction-card) gives every flag change and arithmetic rule.

### Branches and wrapping

Place a label before the instruction it identifies. A label ends in a colon and may occupy its own line. Names begin with an ASCII letter or underscore, followed by letters, digits or underscores. Labels are case sensitive and unique. Forward and backward references are legal.

```text
LDI 1
MOV R1, R0
LDI 0
loop: ADD R0, R1
JZ done
JMP loop
done: ST 15
JMP done
```

The assembler first assigns addresses, then resolves each displacement from the address of the branch itself. Here `JMP loop` sits at address 5 and targets 3. The displacement is −2 and the byte is `FE`. A numeric operand supplies a displacement directly. Use `JMP -2` for the same byte. A displacement of 0 targets the current instruction. Execution continues to consume cycles, so set a finite budget.

Addresses wrap at 256. A branch at 0 can reach 255 with −1 and a branch at 255 can reach 0 with +1. The assembler rejects an unreachable target. To reach farther, arrange intermediate jumps whose individual displacements fit the signed nibble. Every intermediate jump consumes one cycle. Allow for the new instructions when calculating timing.

### Exact round trips

The decoder preserves every bit. The four bytes `78`, `79`, `7A` and `7B` each shift R2 left once. Disassembling `7B` produces `SHL R2, R3`. The optional R3 operand recovers the encoded low bits. The shift ignores the value in R3. Likewise `NOP 9` recovers byte `09`. An omitted source or NOP operand sets those bits to zero. Labels become signed numeric offsets in the disassembly.

```sh
python3 -B -m sdk disassemble roms/lfsr32.rom > build/roundtrip.asm
python3 -B -m sdk assemble build/roundtrip.asm -o build/roundtrip.rom
cmp roms/lfsr32.rom build/roundtrip.rom
```

The assembler requires 1 to 256 instructions. The binary image ends at the last supplied byte. The processor reads zero at unused addresses. Disassembly covers the supplied image length.

## Command line

```sh
python3 -B -m sdk --help
python3 -B -m sdk isa
python3 -B -m sdk isa SUB
python3 -B -m sdk isa 0xF9
python3 -B -m sdk assemble examples/add.asm -o - | python3 -B -m sdk trace - --cycles 3
python3 -B -m sdk run roms/fib.rom --cycles 10000 --mode hyper --verify
```

| Subcommand | Output |
|---|---|
| `isa [selector]` | One JSON record per family. A mnemonic selects one family. A byte in decimal or prefixed hex also returns the exact byte and its assembly |
| `assemble SOURCE -o ROM` | Raw bytes in address order. An existing output file is replaced after assembly succeeds. Use a path distinct from the source |
| `disassemble ROM` | Reassemblable text on standard output |
| `trace ROM --cycles N` | One JSON object per instruction from the independent Python interpreter. Records include the decoded assembly |
| `run ROM --cycles N [--mode MODE] [--verify]` | One [native JSON record](README.md#output-record) after validation |

Use `-` for standard input and `-o -` for binary standard output. Cycles range from 1 to 18,446,744,073,709,551,615. Command errors go to standard error and return status 2. The Python tools leave the input files unchanged.

### Execution modes

| Mode | Native switches | Dispatch |
|---|---|---|
| `strict` (default) | `--no-skip` | Verified prefix and optional JIT handoff. All cycle skipping disabled |
| `exact` | `--exact` | Evaluate supported complete rounds analytically and execute residual instructions. Unsupported paths use the native JIT. |
| `jit` | `--jit-only --no-skip` | Generated native code from reset |
| `scalar` | `--baseline` | C interpreter from reset |
| `verifier` | `--no-jit --no-skip` | Verified speculative batches throughout |
| `hyper` | Default engine settings | Enables jump certificates, cache reuse and JIT handoff |

For the exact query API, C embedding, observer limits and interpretation of indexed edge work, see [Exact queries](Exact.md). Each Python `run` launches a new process. Use the C callback or the native CLI with `--repeat` to reuse a module and its index.

The SDK passes the image to the native command as hex. Each `run` starts a fresh process and uses the current `OMP_NUM_THREADS` setting, defaulting to one thread. The SDK leaves disk caching off. See [the engine guide](Engine.md) for dispatch order and eligibility and [the native command line](README.md#native-command-line) for repeated in-process samples and cache files.

`--verify` runs a second execution from reset using the [independent ID4-3G interpreter](../reference/ID4-3G/verify/id4.py). This replay takes one Python step for every requested cycle and compares the final PC, all four registers, all four flags and all sixteen RAM cells. Its cost grows linearly with the guest budget. Use short programs or selected checkpoints for interactive work. For long benchmark runs use the [workload oracles](../benchmarks/workloads.py). The JSON timing fields measure the native engine's internal run. The Python replay occurs afterward.

## Python interface

Import the [public module](__init__.py) from the chip directory or add that directory to the module search path. The [codec](isa.py) and [runtime](runtime.py) use the Python standard library. Keep the SDK, reference and build directories together.

```python
from pathlib import Path
from sdk import ISA, assemble, decode, disassemble, run, trace

rom = assemble(Path("examples/fib.asm").read_text())
assert rom == bytes.fromhex("91 A8 90 A6 A8 11 C0 FC")
assert assemble(disassemble(rom)) == rom
assert decode(rom[-1]) == "JMP -4"
assert ISA[0xC].mnemonic == "ST"

stores = [(s.cycle, s.ram & 15) for s in trace(rom, 27) if s.address == 6]
assert stores == [(7, 1), (12, 1), (17, 2), (22, 3), (27, 5)]

result = run(rom, 27, verify=True)
assert int(result["ram"], 16) == 5
assert result["skipped_cycles"] == 0
```

| Public name | Contract |
|---|---|
| `ISA` | Immutable tuple indexed by the four-bit opcode |
| `Instruction` | Named tuple with string fields `mnemonic`, `operands`, `flags` and `effect`. An empty flags string means that every flag is preserved |
| `assemble(source)` | Encode text to `bytes`. Invalid operands, undefined labels and out-of-range displacements raise `ValueError` |
| `decode(byte)` | Convert one integer from 0 to 255 to assembly text |
| `disassemble(image)` | Return source text with one instruction per line, including a final newline |
| `trace(image, cycles)` | Stream `TraceStep` records from reset. The input image is copied when the iterator is created |
| `TraceStep` | Named tuple of integers. `cycle` starts at one. `address` and `instruction` identify the executed byte. `pc`, `registers`, `flags`, `ram` describe the resulting state |
| `run(image, cycles, *, mode="strict", verify=False, executable=None)` | Launch `build/hyper_cpu` or a compatible v3.7 executable path and return its parsed JSON dictionary |

Image arguments accept `bytes`, `bytearray` or `memoryview`. A Python trace represents RAM as a 64-bit unsigned integer. The trace CLI and native JSON represent the same word as a 16-digit hex string. RAM[0] occupies the lowest four bits.

`run` validates the execution mode, requested cycle count, state ranges, RAM encoding and the sum of the scalar, speculative, JIT and skipped cycle counts. It also checks the mode-specific jump counts, analytical debit and execution restrictions. A malformed native result, unexpected jump, failed engine process or failed reference comparison raises `RuntimeError`. A missing default binary usually means the build step remains outstanding. Rebuild locally after changing hosts.

## Check the tools

```sh
python3 -B -m unittest -v tests.test_sdk
```

The [SDK tests](../tests/test_sdk.py) cover every byte encoding, all supplied ROMs, the three example sources, wraparound branches, malformed inputs and native results, the five original execution modes, and a 510,001-cycle LFSR run that crosses the JIT handoff. [Exact-mode tests](../tests/test_exact.py) check the sixth mode. The SDK tests also exercise standard streams, file output, exact-mode counters and sixteen weighted fixtures through C and Python.
