# Carry and borrow regions in Hyper-ID4 v3.5

## Claim and observation boundary

Fix an immutable 256-byte ROM. Let $F$ execute one ID4 instruction on the 92 architectural bits comprising the PC, four nibble registers, four flags and sixteen RAM nibbles. Starting from architectural state $S$ at a certified region head, either implementation together with dispatch and tail execution returns $F^B(S)$ for a supplied cycle budget $0 \le B < 2^{64}$, including budgets ending inside an instruction sequence. This statement assumes the surrounding dispatcher and one-instruction tail implement the ISA. The argument below proves the region substitution. [proof.py](proof.py) checks arithmetic lemmas mechanically and tests how [carry.h](../../layer4/carry.h) implements them.

A **round** runs from the head through the instruction immediately preceding its next visit. Native execution updates the packed word once per complete optimized round. Exact evaluation solves for the number of affordable rounds and computes their endpoint in one modular update. Both charge the guest's actual cycle costs. Report native throughput and exact query latency separately. Only the native loop performs each round's state transition in turn.

## What qualifies

The classifier accepts a contiguous range of $n$ RAM slots starting at $b$, where $4 \le n \le 16$ and $0 \le b \le 16-n$. The least significant nibble occupies slot $b$. At entry the PC must equal the head. The dispatcher tests that the source register equals one, the flags fit four bits and the budget covers the most expensive round. The optimized routine requires all three tests to pass. A failed guard leaves execution with the ordinary dispatcher.

Each stage $j$ has the following structure.

1. Load RAM slot $b+j$ into R0. Apply `ADD R0,Rs` or `SUB R0,Rs`, then store R0 to that same slot. All stages use the same operation and the same source in R1 through R3.
2. Optionally execute `NOT R0` after the store.
3. At a nonfinal stage, use `JZ` or `JC` to select either the next stage or a return path. The final stage has an unconditional jump. Return paths contain only unconditional jumps and NOPs, ending at the head. An immediate return has zero additional instructions.

The classifier decodes PC offsets modulo 256. It rejects reused stage bytes, overlapping stage and return code, a return walk exceeding the 255-step limit, a path cost above 255, or a branch whose successor differs from the required successor on any of the 16 digit inputs. Shared return suffixes are allowed. The bounded walk detects a closed return loop because the PC sequence there is deterministic.

### Why sixteen cases are exhaustive at one stage

Let $a$ be the original digit, $s=+1$ for addition and $s=-1$ for subtraction, and $y=(a+s)\bmod 16$. The store writes $y$. R0 at exit is $r=y$ or $r=15-y$ with the optional complement. The flag encoding is $Z+2C+4N+8V$.

| Operation | Carry flag $C$ | Overflow $V$ | Continue if a higher stage exists |
|---|---|---|---|
| Add one | $[a=15]$ | $[a=7]$ | $a=15$ |
| Subtract one | $[a\ne0]$ | $[a=8]$ | $a=0$ |

In both rows $Z=[r=0]$ and $N=[r\ge8]$. The complement preserves $C,V$. Thus addition can propagate on a taken `JC` with either complement setting or a taken `JZ` without the complement. Subtraction can propagate on a falling-through `JC` with either setting or a taken `JZ` with the complement.

The load overwrites incoming R0. Arithmetic consumes the loaded digit and the guarded one, then overwrites every flag. The remaining operations depend exclusively on these results and the PC. Every other register is preserved and every other RAM slot remains untouched at this stage. This dependency argument makes one assignment of the unused inputs sufficient for each $a$. The classifier can tabulate the exact exit byte $16\,\mathrm{flags}+r$ as `finish[j][a]`. A wider grammar would require a fresh dependency argument.

Let $c_j$ equal the instruction count through stage $j$ including its branch, plus its return length. For any path ending there, earlier stages took the unique continuation edges. Thus its cost equals $c_j$ regardless of the digit values. Each $c_j$ lies in $[1,255]$. The proof allows arbitrary ordering of these costs.

## One round

Define $M=16^n$, $x=\sum_{j=0}^{n-1} a_j16^j$ and terminal depth $d$ indexed from zero. The round visits stages 0 through $d$. For addition, every lower digit below $d$ is 15 and becomes zero. For subtraction, each such digit is zero and becomes 15. The digit at $d$ changes by $s$ modulo 16. Higher digits stay fixed. The lower-digit change has magnitude $\sum_{j<d}15\cdot16^j=16^d-1$ with sign opposite to $s$. Combining it with the terminal change gives

$$
x'=(x+s)\bmod M.
$$

A terminal wrap requires $d=n-1$ and contributes an extra multiple of $M$, so the identity includes all-ones addition and all-zero subtraction.

Set $w=\operatorname{NOT}(x)$ for addition, $w=x$ for subtraction, and $z=w\mathbin{\mathrm{OR}}2^{4(n-1)}$. Every lower propagating digit contributes exactly four zero bits in $w$. A nonpropagating digit contains at least one set bit. The sentinel forces the first bit in the highest digit to one even on full wrap. Therefore

$$
d=\left\lfloor\operatorname{ctz}(z)/4\right\rfloor,\qquad 0\le d<n.
$$

The sentinel also ensures a nonzero input to `__builtin_ctzll`. Bits above the field cannot affect the result. All shifts on 64-bit values are at most 60. The mask `UINT64_MAX >> (64-4*n)` permits $n=16$ with a zero shift. Unsigned 64-bit addition and subtraction followed by masking implement reduction modulo $M$ because $M$ divides $2^{64}$. Extracting the field by a right shift and mask, then replacing just those bits, preserves both surrounding RAM ranges.

At the next head the new R0 and flags depend solely on the last stage. For any positive number of complete rounds, undo one word update from the final word to recover the last pre-round word $p=(x_{\rm final}-s)\bmod M$. Compute $d$ from $p$ and select `finish[d][(p >> (4*d)) & 15]`. Earlier stages never touched that digit. R1 through R3 retain their entry values, so the guard holds again. This proves reconstruction of the full architectural state.

## Native loop and exact cost

Write $D(t)$ for the depth of the round starting at $(x+st)\bmod M$, with $t$ counted from zero. Let

$$
C(k)=\sum_{0\le t<k} c_{D(t)}.
$$

At the native loop's $k$th completed round the packed word is $(x+sk)\bmod M$ and the budget remaining is $B-C(k)$ by induction. The entry and loop tests require at least $\max_j c_j$ available before subtracting the next cost. Each iteration spends at least one cycle. The loop always terminates, and the remaining budget may cover more short rounds. The ordinary tail handles every remaining instruction.

### Counting threshold crossings

For $1\le i<n$ set $P_i=16^i$. A round reaches stage $i$ exactly when all lower $i$ digits propagate. Modulo $P_i$ this requires $x+t\equiv P_i-1$ for addition or $x-t\equiv0$ for subtraction. These residues are valid across arbitrarily many full wraps since $P_i$ divides $M$. Define

$$
a_i =
\begin{cases}
x\bmod P_i & s=+1,\\
P_i-1-(x\bmod P_i)& s=-1,
\end{cases}
\qquad
H_i(k)=\left\lfloor\frac{k+a_i}{P_i}\right\rfloor .
$$

Since $0\le a_i<P_i$, $H_i(0)=0$. Its difference $H_i(k+1)-H_i(k)$ is one exactly when $(k+a_i)\bmod P_i=P_i-1$, the required propagation condition in either direction. This establishes $H_i(k)=\sum_{t<k}[D(t)\ge i]$ by induction. In C, masked `~x` supplies the subtraction residue.

For any fixed depth $d$, $c_0+\sum_{i=1}^{n-1}(c_i-c_{i-1})[d\ge i]=c_d$ by cancellation. Summing over the $k$ rounds gives the exact integer formula

$$
C(k)=k c_0+\sum_{i=1}^{n-1}(c_i-c_{i-1})H_i(k).
$$

Its forward difference is $c_{D(k)}>0$ even when a later return path is cheaper. As a period check, the packed word has least round period $M$. After the first completed round the other outputs at the head are functions of the current word and preserved inputs. The least cycle period of this recurrent head state is $C(M)=Mc_0+\sum_{i=1}^{n-1}(c_i-c_{i-1})M/P_i$. The head is visited exactly once per round. Initial R0 and flags may introduce a transient.

### Budget inversion and widths

The exact kernel searches for the unique $K$ satisfying $C(K)\le B<C(K+1)$ over mathematical integers. Start at `lo=0`, `hi=floor(B/min(cost))` and `debit=0`. The search maintains $0\le\mathrm{lo}\le K\le\mathrm{hi}$ and $\mathrm{debit}=C(\mathrm{lo})$. Its midpoint is

$$
k=\mathrm{lo}+\left\lfloor(\mathrm{hi}-\mathrm{lo})/2\right\rfloor+1 .
$$

When the bounds differ, $\mathrm{lo}<k\le\mathrm{hi}$, including the full unsigned 64-bit range. If affordable, assign `lo=k` and `debit=C(k)`. Otherwise assign `hi=k-1`. Either update reduces the interval width to at most half the old width rounded down. At most 64 iterations suffice. Entry guarantees $K\ge1$, so last-round reconstruction is valid. The remainder $B-C(K)$ is strictly below the next cost.

The widest $P_i$ is $2^{60}$. The numerator $k+a_i$ can exceed $2^{64}-1$ and stays below $2^{65}$. Widening **before** addition to unsigned 128 bits is essential. Every quotient lies in $[0,k]$. With signed 128-bit products, the sum of absolute term magnitudes, which bounds every partial sum as well, is at most

$$
(255+15\cdot254)(2^{64}-1)<2^{76}.
$$

Signed arithmetic accommodates negative differences. The debit conversion to 64 bits follows the affordability check, so the subtraction is defined. The comparison with `cycles` fits in signed 128 bits. All bounds refer to one call.

## Arbitrary stops and interventions

The [dispatcher](../../layer4/packed_loop.h) resumes at the head after either optimization, with the budget reduced by the proved debit. A zero remainder returns immediately. A positive remainder runs through the [instruction tail](../../layer4/jit_compiler.c) with one decrement per instruction, preserving the PC even on a final taken branch. Short budgets and calls starting elsewhere use ordinary execution until a guard can be taken. For example, a call stopping between the store and complement must expose the stored digit, the pre-complement R0 and the corresponding flags.

For a fixed ROM, $F^{a+b}(S)=F^b(F^a(S))$. Thus a caller may choose any observation cycle, read the returned state, modify it and resume. Rechecking the entry guard is essential after such a modification. A changed ROM requires the corresponding compiled module. This contract assumes a deterministic transition and exclusive access during a call. A trace, an asynchronous device or a timed intervention requires observation boundaries at the events or additional modeling. An ISA equivalence result covers the specified architectural state. Physical timing, analog behavior and silicon validation require separate evidence.

## How to reproduce the checks

Run from the Hyper-ID4 directory with Python 3, GCC and a shared Z3 library discoverable as `z3` or `libz3.so.4`. The optional destination must be new.

```sh
python3 -B experiments/v3.5/proof.py
python3 -B experiments/v3.5/proof.py --emit /tmp/id4-v35-smt
```

The script uses Z3's C interface via `ctypes`. Every query first requires satisfiable premises. It then asserts the negation of the claimed identity. The expected second response is `unsat` on a clean query or `sat` for an intentional fault. Each exported SMT-LIB file is self-contained for replay. Unknown results, timeouts, malformed responses, duplicate labels and missing check groups fail the run.

| Obligation | Clean | Deliberate faults with counterexamples |
|---|---:|---:|
| Digit arithmetic and flags | 4 | 4 |
| Ripple update, sentinel, depth, final digit and inverse | 26 | 8 |
| Unbounded integer crossing count, base and induction step | 30 | 2 |
| 128-bit quotient against whole chunks plus one residue crossing | 30 | 2 |
| Field extraction and RAM replacement at every offset | 91 | 1 |
| Cancellation and positivity for symbolic costs | 13 | 1 |
| 64-bit midpoint and interval shrinkage | 1 | 1 |
| **Total** | **195** | **19** |

The ripple model uses independent five-bit digit operations with the high bit controlling propagation. A bit-by-bit priority selection models `ctz`. Injected errors include a missing sentinel, the wrong depth scale, a reversed update, selecting the post-round digit, dropped flags, an off-by-one residue, a narrowed addition, a corrupted mask, a strict threshold and a stalled midpoint. Six fabricated invalid solver transcripts exercise the response checker.

Additional executable checks connect the arithmetic to source code.

- The [Python ISA](../../reference/ID4-3G/verify/id4.py) runs 3,072 stage cases over all digit values, incoming flags, source registers, signs and complement settings. The truth tables identify all six valid branch and polarity combinations.
- GCC compiles the actual classifier. Four branch forms, 91 width and offset combinations, three source registers and two head addresses including PC wrap give 2,184 ROMs. The script checks guard, costs, exit bytes and covered PCs against separately generated expectations. It requires rejection of 11 malformed ROMs, then injects four C source mutations in temporary copies to verify detection of guard, cost, terminal-result and branch-check faults.
- The actual exact emitter generates 78 kernels with synthetic cost tables, including alternating 1 and 255 in both orders and a rare increase at the highest digit. For 3,822 budgets and initial words, a Python integer oracle counts first occurrences, groups rounds by **exact** terminal depth and checks affordability on both sides of the returned count, the debit and the RAM result. These synthetic tables stress the arithmetic outside the usual ROM cost distribution. They use placeholder exit tables and exclude R0 and flags from this particular test. Deliberately narrowing the emitted addition produces 108 discrepancies in this set.

The SMT obligations concern the mathematical models. The induction arguments join those lemmas. The source checks sample real C behavior. The solver, compiler, interpreter, model translations and ISA specification remain trusted components. The query digest identifies the generated problems. It supplies a reproducibility check only. This proof applies to carry and borrow regions. See [Linear.md](Linear.md) for the affine evaluator and [checks.c](checks.c) for whole-state carry tests.
