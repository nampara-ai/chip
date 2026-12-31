# Exact communication at instruction boundaries

[Implementation](fabric.c) · [Interface](fabric.h) · [Adaptive leaf execution](native/README.md) · [Validation](Protocol.md)

## Reference machine

The machine has a fixed list of processors with private architectural states and immutable ROMs. For a single clock, execute one instruction on each processor. Write $z_i$ for that processor's resulting state and $h_i$ for all matches on its fetched opcode and $z_i$. Only $h_i$ intersected with its publication mask is visible to the host. A link from $i$ fires once if its trigger intersects $h_i$, even if it intersects in several bits.

Each firing sends one nibble. Read a RAM digit, a register, the flags or either half of the post-instruction program counter from $z_i$. The signed scale and bias define the delivered value as $(a x+b)$ modulo sixteen. Both coefficients are signed bytes. The intermediate value lies between minus 2,048 and 2,032. A target address names one of the receiver's sixteen RAM digits.

For each target digit take the last firing SET in declaration order, or the digit from the original post-instruction state if no SET fired. Take the bitwise exclusive OR of that result and all firing XOR values. Finally add all firing ADD values modulo sixteen. The hit decisions and the payload reads use the original snapshots throughout. The host receives the resulting states and all the surviving hit bits at the earliest public event, including a match exactly at the deadline. A quiet run returns its deadline state. No external changes occur within a request.

The constructor groups wires by operation in three stable passes. This preserves the order of competing SETs. XOR is associative and commutative. Addition modulo sixteen is associative and commutative. The phases must retain their relative order. The trial states in the implementation remain immutable through all three delivery phases. Reading a value from a target that just received a write still returns its pre-delivery value when that device serves as a source.

## Partition

Join the endpoints of each link that can be triggered by a private bit at its source. Include any mixed public and private trigger in this rule. Take the undirected connected components. Every link crossing the partition now requires a public bit. Thus, over a strictly quiet prefix, each component depends exclusively on its own state and links. A trigger with an unreachable bit can introduce a spurious dependency. This conservatively reduces available separation. Construction uses linear storage and union by size with path halving.

The earlier [tree proof](../hierarchy/Tree.md) allowed child groups to commit all their updates before a parent applied additive cross-group deltas. With payloads, substitutions and mixed operations, an ordering error can corrupt results. Suppose an internal addition of two and an external SET of five coincide. A parent writing five after the local addition loses that addition. The defined final result is seven.

## Holding the last clock open

Within one component ask each processor for its first raw event through a progressively shortened deadline. Replay every overshoot from its saved state to the shortest returned time. The individual results are exact by the [event proof](../hierarchy/Proof.md). All instructions before that time were quiet. At that time the trial array holds every post-instruction state and raw mask.

If the component is still strictly inside its request and every public bit is clear, apply its internal links and continue. Otherwise **return the trial before any final delivery**. This treatment also applies to a private event that happens to land at the requested deadline.

At the next level, ask each component for its first public signal through a common window, again shortening the requested time after each result. The final candidate is the minimum of those times and the deadline. Restore and replay every component whose trial went farther. No crossing transfer preceded this minimum by the partition rule. Determinism gives exactly the synchronous states and raw masks of the final clock. Commit all fired links, local and crossing together, through the single three-phase delivery pass. Filter hit bits only after this pass. If any survive, return. Otherwise the next window starts at the correct state. Induction on positive window advances establishes the reference semantics.

Processing order affects the amount of replay. The adaptive policy starts with the first component whose device has an in-range publication bit. At a public boundary the first signaling component in the current order becomes the next candidate. Full replay still applies. Neither a wrong ordering prediction nor a cache hit authorizes delivery at a guessed time.

## Quiet repetitions

After a completed private update compare all 92 bits of every processor in the component with a previous quiet checkpoint. Equal vectors imply the same future behavior until a new incoming event. Every repeated interval has the same states, cost, empty export sequence and number of link firings. This holds even when the payloads vary during the interval. Speculation assumes no external input within that window. A shorter sibling result invalidates the excess trial and requires replay.

For positive remaining budget $B$ and observed period $p$, repeat the interval $\lfloor(B-1)/p\rfloor$ times. This leaves at least one explicit terminal instruction boundary so the scheduler can still obtain the pre-delivery snapshot and simultaneous raw hits. The checkpoint search uses doubling intervals. Each component folds at most once per trial. Each new call or replay starts a fresh checkpoint.

The shared clock stays at or below the original unsigned deadline. Work counts saturate and set a flag. The native, scalar and certified counts charge every attempted leaf invocation. The folded count and route count cover committed spans. When telemetry has not saturated, the sum of native, scalar, certified and folded clocks is at least the number of devices times elapsed clocks. Without replay the two quantities agree. An error returns without publishing partial ports or a receipt. Planning caches and counters may already have changed.

## Independent long-distance witness

The [control](tests/draw.py) uses two self-loop processors with private wires that update low digits $x$ and $y$ once per clock. Starting at seven and three, their simultaneous recurrence is $x'=x+y$ and $y'=y+1$ modulo sixteen. Before any interruption, $y(t)=3+t$ and $x(t)=7+3t+t(t-1)/2$ modulo sixteen. All other architectural bits are unchanged. The period is 32 clocks because sixteen updates restore $y$ and move $x$ by eight.

The third device runs the ordinary sixteen-digit increment image from its loop header. Its first store to digit eleven occurs during increment $H=16^{11}$. For the preceding increments charge five instructions for every visited digit. The decisive increment passes eleven lower digits at four instructions each, then reaches the store in three instructions. The resulting time is

$$
T=5\sum_{j=0}^{10}\left\lfloor\frac{H-1}{16^j}\right\rfloor+44+3=93{,}824{,}992{,}236{,}872.
$$

The header start omits the two initialization instructions of the previous reset-based experiment. On that clock the alarm stores one. The public SET takes the new high digit, and a second public wire sends three times register zero plus two by XOR. These yield one XOR five, or four. The hidden ADD must then use $y(T-1)$, giving fourteen. The other digit becomes eleven. There are exactly $2T+2$ transfers. A stale read, a missing private addition, an early final commit or an exclusive deadline changes this witness.

At deadlines one clock before, on, one clock after and twice the alarm, the test compares every state to the formulas and the [independent carry oracle](../events/Distant.md). The final request used 145 queries with adaptive order and 305 with input order. The latter replayed the private pair once. Both returned the same first clock and 187,649,984,473,746 transfers.

These are proofs for the specified algorithm and independent implementation checks. They assume a correct ISA, deterministic private state and the stated ordering of observations. Arbitrary shared memory, mid-instruction callbacks and asynchronous mutation fall outside these assumptions.
