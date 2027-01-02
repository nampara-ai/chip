# Persistent receiver observations

[Implementation](../web/observer.js) · [Power and floor proofs](Floors.md) · [Control discovery](../../lattice/web/clocks.js)

## Claim and scope

Suppose the Lattice control check succeeds for an entering guard and this receiver passes the tests below. At every legal deadline the algorithm reconstructs its complete payload, including the effect of simultaneous writes in declaration order. It suffices to compute an observation of the distant past and run the actual receiver over a bounded final interval. The observations can mix every digit. The calculation uses the receiver row matrices and the declared wire operations.

The machine model has deterministic positive row delays, affine payload rows over $R=\mathbb Z/16\mathbb Z$, control successors and optional emission. Pulse selection depends on pulse counts. A goto changes control and age independently of any payload. Thus the system retaining all goto edges determines the control paths, row completions and pulse times. Entry controls, ages and outgoing selector residues specify the clock guard. Additional inherited laws can also require low bits. At a tick all completing rows act before any deliveries. We include the complete batch when a watched pulse shortens a request. Every formula uses time relative to the supplied state.

The inherited clock certificate supplies a finite initial path through time H with p row completions followed by repetitions of duration L with r completions each. A boundary includes its last tick. One period is $(H,H+L]$. Neither H nor H+L needs to be a row completion. The new test requires $r,w>0$ where w is the payload width. Control discovery can refuse under its budget.

## Find the coordinates that last

Write the recurring linear row parts as $M_1,\ldots,M_r$, acting on column vectors. Let $A=M_r\cdots M_1$. Form the [stable projector](Floors.md) $P=A^E$. Immediately after j completions, the matrix carrying an additive error to the projected end of the lap is

$$
C_j=P M_r\cdots M_{j+1},\quad C_r=P.
$$

Use the same construction for the initial path, ending in P at H. Row biases and writes with j preceding completions therefore contribute in the coordinates $C_j$. Each wire targets a digit l with action g and operand b. For all 16 possible values u compute

$$
D=\gcd(16,\{g(u)-u-b\}_{u=0}^{15}).
$$

Require $D C_j e_l=0$ in R at every gap on both paths. This tests an entire ideal using its generator. ADD qualifies automatically. SET requires $C_j e_l=0$. Some XOR operations qualify when the coefficient annihilates the discrepancy. Checking empty or unreachable gaps can cause conservative refusals.

Replace each action by addition of $b e_l$ and write its actual deviation as a separate error depending on the true input. Unrolling the rows transports each error to zero in the observation. This argument remains valid when one action changes the input of another in the same tick because every possible input is covered. Thus the observed transition is exactly

$$
y_{i+1}=A y_i+c+\sum_{j,l} C_j e_l b_l n_{i,j,l},\qquad y_i=P x_i .
$$

Here the sum indexes individual wires even if targets coincide, n counts deliveries in the gap, and c sums transported row biases. We used $PA=AP$. The initial path is handled directly with its own transported constants, starting from its transported input. These equations hold for all payloads covered by the control guard. They give a closed recurrence even when the unobserved trajectory has nonlinear interactions.

## Recover everything else

Let two payloads with equal P images begin a lap under identical future control and delivery schedules. At each successive lap boundary the images agree by the recurrence. Suppose their difference is divisible by $2^k$ with $0\le k<4$. Congruence modulo $2^k$ persists under every operation. Divide the difference by $2^k$ and reduce modulo two. At a boundary this binary vector lies in $K=\ker(P\bmod 2)=\operatorname{im}(I-P\bmod2)$ by equality of the images and idempotence. A row acts by its binary matrix. ADD and XOR preserve the difference bit at the target since the lower bits agree. SET deletes that coordinate.

Allow every SET target to be deleted optionally after every row. For a subspace U, the exact span of the relaxed results equals the span of the undeleted image together with each deletable unit coordinate active in that image. Subtracting a vector from its single-coordinate deletion yields that unit. Conversely each possible deletion differs by such units. Before the first row optional deletions preserve K since $P e_l=0$ for SET. Starting from all of K already covers that freedom. The test after the last row includes deletion in its final gap.

One full relaxed lap maps K into K. The undeleted path preserves K by commutation, and any deleted unit transported to the boundary has zero projection by the SET test. The full-lap span operation is monotone by construction. Its iterates from K therefore form a descending chain. A stable nonzero dimension certifies that this relaxation has stalled. The solver declines in this case. If dimension reaches zero after d laps, the actual difference has gained one factor of two. Applying the same argument four times yields equality modulo sixteen after $4d$ laps. For $d=0$, K is zero and the same bit argument applies immediately. The bound concerns all future admissible writes under the guard.

At stop t use $m=\lfloor(t-H)/L\rfloor-4d$. If m is negative, run the actual prefix. Otherwise compute $y_m$ and choose that vector as the replacement payload at $H+mL$. Its projection equals the true projection by idempotence. Replay the remaining rows and actual wires strictly after the cut, maintaining time and wire order. The $4d$ laps remove the entire possible discrepancy before the requested ending phase. A zero cut simply keeps the input. The replay visits at most $p+(4d+1)r$ rows in duration at most $H+(4d+1)L$. The tape reservation allows an extra period of time. For a source with preperiod pulse count U, period l and s pulses per period, an interval of length B contains at most $U+\lceil B/l\rceil s$ pulses by periodicity. Taking a ceiling after dividing by the selector stride bounds its deliveries for any phase.

## Count impulses without expanding the joint schedule

A wire with entering pulse count plus phase h and stride a emits on future pulse ordinals k satisfying $k+h=0\pmod a$. The number selected through u future pulses is $\lfloor(u+h)/a\rfloor-\lfloor h/a\rfloor$. Differences at consecutive gap boundaries give exact contributions through H. Beyond H enumerate any remaining source transient selections through its own head. They are charged against the tape grant. For the periodic remainder, s pulses in l ticks produce $s/g$ arithmetic progressions of stride $B=la/g$ where $g=\gcd(s,a)$. This follows by advancing $a/g$ periods and restoring the selector residue. A silent cycle has no progressions. Each progression begins at its first selected time after both heads.

For a progression starting at $H+f$, its count through $H+iL+x$ is

$$
F_i(x)=\max(0,\lfloor(iL+B-f+x)/B\rfloor).
$$

Take consecutive endpoints zero, each row completion offset minus one tick, then L. Counts on the intervening half-open gaps are endpoint differences. The row at the same tick as a delivery is always included in the preceding row count. For transport vector v, a contribution in lap i reaches the end of N laps with weight $A^{N-1-i}v$. Initial state and bias use an affine power. Each transient selection uses a single power. Each recurrent gap uses the difference of two [weighted floor sums](Floors.md).

If $A^kP=P$ for some $1\le k\le64$, all impulse vectors lie in the image of P so grouping i by residue modulo k makes each weight constant. Ordinary floor sums suffice on each group. The search cap controls price. For longer orders the implementation uses the general ordered formula. A reported order of zero means this search found no short order.

## Verification boundary

The evidence records the program, entering guard, control traces, projector, lap matrix, binary dimensions, retention and calendar bounds. Import recomputes and compares the structure with shared code. The argument above is a mathematical proof for the algorithm. Implementation confidence also depends on the JS runtime and the checked scheduling and arithmetic primitives. Independent test oracles and deliberate faults exercise those assumptions. Runtime charges bound selected allocations and work estimates. They give no uniform latency guarantee. A large transient, many pulses per local period, a stalled relaxation or observable nonlinear feedback can still force refusal.
