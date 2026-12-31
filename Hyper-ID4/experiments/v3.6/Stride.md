# Exact evaluation of modular walks with weighted outputs

The compiler in [stride.h](../../layer4/stride.h) builds one finite index for a qualifying loop. It computes increments of a distributed word, output RAM updates, elapsed guest clocks, and the last complete traversal affordable within a query. A bounded instruction suffix restores the full state at the requested clock.

## Certificate extracted from a ROM

The following argument uses the transition semantics of [id4_step](../../include/id4_state.h). Its conclusion concerns the architectural state at a requested stop. External observations of intermediate events require additional stops.

1. Starting at a candidate header, traverse both successors of each conditional and record every register potentially written. A straight reset prefix supplies proposed constants. The dispatcher compares every such retained constant at entry. Any register the region might write loses its entry constant.
2. The loop prefix preceding the first RAM load admits unconditional jumps, no-ops, immediate loads and moves from established values. It must initialize every register the region may write, with the first load supplying R0. Reads of unknown registers fail certification. This makes the prefix independent of the previous round's scratch values.
3. Identify a sequence of distinct RAM digits in access order. Within one digit only R0 can change among the registers. Its first operation loads the local digit and its first store must target that digit. The verifier admits local rereads. It treats condition flags as unknown on entrance except for the carry input of a higher digit. Known flags propagate according to the ISA. Conditional instructions require their tested bit to be known. All four flags must have become known by the store. Subsequent no-ops and unconditional jumps count towards the digit cost.
4. For every value $u$ of that digit and both inputs $e$ to each higher digit, execute the digit in the verifier. The least digit takes $e=0$ and may depend on no incoming flag. Require the same successor for every case, a cost $w_i(e)$ independent of $u$, a constant $a_i$ from the zero case and the identities

$$
u'=(u+a_i+e)\bmod16,\qquad e'=\lfloor(u+a_i+e)/16\rfloor.
$$

5. Define $x=\sum_i16^i u_i$, $s=\sum_i16^i a_i$, $M=16^d=2^w$ for $d$ digits. Induction on the low digits gives $y=(x+s)\bmod M$. After digit $i-1$, the outgoing carry equals the wrap indicator for the low $i$ digits. The verifier requires odd $s$ and at most eight digits.
6. The classifier begins with R0 and every flag unknown. On discovering a new word digit input, restart exhaustive enumeration of all input combinations, up to three digits. A trace may load one extra RAM cell and must write that cell. Every read and write of another non-word cell fails certification. This cell's location is determined before its first read. For each input combination try every one of its 16 possible initial values. Require the same elapsed time and the same additive change modulo 16 across all 16 cases. The result is an event containing clock cost and a vector of 16 nibble deltas. A digit stage and a classifier trace each have a 255-instruction certification bound. Every classifier trace must return to the header.

Untouched registers retain their entry values. The induction above leaves each subsequent stage with the assumed register constants and known carry. The next loop prefix reconstructs scratch registers. The lower digit refreshes all flags and the classifier uses established operands. Thus any two header states agreeing on RAM and unmodified registers yield identical complete states after one full round. During a jump the evaluator may defer scratch registers and flags until that round executes.

## Clock function

For $1\le i<d$ let $m_i=16^i$, $r_i=s\bmod m_i$, and $\delta_i=w_i(1)-w_i(0)$. Put the loop prefix cost, the sum of $w_i(0)$ over every digit and the classifier cost into $F_c(y)$. Put the classifier RAM deltas into $F_b(y)$. The complete event at updated value $y$ has cost

$$
c(y)=F_c(y)+\sum_{i=1}^{d-1}\delta_i[\,y\bmod m_i<r_i\,].
$$

Indeed adding $r_i$ wraps exactly when the new low value is below $r_i$. Every traversal charges a positive integer number of clocks. Define $L$ as the prefix length plus each digit's larger verified cost and the largest classifier cost. Every traversal costs at most $L$.

Odd $s$ makes $q\mapsto sq\bmod M$ a permutation. The iteration $z\gets z(2-sz)$ starting at 1 squares the error $1-sz$. Each iteration doubles the number of guaranteed low zero bits, giving $sz=1\bmod M$. For a state with word $x$ the next updated word has phase $q=xz+1\bmod M$. A full sweep in phase visits every word exactly once. The total output change over a sweep can be nonzero.

In the first $n$ phases starting at zero, the previous low value initially equals $m_i-r_i$. The number of wraps is therefore

$$
W_i(n)=\left\lfloor\frac{m_i-r_i+nr_i}{m_i}\right\rfloor .
$$

This supplies the entire carry correction $\sum_i\delta_iW_i(n)$ at every indexed boundary. It handles the phase-zero wrap.

## Building the index without enumerating every word

Choose a power of two $B=2^b$ for grouping phases. Toggle each classifier input bit at every assignment. A bit that never changes the event can be removed, since sequences of individual toggles generate every variation of those bits. The compiler requires invariance of $F=(F_c,F_b)$ to the low $b$ bits and chooses $b$ at most the number of invariant low bits. The target is $\max(\lfloor w/3\rfloor,w-20)$, subject to $N=M/B\le 2^{20}$. A plan exceeding the table limit is rejected.

Set $f(h)=F(hB)$ for spatial cell $h$ modulo $N$. Contributions combine by integer addition for costs and coordinatewise addition modulo 16 for cells. In temporal block $t$ the phases are $tB+v$ with $0\le v<B$. Define $k_v=\lfloor((sv)\bmod M)/B\rfloor$. Dividing $s(tB+v)$ into high and low parts proves its spatial cell is $st+k_v\bmod N$. Thus the block's contribution before carry corrections is $A(st)$, where

$$
A(h)=\sum_{v=0}^{B-1} f(h+k_v).
$$

For a pitch $P$ dividing $N$, write $D(j)=f(j)-f(j-P)$, with indices reduced modulo $N$. The exact sparse identity is

$$
A(h)-A(h-P)=\sum_{v=0}^{B-1}D(h+k_v).
$$

For every nonzero $D(j)$ add its difference at each $h=j-k_v$. Map those locations directly to temporal table slots $hz\bmod N$. Seed $A(r)$ directly for $0\le r<P$, then integrate the differences along each progression $r,r+P,\ldots$. Every temporal block has one unique spatial cell, so these writes can reuse the same table. A final temporal prefix sum with the carry corrections above supplies a table $T(t)$ of cost and cumulative delta for $tB$ phases. All construction occurs at module load.

The compiler estimates $B(P+\#\{j:D(j)\ne0\})$ for candidate powers of two. Within each aligned interval of constant $f$ it counts differences by interval length for aligned pitches. Pitch 1 requires checking the first cell of each interval. The compiler retains the smallest estimated work among the pitches it tried and rejects estimates above $2^{26}$. Table construction takes $O(N+B(P+|\operatorname{supp}D|))$ work and $16(N+1)$ bytes for the table. Truth tables and generated code occupy additional space.

## Inversion and arbitrary stopping points

Reserve $L$ clocks for restoration. If the supplied budget is at most $L$, dispatch directly to ordinary instructions. Otherwise evaluate weighted events up to the next aligned phase, stopping early if the next event is unaffordable. If alignment succeeds, let $t$ be the starting block and $R$ the remaining budget after reservation and alignment. Set

$$
Q=T_c(t)+R,\qquad k=\lfloor Q/T_c(N)\rfloor,\qquad r=Q\bmod T_c(N).
$$

Binary search gives the unique largest $j$ with $T_c(j)\le r$. Positivity guarantees $j<N$. The jump covers $(kN+j-t)B$ rounds, changes output by $kT_b(N)+T_b(j)-T_b(t)$ and leaves $r-T_c(j)$ usable clocks. The word at this boundary is $s(jB-1)\bmod M$. Consume the affordable prefix of block $j$. It contains fewer than $B$ events. The edges together therefore consume at most $2(B-1)$ weighted events. The compiler records edges as a subset of exact rounds and clocks.

The residual instruction budget lies in $[L,2L-1]$ after a successful entry. It covers at least one full round, giving the scratch-restoration result proved above. Executing all residual instructions yields the specified PC, registers, RAM and flags at any clock. Even a horizon at the unsigned 64-bit limit requires at most 20 prefix comparisons, two bounded edges and the instruction suffix after the index is ready.

### Numeric bounds

The word arithmetic is unsigned and masked to width $w$. The phase and spatial products may wrap at 32 bits because $M$ and $N$ divide $2^{32}$. Prefix carry products fit in 64 bits since $n\le 2^{32}$ and $m_i\le 2^{28}$. The longest round is bounded by $255(1+8+1)=2550$ clocks. Every true prefix cost fits below $2^{44}$. Temporary negative differences and carry corrections use addition modulo $2^{64}$, which recovers the exact positive cost under this bound. $Q$ uses 128 bits. Each nonnegative jump length fits in 64 bits since each round costs at least one clock and the jump is affordable. Each packed nibble operation separates even and odd nibbles into byte lanes. A pair sums to at most 30 and a product after reducing the multiplier modulo 16 is at most 225. Neither value carries into another lane. Inversion and clock comparisons use integer operations throughout.

## Reproduction and independent checks

From the processor directory run

~~~sh
python3 -B experiments/v3.6/stride.py
~~~

The frozen v3.5 histogram fixture supplies the ROM. For this case $s$ is hexadecimal 21221211. Its classifier uses the top two bits of the XOR of updated digits 4 and 7, selecting bin $\min(2,((y\gg18)\oplus(y\gg30))\mathbin{\&}3)$. A round costs 71 clocks less each carry across an internal digit boundary and one additional clock for bin zero. These fixture facts live in the verification code. They give a full word sweep of 301,025,902,064 clocks. The selected index has $B=4096$, $N=1,048,576$, $P=256$ and 768 nonzero differences. Seeding and differences take 4,194,304 event contributions. The table uses 16,777,232 bytes.

The independent large-query oracle in [stride_test.c](stride_test.c) partitions updated words into intervals of length $2^{18}$. Each complete sweep contributes its interval lengths. For a remainder of $n$ rounds from $x$, let

$$
U(b)=\sum_{i=0}^{n-1}\left\lfloor\frac{x+s+is+M-b}{M}\right\rfloor .
$$

Then $U(a)-U(b)$ counts values in $[a,b)$, by taking the difference of the two threshold indicators for each residue. The test evaluates these sums by Euclidean reduction. For a sum $\sum_{i<n}\lfloor(ai+b)/d\rfloor$, strip the integer quotients of $a$ and $b$ first. With $0\le a,b<d$, put $an+b=kd+r$. Count lattice points $1\le j\le k$ with $dj\le ai+b$. For each $j$ there are $\lfloor((k-j)d+r)/a\rfloor$ choices of $i$. Interchanging the summations therefore gives a new sum of length $k$ with slope $d$, intercept $r$ and denominator $a$. When $k=0$ the remainder vanishes, including the case $a=0$. The denominator decreases until termination.

For each large query the oracle checks the reported round count by computing its independent cost, the RAM projection, both edge counters, the suffix bound and the full state after scalar replay. The suite exercises 2,370,752 finite floor sums against direct addition, 32 large budgets including the unsigned maximum, 2,048 short guard and state cases, and 128 starts near phase boundaries. The instrumented generated region additionally checks every indexed cost increment against round bounds, 256 blocks by direct iteration and 12,288 nibble operations. The harness recompiles the emitted region with address and undefined-behavior sanitizers and compares the emitted text from the instrumented planner. It defaults to disabled leak detection because this execution environment runs under tracing. The ordinary integrated JIT and the separately instrumented region have different dispatch harnesses.

The mutation runner changes generated arithmetic and accounting in isolated builds. It requires a reported numerical counterexample for each change. Compilation failures, timeouts and process crashes fail the runner. The proof rests on the finite certificates and algebraic identities above. The test results supply implementation evidence for the exercised cases.
