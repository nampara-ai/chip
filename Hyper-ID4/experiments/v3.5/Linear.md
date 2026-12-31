# Exact evaluation of affine regions

`jit_compile_exact` can derive a closed recurrence directly from the symbolic one-round wiring. `layer4/linear_exact.h` reads the gate graph, output wires and guarded entry. It works on balanced loops with data-dependent branches. The canonical `lfsr32` loop yields 32 recurrent bits. The generated table for that region occupies 16,896 bytes before any host compiler transformations.

The public result is the state at the requested guest clock, including RAM, registers, flags and PC. Intermediate states inside the matrix calculation are private. This optimization assumes an immutable ROM and uninterrupted deterministic execution between observations. Split the call at each observation or external state change. Instruction traces, side effects outside `Id4State` and wall-clock correspondence to a physical chip lie outside this contract.

## Proof of the transformation

**Premises.** The balanced-region planner establishes a fixed cost \(L>0\), return to the same PC and a one-round function \(F\) on 64 RAM bits, 16 register bits and four flag bits. Its symbolic merge of branch arms \(u,v\) with predicate \(p\) is \(v\oplus(p\land(u\oplus v))\). Substituting 0 and 1 for \(p\) gives the two instruction paths. The entry checks the upper flag bits and register assumptions. The planner removes written registers from these assumptions. The affine pass additionally requires each guarded register's output wire to equal its assumed constant bit. Every instruction preserves the four-bit flag domain. Thus the same premises hold on each return.

**Projection.** Call output \(i\) an identity if its wire is precisely input \(i\). Take the union \(S\) of all input coordinates reachable by walking backwards from every other output. This walk includes predicates and all data inputs of merged outputs. Every selected coordinate's next value is either its own input or a function of \(S\). Therefore there is a function \(T\) with

\[
P_S F(z) = T(P_S z).
\]

Here \(P_S\) gathers the bits of \(S\) in ascending state order. The selection can include an unchanged input that drives another output.

**Admission.** Require \(1\le |S|\le64\). The compiler labels each selected input by a unit vector, each literal by a constant, and each XOR of known affine forms by the XOR of their coefficients and constants. Other gates and their XOR descendants carry an invalid marker. Earlier simplifications may already have eliminated constant AND and OR gates. A selected output with an invalid label forces fallback. Induction on gate index establishes the accepted form \(T(x)=Ax\oplus b\) over \(\mathrm{GF}(2)\). A nonlinear output such as a zero flag can remain outside \(S\) when its next-round value never feeds a changed output. The pass accepts singular maps too.

**Exponentiation.** The table stores the columns of \(A\) followed by \(b\). Squaring a row of the table yields the next row by

\[
T(T(x))=A^2 x\oplus A b\oplus b.
\]

Each column of \(A^2\) is the XOR of columns indexed by the set bits of the corresponding column of \(A\). The offset uses the same operation on \(b\), then XORs \(b\) once. Row \(i\) therefore represents \(T^{2^i}\). Applying rows for the set bits of \(m\) evaluates \(T^m\) by composition of powers. The table has 64 rows. The offset occupies a separate word even at width 64.

**Full state reconstruction.** Write the remaining budget at the header as \(C=qL+r\), with \(0\le r<L\). For \(q\ge2\) set \(m=q-1\). Replace the selected bits by \(T^m(P_S z)\), keeping all other bits in the temporary state \(w\). Then \(P_S w=P_S F^m(z)\). Every identity outside \(S\) also agrees because it stayed constant. All other outputs of \(F\) depend exclusively on \(S\) and guarded constants. Consequently

\[
F(w)=F(F^m(z))=F^q(z).
\]

The instruction tail receives \(C-mL=L+r\). It executes that final whole round and the requested partial round, reconstructing discarded flags and registers before the stop. Smaller budgets go through ordinary execution. `id4_exact_rounds` increases by \(m\) and `id4_exact_cycles` by \(mL\). The tail contributes to instruction counts.

**Machine arithmetic.** The subtraction of one occurs after the check \(C\ge2L\). The product \(mL\le C\) fits even at `UINT64_MAX`. The planner bounds \(L\) by 256. Every bit index for a word is below 64. A contiguous run of \(k\) gathered bits uses `UINT64_MAX >> (64-k)` with \(1\le k\le64\), including a whole RAM word. Every trailing-zero scan has a nonzero argument. Each outer iteration removes one set bit from \(m\). Each inner iteration removes one set bit from a vector of width \(|S|\). Per query the matrix work uses at most \(64|S|\) column XORs, followed by fewer than \(2L\) individual guest instructions at this header.

## Independent checks for the supplied LFSR

`test_linear.c` computes a second answer using schoolbook carryless polynomial multiplication followed by long division. With the low RAM bit as the constant coefficient, the loop shifts left and folds the old top bit into positions 22, 2, 1 and 0. One round therefore multiplies by \(t\) modulo

\[
p(t)=t^{32}+t^{22}+t^2+t+1.
\]

The checker computes \(t^q\bmod p\) by reading exponent bits from most significant to least significant. For a complete round the new low nibble \(v\) determines `R0`, the zero flag, the carry from bit 0 and the sign from bit 3. The overflow bit and high RAM word persist. The checker uses the scalar ISA for the remaining 0 to 58 instructions. Its long-range recurrence is independent of the compiler's gate graph, matrix and power tables. Scalar calibration and partial tails share the project's ISA implementation.

Starting at PC 9 with seed 2, set \(N=2^{32}-1=3\cdot5\cdot17\cdot257\cdot65537\). The polynomial oracle checks the return at \(N\) and distinct RAM at each \(N/p_i\) for the five prime factors. The least return time divides \(N\) by Euclidean division. Every proper divisor divides at least one of those five quotients. This establishes the round period for that seed. PC 9 occurs once per round, giving a post-setup period of 253,403,070,405 guest clocks. The nine setup clocks precede the orbit.

The basis test queries budgets \(59(2^k+1)\) for \(k=0,\ldots,58\). These cover every power usable by a single unsigned 64-bit budget on this loop. At each power it tests zero and all 32 basis words. For an affine map these inputs determine the offset and every column. The final ordinary round multiplies by \(t\), which has an inverse modulo \(p\) because \(p(0)=1\). Thus a wrong projected result cannot vanish in that round. Random exponents, every partial-round length at the orbit boundary, arbitrary initial PCs, mismatched guards, large split calls and budgets through `UINT64_MAX` exercise the surrounding engine.

The synthetic ROM includes four accepted loops and three fallback controls. The accepted loops combine a high RAM nibble with a register and a carry-dependent output, complement all 64 RAM bits, apply \(v\mapsto\neg(2v\bmod16)\) to a nibble, and toggle a single carry bit. The first, second and fourth settle into cycles dividing two after one round. The third reaches a fixed nibble after four shifts and stable carry after the fifth round. Those identities reduce large budgets to short scalar checks. The fallback controls feed back a nonlinear AND, require 68 input bits, and feed back a nonlinear zero flag.

## Reproduction

Run from the Hyper-ID4 directory. This example uses GCC on Linux. The wrapper adds sanitizers and the instruction counter to the generated shared object. `REQUIRE_AUDIT` makes missing instrumentation a test failure. The harness compares the exact debit and remaining instruction count for accelerated calls with known header budgets.

```sh
set -eu
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
set -- -std=c17 -Wall -Wextra -Wpedantic -Werror experiments/v3.5/test_linear.c layer4/jit_compiler.c -ldl
gcc -O3 -march=native "$@" -o "$d/release"
timeout 90 "$d/release"
gcc -O1 -g -fno-omit-frame-pointer -fno-pie -no-pie -fsanitize=address,undefined -fno-sanitize-recover=all "$@" -o "$d/audit"
export REAL_CC=$(command -v gcc)
cat > "$d/gcc" <<'WRAPPER'
#!/bin/sh
exec "$REAL_CC" "$@" -O1 -g -DID4_AUDIT -fno-omit-frame-pointer -fsanitize=address,undefined -fno-sanitize-recover=all
WRAPPER
chmod +x "$d/gcc"
ASAN_OPTIONS=detect_leaks=0:halt_on_error=1 REQUIRE_AUDIT=1 PATH="$d:$PATH" timeout 90 "$d/audit"
```

Both runs passed 105,984 scalar comparisons, 1,947 basis probes, 25,438 power checks, 9,053 split calls and 37,120 rejection checks. The harness separately flips each of the 96 stored state bits to calibrate the equality predicate. Leak detection was disabled because LeakSanitizer reported an incompatible tracing environment.

## Fault injection

The following six independent mutations each caused a test failure in a disposable copy. The script requires a specific diagnostic for each fault so a compiler failure or timeout cannot count as a detected mutation.

| Fault | First detected case |
|---|---|
| Corrupt the first column of power 58 | `UINT64_MAX` guest clocks |
| Drop the offset term from affine squaring | 63 clocks |
| Overcount the exact debit by one | 118 clocks |
| Omit the R1 entry guard | 4,097 clocks |
| Change the oracle polynomial | Scalar calibration at 59 clocks |
| Ignore flags in the state comparator | Stored bit 88 |

```python
from pathlib import Path
from shutil import copytree, copy
from subprocess import run
from tempfile import TemporaryDirectory

test = 'experiments/v3.5/test_linear.c'
header = 'layer4/linear_exact.h'
mutants = [
    (header, 'columns[j]);', 'columns[j] ^ (uint64_t)(i==58 && !j));', 'Mismatch at'),
    (header, 'next[n] = columns[n];', 'next[n] = 0;', 'Mismatch at'),
    (header, 'id4_exact_cycles+=spent;', 'id4_exact_cycles+=spent+1;', 'Mismatch at'),
    ('layer4/packed_loop.h', 'if (r->guard[i] >= 0)', 'if (i != 1 && r->guard[i] >= 0)', 'Mismatch at'),
    (test, '0x100400007', '0x100400005', 'Polynomial calibration failed'),
    ('include/id4_state.h', ' && a.flags == b.flags', '', 'State equality missed bit'),
]
with TemporaryDirectory() as path:
    root = Path(path)
    for name in ['include', 'layer4']:
        copytree(name, root/name)
    (root/test).parent.mkdir(parents=True)
    copy(test, root/test)
    for rel, old, new, diagnosis in mutants:
        src = root/rel
        clean = src.read_text()
        assert clean.count(old) == 1
        src.write_text(clean.replace(old, new))
        run(['gcc', '-std=c17', '-O2', root/test, root/'layer4/jit_compiler.c', '-ldl', '-o', root/'check'], check=True)
        out = run([root/'check'], capture_output=True, text=True, timeout=60)
        assert out.returncode == 1 and diagnosis in out.stderr, out
        print(rel, old, out.stderr.splitlines()[0], flush=True)
        src.write_text(clean)
```

These checks cover specific failure modes. The proof assumes the one-round lowering, instruction semantics and host C implementation. The experiments compare software models and generated code. Physical-chip equivalence requires its own hardware evidence.
