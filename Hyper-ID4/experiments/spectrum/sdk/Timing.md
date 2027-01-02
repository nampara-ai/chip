# Spectrum timing protocol

The primary question is how much wall time a user pays for a four-request history, including compilation, failed discovery and fallback. Score `all.paid.previous` first. Report probe effects, fixed compiler costs, the native baseline, guard failures, steady performance and all losses separately.

Freeze the compiler, the [driver](../lab/race.js), the [reviewer](../lab/review.py), the [instrument tests](../tests/sensitivity.py) and these rules before drawing the evaluation seed. The workload families are known during development. The blind draw tests transfer to fresh parameters within those families. Pilots used `spectrum-dev`. During development we tightened one reset-pair divisor to guarantee phase changes and fixed the explicit-law fallback to a deterministic native baseline. The instrument tests use the public key `sensitivity`.

## Procedure

Use Linux, Node 24, Python 3 and the compiled Strata worker. From the Spectrum directory run three fresh processes in sequence on the same available logical CPU. The commands below use CPU 3 as an example. Keep the machine free of other laboratory runs. The first ledger supplies the primary measurements. The other two give repeat observations of the same programs on the same host. Keep every valid sample, including refusals, losses and outliers. A semantic error halts measurement and identifies the seed, family and graph.

~~~sh
make native
export OMP_NUM_THREADS=1
seed="$(cat evidence/SEED)"
out=../../build/spectrum
for f in race repeat2 repeat3
do
  taskset -c 3 node lab/race.js run "$seed" >"$out/$f.json" || exit 1
done
node lab/race.js check "$seed" "$out/race.json"
python3 -B lab/review.py "$out/race.json" "$out/repeat2.json" "$out/repeat3.json"
python3 -B tests/sensitivity.py
~~~

## Matched graphs

In order, use four draws each of `pair`, `hidden`, `singular` and `linked`. Each draw uses the first 32 bits of SHA-256 over a compact UTF-8 JSON array of the string `spectrum-race-v1`, the seed, a family key, the within-family index and the draw counter starting at zero. Increment the counter each time. Reduce modulo the requested range, retaining the small modulo bias. Pair uses key `pair`. The three other families share key `oblique` so their corresponding graphs share parameters, starting states and deadlines. The compiler receives the physical declaration and ordinary API inputs. All generator coordinates and labels stay in the lab.

**Pair** tests ordinary feedback. Two machines start active with distinct delays between two and ten ticks. Each active completion emits, sends the peer back to the start of its active row and enters a recovery row lasting 13 through 40 ticks. Each emitter has one additional divided add, set or XOR with randomized phase, target digit and operand. Machine widths range from two through eight. Payload divisors run from four through six on the first sender and one through four on the second.

Write the active delays in ascending order as \(a,b\). The first emission occurs at \(a\). The peer completes \(b\) ticks later because the first machine takes longer than \(b\) to recover. Induction gives alternating gaps \(a,b\), with both ages reset on each emission. Over \(T\) ticks the occupied count is
\[
2\lfloor T/(a+b)\rfloor + [T\bmod(a+b)\ge a].
\]

**Hidden** starts with four separate affine pairs modulo 16. Each pair has a port and a private digit, even diagonal coefficients, odd cross coefficients and an arbitrary translation. Private coordinates change by \(P=I+uv^T\). Choose odd entries for \(u\) and the first three entries of \(v\). Solve \(v^Tu=0\bmod16\) for the last entry using the odd final coefficient of \(u\). That entry is odd by parity. Since \((uv^T)^2=0\), \(P^{-1}=I-uv^T\). Extend \(P\) by identity on the ports. The physical declaration has linear part \(PMP^{-1}\) and bias \(Pb\). Off-diagonal private mixing coefficients are odd, exposing cross-channel dependencies in both directions in physical coordinates.

**Singular** doubles the coefficient from the first port into its private digit before the same conjugation. This pair has even determinant. Its port injection is a nonunit and the inverse basis change still exists. The case tests recovery of the split when the original unit pairing fails.

**Linked** starts from hidden and adds a unit dependence from the next port in cyclic order into each port. The four ports now form a directed ring. This control charges any unsuccessful partition search and subsequent execution in full.

All three single-machine groups complete a row and emit every \(d\) ticks for \(d\) from three through six. They have \(\lfloor T/d\rfloor\) occupied ticks. Each port receives a divided XOR with a random phase and a mask drawn from 1, 3, 5, 9, 11 and 13. Choose four distinct divisors from 53, 59, 61, 67, 71, 73, 79 and 83. Their least common multiple \(L\) equals their product. A joint lap of \(L\) emissions carries \(\sum_i L/d_i \ge 4\cdot53^3=595508\) deliveries, above the 262144-entry flat tape budget. Each method keeps its actual acceptance or refusal.

## Paid and retained plans

Draw seven deadlines \(T_j=16384+8u_j+j\), with \(0\le u_j<2048\) and \(0\le j<7\). The residues ensure distinct durations. Inputs are separate edited checkpoints at dates \(2^{121}+31j\), with varied row, pulse, wire and accounting totals. Each begins at control state zero with age zero. In the guard-preserving blocks, outgoing pulse totals are multiples of the product of each source's divisors. Payloads change in their upper two bits and remain distinct within the block.

| Block | Requests in order | Plan lifetime |
| --- | --- | --- |
| short | \(T_0\) through \(T_3\) | New for each history |
| long | The same inputs at eight times each duration | New for each history |
| changed | Long durations with low digits and pulse phases shifted by \(j\) | New for each history |
| steady | Long durations through \(8T_6\), warm up at index zero | One retained plan |

In changed, a divisor of at least four guarantees a different phase at indices one through three. Every accepted fixed law owes a match on the first request followed by three native fallbacks. The automatic selectors may discover new laws. No endpoint or prefix reuse is allowed. The public automatic sessions set `reuse:false` and receive the actual request count as `uses`, including the steady warmup.

| Method | Operation |
| --- | --- |
| axis | Frozen Axis automatic |
| spectrum | Spectrum automatic |
| disabled | Spectrum automatic with `probe:false` |
| oldLaw | Axis explicit feedback law |
| law | Spectrum explicit feedback law |
| native | Spectrum frontend with the Strata native event worker and skipping disabled |

Explicit feedback pays to construct one law at the initial checkpoint. For each request the driver calls `matches`, then `advance` for a match or `native` for a miss. Successful calls also pay the internal entry check. This fixed fallback isolates law construction from the inherited adaptive scheduler. Native visits each occupied event batch, advancing directly across idle gaps.

Each graph and block gets a rehearsal followed by six measured rounds. Paid blocks discard the rehearsal plan and include compilation and all four queries inside every interval. Cold refers to the plan within a running Node process. Steady retains its rehearsal plan and measures one new request per round. Any new work performed by a retained plan counts. Block order rotates by graph. Method order rotates by graph, block and round. Each method takes each position once per measured block. The family order stays fixed. Allocator state, runtime optimization, garbage collection, host load and clock frequency contribute to variation.

The monotonic `process.hrtime.bigint` interval starts after input cloning and covers plan creation or retrieval through construction of the complete result array. It includes decisions, counters inside the implementation, failed work and fallback. Preparation of declarations and inputs, external oracle work, `info()` readout, validation and serialization sit outside. Each ledger contains 2,304 timings and 7,488 timed answers. Checks cover a further 1,248 rehearsal answers.

## Scoring and replay

Within each graph and block use the mean of the middle two sorted times for each method. Divide the reference median by the candidate median. Values above one favor the candidate. Take the geometric mean of those paired ratios. The primary `all.paid.previous` gives equal weight to each of 48 graph and block combinations across short, long and changed. The separate steady statistic combines medians over six distinct retained queries. The group sizes, common seeds and matched families support descriptive comparisons.

| Suffix | Reference | Candidate |
| --- | --- | --- |
| previous | axis | spectrum |
| probe | disabled | spectrum |
| direct | oldLaw | law |
| native | native | spectrum |
| explicit | native | law |
| best | Lowest median of native, oldLaw and law for that block | spectrum |

The best comparison uses hindsight among those three explicit choices. Every score stores the ratio, tie count and loss indices. An index is four times the global zero-based graph index plus 0, 1, 2 or 3 for short, long, changed or steady. Every raw nanosecond count remains in the ledger.

Route codes N, O, A, F, M and H stand for native, orbit, anchor, feedback, Mosaic and hierarchy. C and P denote forbidden endpoint and prefix reuse. For each paid history, deterministic traces and counters must agree across all repetitions. The ledger stores one copy. Steady stores the six measured deltas. Explicit entry records list refusal reason, steps, work, lifts, space and tape. Automatic counters list requests, trials, declined, anchors, failures, interrupted, raised, deferred, priced, sampledCuts, capped, noSkip, units and anchorChecks. Spectrum appends probeTrials, probeDeclined, probeUnits, probeReuses, probeBuilds and probeDeferred. Each automatic timing includes a breakdown in `spent` of build, anchor and failed-search nanoseconds, plus separate probe time for Spectrum. Their sum must fit inside the total interval. These quantities describe parts of the paid work.

The JavaScript oracle visits every tick, applies simultaneous row completions to the old payloads, then delivers enabled wires in declaration order. It checks wire counts against differences of phase-adjusted pulse quotients. Each answer must match every state field, return a null hit and preserve its input. Every native route must also report the exact occupied count and zero skipped ticks. Check mode regenerates facts, replays every retained request and runs a rehearsal and one fresh paid history per method and block. It challenges the reader with 20 altered ledgers.

The Python reviewer independently generates the declarations and inputs. It constructs the mixed matrices by full homogeneous products, advances single machines through matrix powers between consecutive deliveries, and evaluates the pair on its alternating schedule. It reconstructs the digest of every input and full expected output, verifies all occupancy counts, checks process agreement on deterministic facts and recomputes all 150 scores using 64-digit decimal arithmetic with relative tolerance \(10^{-11}\). It tests 16 ledger corruptions per process. The sensitivity suite checks 40 native comparisons, ten literal interpreter faults and eleven policy faults, running the policy mutants in a temporary copy. A coordinated fabrication of consistent timings could pass the ledger checks. Performance thresholds play no role in semantic acceptance.
