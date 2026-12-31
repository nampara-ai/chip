# Exact evaluation on a finite weighted graph

[controller.h](../../layer4/controller.h) compiles a first return to a chosen instruction address. The solver accepts a small set of live input fields, an invariant guard and a total, positive-cost transition on that set. It derives all three from the program. The natural unit for the exact benchmark is latency per state query. Hardware timing, peripheral I/O and asynchronous events fall outside this deterministic ISA model.

## How the compiler determines the domain

Fix an entry PC $h$. A traversal begins at $h$ and ends at its first positive return to $h$. Make a graph on the 256 instruction addresses. Each conditional branch contributes both successors. Each other instruction contributes one. Redirect edges entering $h$ to an exit node. Cycles inside this graph are permitted.

The fields are four register nibbles, sixteen RAM nibbles and the four flag bits. The PC is represented by the current node. For each instruction $p$ define a set $R_p$ of input fields used to compute its next PC or assigned values, and a set $D_p$ of fields it assigns.

| Instruction | Inputs | Assigned fields |
|---|---|---|
| NOP, unconditional branch | None | None |
| Add, subtract | Both operands | Destination, Z, C, N, V |
| AND, OR, XOR | Both operands | Destination, Z, N |
| Complement | Destination | Destination, Z, N |
| Left or right shift | Destination | Destination, Z, C, N |
| Immediate | None | R0 |
| Move | Source | Destination |
| Load | Addressed RAM nibble | R0, Z, N |
| Store | R0 | Addressed RAM nibble |
| Conditional branch | Tested Z or C | None |

A preserved flag passes through separately. For example, a shift leaves V untouched. Any subsequent use of V must still be accounted for.

Let $A_p$ contain fields whose incoming values can reach $p$ without assignment on at least one syntactic path. Initialize $A_h$ to all fields, all others to empty. Propagate $A_p \setminus D_p$ by union into each successor until stable. One additional marker bit travels along every edge, so reachable instructions still participate after all original values have been overwritten. Every vertex has at most 25 bit insertions. This monotone process terminates. Induction on path length shows that every actual unassigned incoming value is included.

For reachable nodes, set

$$
D=\bigcup_p D_p,
\qquad
L=\left(\bigcup_p(R_p\cap A_p)\right)\cup(D\cap A_{\rm exit}).
$$

The first union captures reads of original inputs. The final term protects conditional outputs. A nibble written on one branch and left alone on another may still hold its previous value when the traversal finishes.

The shared entry analysis proposes constants for read-only registers from the straight-line prefix. The dispatcher checks those equalities on every entry and requires flags in the ISA range. Only fields in $L$ that receive no writes may be removed by a guard. This condition preserves each checked constant on every return. An arbitrary starting state need satisfy no reset assumption. Failed guards leave ordinary dispatch available.

Write $\pi$ for projection onto the remaining live fields and $b$ for its bit width. The compiler declines widths above 16. For every one of the $N=2^b$ inputs it constructs a representative with the tested constants, PC $h$, and zero elsewhere outside the projection. It interprets each representative with `id4_step_rom`, requiring first return within 255 clocks. A missing return or allocation failure declines the plan. The accepted table stores a successor $T(x)$ and a clock charge $c(x)$, with

$$
1\leq c(x)\leq R=\max_x c(x)\leq255.
$$

## Why the projection suffices

Take two guarded inputs with equal projection. They begin at the same PC. Assume by induction that the PCs and assigned values have agreed through a common execution prefix. Every next input operand either received an agreeing assignment or came from a still-live incoming field. In the second case the field belongs to $R_p\cap A_p$, hence its values agree by projection or guard. The next PC and all new assignments agree. This proves identical paths, first-return costs and assigned values, including when a path revisits an inner node.

At return, each field in $D$ was either assigned identically or preserved along this path. The second case puts the field in $D\cap A_{\rm exit}$, so its incoming values also agreed. Remaining fields pass through unchanged. Thus the first-return result projects to the same successor for all representatives of a given $x$. The transition also preserves every guard. Induction proves that a sequence of table edges computes the correct projected endpoint and elapsed time for any number of traversals.

A further consequence matters when unpacking the result. Fields outside the projection and guards are either never assigned or assigned on every actual first return. Preserving the former in the caller and executing one whole traversal after unpacking reconstructs the full architectural state, including scratch registers and flags. Every further single instruction then starts from the true full state.

## Weighted powers and clock inversion

The module constructor builds arrays for $j=0,\ldots,b$, starting from $P_0=T$ and $W_0=c$. Each row composes the previous row with itself.

$$
P_{j+1}(x)=P_j(P_j(x)),
\qquad
W_{j+1}(x)=W_j(x)+W_j(P_j(x)).
$$

Induction gives $P_j(x)=T^{2^j}(x)$ and $W_j(x)=\sum_{i=0}^{2^j-1}c(T^i(x))$. With $N$ vertices, two of the first $N+1$ visited vertices must coincide. Determinism implies $P_b(x)$ lies on a directed cycle. For each such image, the constructor walks its cycle to record the positive length $s$ and total weight $w$ at all vertices of the cycle. Rotation preserves both sums. Each cycle is walked twice, once to measure it and once to store its measurements. This preprocessing covers disconnected components and transient inputs.

A query at the guarded head with $u\ge R$ reserves $R$ clocks for reconstruction. Let $a=u-R$ be the available evaluation budget.

1. If $W_b(x)\le a$, consume those $N$ traversals and move to $P_b(x)$. From there, consume $\lfloor a_{\rm remaining}/w\rfloor$ complete laps. Each leaves the projected state unchanged and contributes $s$ traversals. The residual budget buys fewer than $s\le N$ traversals.
2. If the initial block of $N$ did not fit, fewer than $N$ traversals fit from the outset.
3. In either case visit $j=b-1,\ldots,0$. Consume a block exactly when its $W_j$ charge fits at the current vertex, updating the vertex and remaining budget together.

For step 3, suppose fewer than $2^{j+1}$ traversals fit. Strictly positive individual charges imply that $2^j$ traversals fit precisely when the current block fits. Taking the block in that case leaves fewer than $2^j$ affordable traversals. This inductive invariant also holds when the block does not fit. For $b=0$ the single-vertex lap already exhausts the affordable traversals.

Let $m$ be the number consumed, $C(m)$ their total cost and $y=T^m(x)$. The result satisfies

$$
C(m)\le u-R<C(m)+c(y).
$$

The exact counters receive $m$ and $C(m)$. The remaining ordinary work lies in $[R,2R-1]$, so it includes a complete traversal for reconstruction. The dispatcher starts at $h$, executes every remaining instruction, and may stop anywhere, including between a flag update and its branch. Calls of at most 32 clocks go directly through the existing instruction path. Entry from another PC may also require an ordinary prefix before the guarded head.

## Bounds

Successor indices fit in 16 bits. All powered costs and cycle weights are at most $255\cdot 65536=16\,711\,680$, fitting unsigned 32-bit storage. Cycle lengths can reach 65,536, so their storage is also 32-bit. Runtime lap multiplication satisfies $qs\le qw\le a_{\rm remaining}$, because every edge costs at least one. Each subsequent debit is guarded by a budget comparison. Total rounds are bounded by total debit, which is bounded by the original unsigned 64-bit query. The reserve is removed before debiting and added back to a remainder no greater than $u-R$.

A candidate uses at most $255N$ interpreted clocks for certification. The module includes $3N$ bytes of base edges as escaped data. It constructs $N(6(b+1)+8)$ bytes of array payload plus any alignment padding, with $O(N(b+1))$ work. Initialization completes during module load. Queries read the tables without modifying them. A query uses at most one lap division and $b$ descending block tests, followed by the ordinary suffix. The planner permits one successful controller per module. Multiple rejected heads can add to compilation time.

## Three existing programs

These measurements of the accepted domains use the [frozen fixtures](../v3.5/roms.json). The expected addresses and field layouts live in the validation harness.

| Program | Head | Projected fields | Guarded registers | Vertices | Maximum clocks | Array payload in bytes |
|---|---:|---|---|---:|---:|---:|
| Shift8 | 6 | RAM 0 and 1 | R1, R2 | 256 | 17 | 15,872 |
| Slew | 4 | R0, R1, R2 | R3 | 4,096 | 9 | 352,256 |
| Fork16 | 5 | R0 through R3 | None | 65,536 | 6 | 7,208,960 |

## Reproduction and controls

From `Hyper-ID4` run

```sh
python3 -B experiments/v3.6/controller.py
```

[controller.py](controller.py) builds [controller.c](controller.c) against the actual compiler. It runs release, generated-code audit and combined AddressSanitizer and UndefinedBehaviorSanitizer passes. The sanitizer flags cover the host and the generated shared modules. This execution environment blocks the process tracing needed by LeakSanitizer. The runner defaults to `ASAN_OPTIONS=detect_leaks=0` for the sanitizer pass. An explicit setting in the caller takes precedence.

The harness imports the independent unpacked [v3.5 instruction model](../v3.5/checks.c) and its one-bit comparator challenges. Calibration compares 1,048,576 instruction cases against the production stepper. A further 1,048,576 cases perturb all undeclared inputs together and check the next PC, assigned values and preservation of the remaining fields. These perturbations challenge the implementation of the field rules. The argument above rests on the ISA semantics and the fixed point.

For each projected input, the test explicitly varies other fields, independently computes the next vertex and cost, and checks the emitted module at every stop from zero through $2R+40$. For distant queries the oracle records actual full states and scalar clock positions at successive returns through the first repeated full state. A hash collision requires equality of all fields before any repeat is accepted. The oracle reduces distant positions by that measured full-state period and binary searches its recorded clock positions. It executes the final partial traversal with the independent decoder. Each projected input receives stops immediately before, at and after the budget needed for the $N$-edge block plus the reserve, and at the maximum unsigned 64-bit budget. Additional cases exercise every power-of-two clock boundary, weighted block boundaries, irregular splits, guard failures and arbitrary incoming PCs and flags. Nonzero distant queries include one-step continuity of the oracle and a split through the generated dispatcher.

The runner also builds nine individually modified copies of emitted C for these existing programs. The faults affect input projection, block cost, cycle weight, selected successor, tail length, exact debit, exact round count, entry guard and ordinary instruction count. Each must fail with its designated state or accounting diagnostic. Build failures, crashes and timeouts fail the runner. This tests the sensitivity of specific checks. The finite-domain proof, compiler implementation, independent decoder and generated machine code remain separate sources of potential error.
