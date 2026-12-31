# RAM carry and borrow tests

[checks.c](checks.c) calls each generated module through the C entry point, starting from explicitly constructed machine states. Every comparison covers the PC, the four registers, the four flags and all sixteen RAM nibbles. [Proof.md](Proof.md) gives the mathematical argument for the optimized region. This suite tests the implementation, including region selection, the dispatcher, the exact debit and resumption after stopping inside a round. Its reference is the software ISA. Physical chip timing and electrical behavior remain outside the experiment.

## Reproduction

Run from the Hyper-ID4 directory on Linux with GCC. The generated shared objects are compiled by a separate invocation of GCC. The wrapper adds ID4_AUDIT to that invocation. The harness fails on missing instrumentation when invoked with `--audit`.

```sh
set -eu
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
export REAL_CC=$(command -v gcc)
cat > "$d/gcc" <<'WRAPPER'
#!/bin/sh
exec "$REAL_CC" "$@" -DID4_AUDIT
WRAPPER
chmod +x "$d/gcc"
set -- -std=c17 -Wall -Wextra -Wpedantic -Werror -O3 -march=native -I. experiments/v3.5/checks.c layer4/jit_compiler.c -ldl
gcc "$@" -o "$d/checks"
"$d/checks" --self
"$d/checks" --quick
PATH="$d:$PATH" "$d/checks" --audit
```

The full pass compiles 396 shared objects, one for each mode on 182 canonical and 16 additional ROMs. Two independent processes with `--shard 0 2` and `--shard 1 2` partition the canonical set into increment and decrement layouts. Shard zero includes the additional fixtures. Each process repeats the instruction calibration. Each layout has its own deterministic seed so the partition preserves its inputs. `--quick` uses eight canonical layouts and all additional fixtures. `--self` checks the oracles without invoking a JIT. To exercise a pre-v3.5 native compiler, compile with `-DLEGACY_NATIVE` against that tree's headers and compiler source and use `--quick`.

### Resuming from an interior PC

A short-loop optimization can inline a region head into another block. In the four-digit borrow ROM, the path beginning at PC 7 jumps through PC 2. Earlier code could keep a resumed call in the short loop indefinitely, even after the carry recognizer had accepted the header.

The [dispatcher](../../layer4/jit_compiler.c) now excludes short loops that cross another planned entry in exact mode. This preserves the opportunity to enter the planned region on resumption. The regression test starts at PC 2 with R3 equal to one, executes one clock, then requests another 1,000,002 clocks. Run `--quick --shard 1 2` for the smallest test group containing this case.

For a separate direct comparison, start this ROM at PC 2 with RAM `e062c35e2e508d5e`, registers `1bc4` and flags `f` in hexadecimal. Both dispatchers ended at PC 5, RAM `e062c35e2e502afb`, registers `1bcb` and flags 6. Both evaluated 1,000,000 clocks in the single-call run. After a one-clock cut, the earlier dispatcher evaluated zero clocks through the exact region in the second call. The corrected dispatcher evaluated 999,994 clocks there. It executed the remaining eight clocks individually.

```text
91acb023c060d2fbb123c160d2fab223c260d2fab323c360fb
```

The test also checks a bound on unaccelerated work after a one-clock cut. The total including the initial clock must stay below twice the most expensive round. This bound follows from finishing a partial first round, evaluating complete rounds and executing a final partial round. The test checks resumed coverage before attempting multi-billion-cycle queries. A 12-second watchdog surrounds the large queries per layout.

## Independent references

The single-step interpreter in `ref` decodes bytes arithmetically and manipulates an unpacked register array. It detects signed overflow by checking the range of explicit signed sums and differences. The regular oracle advances that interpreter one instruction at a time. Before executing any JIT, it compares 1,048,576 one-step cases against `id4_step` across all bytes and incoming flag values, with 256 register patterns per pair. Aliased register operands naturally duplicate some values. The comparator is challenged by flipping each of the 92 architectural bits separately.

The large-budget oracle partitions the RAM word traversal into aligned blocks. Let $t_j$ be the measured cycle cost of a complete round that visits $j$ digits. Each measurement uses the separate interpreter. The canonical ROM generator independently requires $t_j = 5j - [j=w]$ for addition and $t_j = 6j - [j=w]$ for subtraction at width $w$.

An aligned block of $16^k$ increments starts with $k$ low zero digits. For subtraction these digits are all 15. Let $B_k$ be its cycle cost with the final update omitted. Split a block into sixteen aligned sub-blocks of size $16^{k-1}$. The first fifteen sub-blocks each have a final update visiting exactly $k$ digits. The sixteenth omits its final update. Consequently

$$
B_0=0,\qquad B_k=16B_{k-1}+15t_k.
$$

A full word traversal costs $B_w+t_w$ clocks, independent of the starting word by cyclic rotation of the sequence of round costs. A full traversal restores the word. To recover the other state fields the oracle reconstructs the predecessor word and interprets its final round. This suffices because every round overwrites R0 and all flags before their previous values can matter. The other three registers and RAM outside the field survive every round.

The oracle removes whole traversals, chooses the largest affordable aligned block at the current word, and repeats. A block's final update is interpreted directly on its predecessor word to derive both its variable charge and the full endpoint. When the next round costs too much, the interpreter executes the remaining instructions. The same procedure accounts for the complete-round count and debit. All block sums use unsigned 128-bit arithmetic. Even the loose bound $96 \cdot 2^{64}$ fits. The production evaluator independently uses threshold crossing counts and binary search.

## Coverage and controls

| Test | What is checked |
|---|---|
| Canonical layouts | Every width from 4 to 16, every valid contiguous RAM offset and both directions. Each depth through full wrap, all 16 incoming flags, all budgets from zero through twice the maximum round cost plus 35. Selected budgets include a separate split execution. |
| Alternate entry states | Every combination of R3 and flags at PC 2, then every possible starting PC with R3 set to one. Each case runs directly and in two calls. |
| Sixteen-bit words | Every starting word in each direction at offset zero. Each receives one stop budget from 33 to 79 clocks, a separate split and a block-oracle comparison. Each direction also traverses the full ring with the interpreter. |
| Medium queries | At 104,857 clocks per layout, compare both engines with scalar and block references. Compare native audit deltas with the round-by-round charge and exact counters with the block-derived charge. |
| Large queries | Start from a seeded word, zero and all ones. Check boundaries around $2^{32}$, $2^{63}$, the representable traversal duration and $2^{64}-1$, plus a seeded budget and 1,000,003 clocks. Check direct evaluation, three splits, exact counters and one-step continuity of the reference result. |
| Variants | Ten malformed chains, R1 and R2 sources, and heads at PCs 250 and 255. Four positive variants must engage exact evaluation. The ten negative variants must report zero exact debit on the designated probe. |
| Nonmonotone costs | A separate ROM uses round costs 20, 10, 15 and 19 clocks. Check the cost of each depth and compare exact debits with scalar counts of visits to the head. |

### The 21,849-clock witness

The following bytes put a pair of XOR instructions in the high digit. Two input registers can affect its result.

```text
91ac17b013c0e2fcb113c1e2fbb213c2e2fbb3515213c3fa
```

From reset the expected state after 21,849 clocks is PC 3, registers `1012`, flags 0 and RAM `0000000000002000` in hexadecimal. Replacing those XORs with NOPs changes the endpoint to registers `1011` and RAM `0000000000001000`. The paths converge at the tested later endpoint of 349,539 clocks. A test at that later endpoint alone misses the fault. The harness checks both budgets directly and with a split one clock before the endpoint. It also varies all 256 pairs of R1 and R2 values.

The frozen v3.3 native compiler passed the quick suite. Both supplied v3.4 and v3.45 native compilers produced the mutated endpoint at clock 21,849. These statements concern the copies used for this comparison. The witness itself is self-contained.

## Testing the instruments

The following optional block uses the validation runner and temporary directory above. Each mutation touches generated C in a fresh JIT build. The status and diagnostic must both match. This prevents compiler failures and timeouts from passing as detected faults.

```sh
cat > "$d/gcc" <<'WRAPPER'
#!/bin/sh
set -eu
for arg in "$@"; do
    case "$arg" in
    *.c)
        case "$MUTANT" in
        rounds) sed -i 's/++id4_dynamic_rounds;/id4_dynamic_rounds+=2;/g' "$arg";;
        debit) sed -i 's/id4_exact_cycles+=debit;/id4_exact_cycles+=debit-1;/g' "$arg";;
        flag) sed -i 's/st->flags=z>>4;/st->flags=(z>>4)^8;/g' "$arg";;
        bias) sed -i 's/const uint64_t bias=~x;/const uint64_t bias=x;/g' "$arg";;
        esac
    esac
done
exec "$REAL_CC" "$@" -DID4_AUDIT
WRAPPER
chmod +x "$d/gcc"
for mutant in rounds debit flag bias; do
    status=0
    MUTANT=$mutant PATH="$d:$PATH" "$d/checks" --audit --quick --shard 1 2 > "$d/out" 2>&1 || status=$?
    test "$status" = 1
    case "$mutant" in
        rounds) expected='native debit';;
        debit) expected='exact debit';;
        flag) expected='state mismatch'; grep -F 'mode=exact n=36 ' "$d/out";;
        bias) expected='state mismatch'; grep -F 'mode=exact n=33 ' "$d/out";;
    esac
    grep -Fx "FAIL carry case=2 $expected" "$d/out"
done
```

The first two mutations preserve all architectural state and corrupt accounting alone. The third toggles the overflow flag on region exit. The fourth changes the starting phase used for borrow counts.

### Sanitizer configuration

To test the generated code as well as the driver, add `-O1 -g -fno-omit-frame-pointer -fno-pie -no-pie -fsanitize=address,undefined -fno-sanitize-recover=all` after the runner's optimization flags. Append `-O1 -g -fno-omit-frame-pointer -fsanitize=address,undefined -fno-sanitize-recover=all` to the initial audit wrapper's GCC command. The shared objects retain `-fPIC`. Use `ASAN_OPTIONS=detect_leaks=0:halt_on_error=1` with `--quick --audit`. This configuration leaves leak detection outside the tested scope.

## Validation results

Both audited shards passed using GCC 14.2.0 on Linux. These SHA-256 digests identify the sources used in the validation run.

```text
0da4341d3976e8e2070b68eebcefc50a18a6b18ad16496569a572bc562e036c4  experiments/v3.5/checks.c
7693f072f72a5cba387c11e270c6d49d015c4e767396ef3cc12ca021377eddc0  layer4/carry.h
a7f2bcff2fb669a8ba929781a791bfdcf138cbb908fb155b21db4005942f03d2  layer4/jit_compiler.h
95e5d1d29642df183e2dc4682c7c0b2a1c5613f1e30d9c9cb4c174b54a6bbb4d  layer4/linear_exact.h
5e88bbb75c9217e62cb7cb17f02aacbce9bcdb914a481fc548d3f02e65ac9245  layer4/packed_loop.h
82413db7e38338c6142bf8c9a76d2c44ec34e6c6dd76d214de3694edf7fdbe9b  layer4/jit_compiler.c
feab703f37caf8b536998dd731979bbb9bf8bb0cdc14f09bcb6a8a52a0b2cb3f  include/id4_state.h
```

| Audited run | Increment and additional fixtures | Decrement | Combined |
|---|---:|---:|---:|
| Canonical layouts | 91 | 91 | 182 |
| Wrong-source guard probes | 21,840 | 21,840 | 43,680 |
| Exhaustive starting words | 65,536 | 65,536 | 131,072 |
| Native endpoints | 2,003,343 | 2,230,939 | 4,234,282 |
| Native endpoints from two calls | 240,402 | 240,480 | 480,882 |
| Exact endpoints | 2,016,681 | 2,244,007 | 4,260,688 |
| Exact endpoints from two calls | 250,203 | 250,281 | 500,484 |
| Large-budget probes | 3,267 | 3,267 | 6,534 |
| Reference instruction steps | 58,806,509 | 56,989,017 | 115,795,526 |

The endpoint rows include their two-call subsets. A large-budget probe is one starting state and one budget, checked once directly and three times with cuts. Counts include repeated states and correlated tests. The reference step total includes an instruction calibration in each shard.

An independent tally used $16(w+1)$ starting states per canonical stop sweep. With $L$ the inclusive stop limit, each row contributes $L+1$ direct and $4+\lfloor L/23\rfloor$ split comparisons per mode. The PC and guard sweeps add 512 direct and 512 split comparisons per mode per layout. Each layout adds a medium query. At width four and offset zero each direction contributes 65,536 further direct and split pairs. Large probes contribute $180\cdot36+2\cdot27=6,534$ cases, four exact endpoints per case. The witness and additional fixtures add 11,266 direct and 11,266 split comparisons per mode plus 270 exact probes. These counts agree with both shards.

The uninstrumented quick pass and the ASan/UBSan quick pass with audited generated code each passed 478,700 native endpoints, 480,050 exact endpoints and 270 large-budget probes. The sanitizer run covered the harness, the compiler and generated modules. All four deliberate mutations produced their designated diagnostics. The previous dispatcher failed the resumed-coverage probe with the same uninstrumented test driver.
