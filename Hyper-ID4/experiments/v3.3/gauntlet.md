# Differential tests for variable-length execution

Run from the directory containing `gauntlet.c` and the candidate `Hyper-ID4/` checkout. The native compiler invokes GCC for each ROM. Use Linux x86-64 with GCC, a writable temporary directory and permission to load the generated shared objects.

```sh
gcc -std=c17 -O3 -march=native -Wall -Wextra -Wpedantic -Werror -IHyper-ID4 gauntlet.c Hyper-ID4/layer4/jit_compiler.c -ldl -o gauntlet
./gauntlet
```

The harness loads each 256-byte image through `jit_compile_rom` and calls the generated function directly. It starts a separate scalar state at the same PC with identical registers, flags and RAM. A sequence of calls to `id4_step_rom` supplies the expected state. Each comparison checks every architectural state field. The test never invokes cycle skipping, the cache or the verifier. It measures correctness. Instrumented code generation and wall-time measurements are separate checks.

## Workloads

- Nine hand-written programs exercise nested conditions, arithmetic flags at joins, store/load aliases, shifts, two-way exits, loop entries crossing address 255, self branches and branches whose targets equal their fall-through addresses.
- Ten generated programs contain two to 31 groups of eight bytes. Each group includes a nested or reconverging pair of conditions and a dedicated reverse jump. An unconditional jump after the last group starts the return chain. The first group selects different costs using incoming Z and C. Its final ADD rewrites the flags before the next group.
- Five seeded images use all 256 bytes for random instructions. The harness accepts arbitrary flow, including self loops. Every call uses a bounded instruction budget.

The generator starts at `0xc331d4c4a11057`. The chain and random cases consume one shared deterministic stream. The first discrepancy prints the ROM, start, stop, split point, expected result and actual result. A split of −1 denotes a single native call.

## Reading the result

For each ROM the harness checks all 4,096 combinations of PC and incoming flags with randomized register and RAM values. Five compact programs also sweep every pair of R0 and R1 values under all 16 flag combinations at the loop header. Dense windows test all stops around early iterations. Longer cases include split execution, zero budgets, boundaries near 32 and 256 cycles and stops above 16,000 cycles.

Each declared variable loop must return to its header at two or more distinct costs over 128 sampled starts. The printed range is the minimum and maximum observed first return. Outcome counts measure both directions at each conditional site in the scalar traces, including direct starts at that address. They do not establish reachability from reset or prove which JIT optimization executed.

The reference run covers 24 ROMs and 122,624 initial cases. It makes 3,528,960 state comparisons, including 209,408 split calls. It visits both outcomes of 412 conditional sites and executes 71,004,014 scalar steps. These counts provide a check against an incomplete run.
