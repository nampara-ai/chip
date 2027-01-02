# Signal test protocol

Run `node lab/signal.js KEY` from Concord with 32 lowercase hexadecimal digits. Reserve the all-zero key for development. Fix the compiler, driver and protocol before supplying the blind key. The [driver](../lab/signal.js) evaluates indices 0 through 35 in order. It writes one deterministic JSON document. It records each refusal and counts every graph in the denominator. Any answer mismatch or missed control aborts the run.

## Draws

For each index the generator draws successive 32-bit big-endian prefixes of SHA-256 on the UTF-8 string `signal|KEY|index|serial`. Serial numbers start at zero per graph. Taking each prefix modulo the requested range gives reproducible choices with a small sampling bias. Each input digest covers the program, entering state and private construction data. Each answer digest binds the reference outputs and applicable extra controls. Digests use JSON in construction order with decimal BigInts suffixed by n.

Each graph has five or six external XOR inputs. Each targets a distinct digit in a shuffled block of one or two digits. For a mask $v$, set $h$ to the bit length of $v$ modulo eight, with $1 \le h \le 3$. The rows for a block use arbitrary affine biases and dense coefficients from every other block, all odd multiples of $2^h$. The compiler receives the physical program and state. The reference retains the block partition.

| Indices | Receiver | Sources |
| --- | --- | --- |
| 0 through 7 | One row every tick | Cycles of two to four rows |
| 8 through 15 | One row every two to seven ticks | Cycles of two to four rows |
| 16 through 23 | Two to four rows per cycle | Cycles of two to four rows |
| 24 through 35 | One row every 850,000,000 through 949,999,999 ticks | One row each, with selected strides near the receiver delay |

Each ordinary source has a distinct prime cycle length and a separate distinct prime selector divisor. One or two rows emit each cycle. Initial pulse counts exceed the safe integer range for JavaScript numbers. Indices congruent to zero or one modulo four force the first delivery on every wire at tick one along with a receiver completion. The remaining graphs sample ages and selector phases.

## Independent clock and response calculation

Rotate each row list to the entering row. Divide elapsed ticks plus entering age by the sum of the row delays. The quotient gives whole laps. Prefix sums at most the remainder give additional completions, pulses and residual age. For a selector with divisor $d$, phase $p$ and entering pulse count $c$, selected pulse ordinals start at $d-((p+c)\bmod d)$ and increase by $d$. The wire count increment for $n$ pulses is

$$
\left\lfloor\frac{p+c+n}{d}\right\rfloor -
\left\lfloor\frac{p+c}{d}\right\rfloor.
$$

A watch shortens the horizon through the first emitting completion of the watched machine. The calculation includes every simultaneous row and delivery. Rows precede deliveries. Source payloads are empty. Each wire affects a different physical digit.

The additive change at an XOR event is

$$
(x\mathbin{\mathrm{XOR}}v)-x = v-2(x\mathbin{\mathrm{AND}}v) \pmod {16}.
$$

It depends on $x$ modulo $2^h$. The dense external coefficients vanish at this precision on every digit in the target block. Thus the event correction is determined by an independent machine of at most 64 states driven by its own wire and the receiver rows. Full precision still permits effects between every pair of blocks.

Use homogeneous coordinates for the autonomous affine row maps. Write $C$ for the ordered product of one receiver lap and $A$ for its linear part. Each event injects the calculated additive change in its digit and zero in the homogeneous coordinate. Forward distribution through subsequent matrices gives the final value as the autonomous answer plus the sum of transported injections, by induction on events. This reference calculates increments and their multiplicities directly. It shares no compiler implementation.

### Finite power tables

Modulo two the linear blocks of each row are singletons with identity, pairs with swap, and in indices 18 through 23 one pair with a strictly upper triangular unit entry. The last pair squares to zero. Hence $A^2(A^2-I)=0$ modulo two. Also $C^2(C^4-I)=0$ modulo two. The extra affine column vanishes because its factor is $A^2(I+A+A^2+A^3)$.

For either $M=A,r=2$ or $M=C,r=4$, put $K=M^r-I$. Every entry of $M^2K$ is even. In the expansion of $M^8((I+K)^8-I)$, term $j$ has at least $\min(j,4)$ even matrix factors after commuting the powers of $M$. The first three coefficients are 8, 28 and 56. Thus all terms vanish modulo sixteen. This gives $A^{24}=A^8$ and $C^{40}=C^8$. The extreme single-row family also satisfies $A^{16}=I$ by the same argument using $A^2-I$ even. The driver checks these identities against every generated matrix.

### Ordinary schedules

For a source with cycle length $L$ the length $Ld$ restores its phase and selector residue. Use the least common multiple of this length and the receiver lap length $D$ as a window. At window boundaries all clock phases return. Within a window the driver advances low states through row gaps using doubled tables over block state and row index. It computes the XOR change at every selected pulse. The low state at window boundaries eventually repeats within 64 transitions, giving transient individual corrections and recurring arithmetic progressions whose strides are multiples of $D$.

A correction after $j$ completed rows in lap $q$ first passes through the remaining rows of that lap. For a deadline after $N$ whole laps, the exponent of the subsequent complete-lap power is $N-1-q$. Finish with the partial rows of the final lap. A correction in that final lap passes directly through the intervening rows. For a recurring progression the exponents decrease by the stride divided by $D$. Handle exponents below eight individually. For the rest, $A^{24}=A^8$ permits grouping by progression index modulo sixteen. Among $n$ indices starting at zero, residue $r$ occurs $\lfloor(n+15-r)/16\rfloor$ times. This also covers the singular matrices.

### Extreme schedules

Let the selected stride be $B=D+\delta$, where $1\le |\delta|\le14$. Both signs occur. Put $a$ equal to the receiver age plus the first selected arrival. The receiver row count at delivery $j$, starting at zero, is

$$
u_j=j+\left\lfloor\frac{a+j\delta}{D}\right\rfloor.
$$

Compute the first event separately. Since $u_{j+D}=u_j+B$, the gaps repeat over chunks of $D$ deliveries. Within a chunk let $r=(a+j\delta)\bmod D$. The floor term stays constant for exactly $\lceil(D-r)/\delta\rceil$ consecutive indices for positive drift, or $1+\lfloor r/|\delta|\rfloor$ for negative drift, capped by the remaining length. Each such run starts with its actual gap and continues at one row per delivery.

The reference accumulates correction sums by $u_j$ modulo sixteen. Repetition within a run shifts these bins by one per step. Repetition of chunks shifts them by $B$ per step. At either level the next low state and the relative histogram are deterministic functions of the entering low state. Upon a repeated low state after $k$ steps, successive copies of the cycle shift by $k$ times the step shift. Sixteen such shifts always restore the histogram positions. Count these copies by residue, then advance through the final partial cycle. Weight each bin $r$ by the corresponding column of $A^{(N-r)\bmod16}$. This calculation uses constant-gap runs and finite histograms for the restricted generator family. The compiler uses a Euclidean decomposition of clock intervals.

Horizon arithmetic and event multiplicities use BigInts. Local drift numerators have magnitude below $2^{35}$. Their quotients have magnitude below 17, and a nonintegral quotient lies at least $1/D$ from the nearest integer. The floors therefore remain exact with binary64 arithmetic. Histograms keep residues modulo sixteen.

## Checks and limits

The driver asks each admitted law for 17 complete state and watch comparisons. These include zero, one, a bounded deadline, one quintillion ticks, three consecutive ticks around $2^{601}$ common periods plus one tick, and the greatest legal absolute time. Three watches each run immediately before arrival, at arrival and with a long deadline. Tied cases require every wire count to increase exactly once at the designated joint arrival.

Concord checks use the law reconstructed from its certificate. The driver separately exercises two automatic requests and two altered payload queries. It checks rejection of a changed observation size for Signal, a changed wire action and a changed source phase. In tied cases flipping the high action bit must flip precisely one output bit at tick one. The compiler's reconstruction shares builder code. Independent evidence comes from the response calculation and frozen native comparisons.

Frozen Invariant native execution with zero skipped ticks checks bounded queries. Each extreme case also has a companion with receiver delay 97 and recalculated source delays. Native execution checks its full state after 14,400,011 ticks, covering over a thousand full chunks per input. These companions contribute to native checks separately from the 36 scored graphs. The experiment measures coverage and correctness within the stated families. Its output contains no timing estimates.
