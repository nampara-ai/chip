# Held-out ROMs

I designed 48 programs from the instruction semantics in `include/id4_state.h` and the blind seed in `seeds.json` after the compiler freeze at `12c99b8`. I chose the computations, counts and parameters before execution. The generator retains every case. It checks byte bounds, branch encodings, image lengths, distinct names and distinct zero-padded images. The generator does no simulation. Start each ROM from zero state.

Run `python3 experiments/v3.6/blind.py` from the Hyper-ID4 directory to regenerate `blind.json` and print its SHA-256 digest. Python's seeded random generator draws constants, RAM placements, and initial values in a fixed order. The JSON records each draw that affects a program. Descriptions use R, S, T and U for registers 0 through 3. Digit lists start at the least significant digit.

## Design

| Cases in file order | Purpose |
| --- | --- |
| 1 to 12 | Exercise short control loops, arithmetic, data-dependent shifts and bit tests. |
| 13 to 24 | Generate waveforms and arithmetic tables. Inner loops vary with the operand. |
| 25 to 36 | Propagate carries, borrows and conditional events. The first countdown from zero visits every digit. |
| 37 to 44 | Reuse RAM across samples, shift delay lines, evolve four cellular rings in parallel and retain a decaying peak. |
| 45 to 48 | Occupy all 256 addresses and cross the program boundary by fallthrough and relative jumps. |

Long loops interleave short forward skips with backward jumps so a return path can fit within the signed four bit displacement. Several programs preserve arithmetic flags across loads of immediate values, stores, moves or branches. These paths expose errors in flag lifetime and branch displacement. A seed changes the numerical and physical layout of each chosen computation. Some variants share a construction, so report results by family as well as by image.

## Predictions recorded before execution

I expect short regular loops and periodic waveforms to be the easiest cases to accelerate. Variable inner loops should make execution cost depend on the current operand. Carry chains should spend most rounds in their low digits and occasionally take much longer paths. A short observation window can miss late carry events. Lagged samples, coupled cells and long sweeps should give techniques that rely on frequent full-state repetition fewer opportunities. The split prologue checks both directions of address wrap from the first sweep. Keep every outcome, including any unexpected behavior or short cycle.
