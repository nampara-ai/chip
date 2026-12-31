# Independent cascade validation

The [driver](cascade_validation.py) checks the frozen v3.6 compiler on all 28 cascades in the post-freeze [challenge set](challenge.json), the mixed-radix timer, Mix32, both 12-bit register counters and the archived 24-byte witness. Its predictions use the structure of the test programs. These formulas live in the laboratory. The [engine](../../layer4/cascade.h) derives its tables solely from guest instructions.

The run checks the [freeze manifest](FROZEN.json) before and after testing. It also reproduces the challenge bytes from their published seed. Run from the Hyper-ID4 directory with Python 3 and GCC.

```sh
python3 -B experiments/v3.6/cascade_validation.py
```

The [log](cascade_validation.log) records the compiler revision, source hashes, query and answer digests, and discrepancies from deliberate faults. [The C harness](cascade_validation.c) requires the actual JIT to export a cascade plan at the specified header for every full-module test.

## Independent clock model

Number the fields in execution order. For a proposed block of complete rounds write $n$ for its length, $n_i$ for the number of visits to stage $i$, $N$ for the sum of all visits, and $L$ for visits to the final stage. The first field receives $n$ visits. The updates below supply the visit count for the next field.

* In the permuted and register chains a plain field started at $x$ advances by signed step $s$ modulo 16. After $k$ visits its value is $(x+ks)$ modulo 16. A zero test emits exactly on the positive integers $j$ satisfying $sj=-x$ modulo 16. Divide by the greatest common divisor of $s$ and 16 when it divides $x$, solve the reduced congruence, then count that arithmetic progression through $k$. Otherwise the count is zero.
* For an addition carry, the quotient in Euclidean division of $x+ks$ by 16 counts overflows. With a negative step that quotient counts the negative of the borrows. A subtraction carry is set on a visit without a borrow. The down counter propagates a borrow.
* A permuted chain can contain an XOR before its arithmetic update. The reference constructs powers of that single 16-element transformation by doubling. Each pair of adjacent blocks composes the value maps and adds their zero counts at the correct intermediate value. Induction on the bit index gives the transformation and count for every requested block.
* In a reloaded subtraction stage, let $d$ be the positive decrement and $r$ the reload value. The first underflow comes on visit $a=1+\lfloor x/d\rfloor$. Later underflows are spaced by $p=1+\lfloor r/d\rfloor$. For $k<a$ the answer is $x-kd$ with zero events. Otherwise divide $k-a$ by $p$ to obtain quotient $q$ and remainder $v$. There are $1+q$ events and the field ends at $r-vd$. This includes initial values above the reset digit.
* The history programs increment the shuffled driver word modulo its width. Recover the auxiliary digit by applying its shift and Boolean combination to at most the last four taps. A bit of prior auxiliary state moves one position per update or disappears. No Boolean operation in these fixtures can move that bit back. A four-position shift through a nibble removes every such path. The taps come directly from successive additions to the original packed driver.
* In the witness the last digit visits the map $x\mapsto((x\mathbin{\mathrm{XOR}}1)+1)$ modulo 16. Even values advance by two, odd values stay fixed. The first three fields form an ordinary increment chain.

A return from stage $i$ in the RAM chains costs $i+1$ backward jumps, with one additional jump in the history family. Each visited field contributes one jump to the return, so the ordinary jump total is $N$. Count the remaining instructions directly. For example, each reload visit uses a load, subtraction, branch and store. Underflow also executes a reload and a forward jump, with the forward jump omitted on the final stage. There are $N-n$ underflows before the final stage. Write $e$ for underflows at that final field.

| Family | Independent total clocks |
| --- | --- |
| Permuted | $6N-L$ |
| History, including Mix32 | $8n+5N-L$ |
| Reload, including timer | $5N+2(N-n)+e$ |
| Register chains including Counter12 | $2N+n-L$ |
| C12 down | $2N$ |
| Witness | $5N+L$ |

These prices are strictly increasing because each complete round consumes positive time. The oracle assembles the largest affordable round count one bit at a time using Python integers, then checks affordability and the unaffordability of one further round. It computes the driver state immediately before the final affordable round and reconstructs any auxiliary digit at that point. The [Python ISA](../../reference/ID4-3G/verify/id4.py) executes the final round and remaining clocks, or the entire short request when no round completed. This recovers scratch values, registers, flags, memory and PC. The predicted analytical ledger separately reserves the suffix specified by the [cascade contract](Cascade.md). A reset or interior start pays the scalar prefix through the next header.

## Numerical checks

* All 7,471 full-module comparisons matched every architectural field, the analytical round count and the clock debit. The 28 fresh programs contributed 6,342 comparisons. Of 1,626 requests at $2^{64}-1$ clocks, 1,386 came from fresh programs. Every ROM received a maximum-budget request from reset, 25 distinct header states and several interior states. Header inputs exercise all 16 digit values, all flag values and additional seeded driver words with the required guarded registers. Other stops include the clocks immediately surrounding distant round boundaries.
* The Python ISA independently checked the oracle at 3,304 short or witness stops. The four witness stops include clock 21,849 and the later reconvergence. The large-budget oracle uses the exact arithmetic above.
* The table inspector extracted 229 stages and all 3,664 generated orbit records, including 804 with a transient. Each stage was stepped in the Python ISA for every input digit and every initial flag combination, with sampled scratch and external fields. That gives 58,624 stage traces. The inspector verified all 45,476 stored transitions, the initial values, uniqueness, successor links, clock differences and event differences including the wrap to the transient endpoint. The final link uses the stored lap totals. Together these checks establish equality of the recorded local trajectories with the observed transitions for all visit counts by induction. The independence of each stage from unsampled external state uses the classifier restrictions in the cascade proof.
* The driver checked 214,500 pairs of read and apply calls on emitted summaries. Both calls must give the same exact price. A read must preserve the entire input word. Application must update the expected fields while preserving all others. The corpus contains 9,075 prices above the 64-bit range. A trial traversal count can be far larger than a clock budget can buy. Those comparisons use both halves of the 128-bit result.
* The same campaign checked 41,250 positive-budget direct region calls, including stops around transient and lap boundaries. The release and sanitized emitters agreed byte for byte. Generated helpers passed in release and with AddressSanitizer and UndefinedBehaviorSanitizer. LeakSanitizer was disabled. The full production JIT comparisons here use the release build.

## Tests of the instruments

The driver compiles 20 altered generated functions in a temporary directory. Every fault must change its designated numerical output. Compilation errors, timeouts and short output fail the campaign. The controls corrupt prefix and lap event counts, transient division, residue indexing, clock components, three width conversions, table selection, field order, a stored digit, value indexing, field masking, read purity, history length, final replay and both accounting counters.

Shortening the history suffix by one round produced 320 state mismatches on probe10. Removing final replay produced 615 state mismatches on the witness. A faulty clock counter and a faulty round counter each caused 1,150 ledger disagreements with every state still correct. A preliminary table-swap control used probe01, whose first two fields both subtract the same step. The swap changed prices and endpoints while preserving the updated driver word. The final word-specific control uses probe03, whose second field also applies XOR.

For a corrupted function the residual length can become enormous. The harness records a long tail above 8,192 clocks and omits its scalar replay. Such a case gets no state-mismatch credit. Each mutation still requires a discrepancy in its designated output. The independent expected residuals are checked against the bound before any C comparisons.

These checks concern this frozen source and its explicitly listed programs. The analytical derivations justify the family formulas. The C tests sample compiler behavior and cannot establish equivalence of arbitrary compiler output on every ROM. Throughput measurements are separate.
