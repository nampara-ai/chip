# Timing protocol

Freeze [the driver](../lab/race.js), [independent reviewer](../lab/review.py), [instrument checks](../tests/sensitivity.py), compiler and these rules before drawing the evaluation seed. Developers know the generators. Development used the key `axis-dev`. Pilot runs used longer horizons and six graphs per group. The final design shortens horizons and uses four per group to limit laboratory time. It adds a steady block for queries from distinct starting states.

Use Linux, Node 24 and the compiled Strata native worker. Work from the Axis directory. Choose one available logical CPU. Run the three fresh Node processes in sequence with no concurrent laboratory work. Keep all losses, refusals and valid samples. A semantic error stops the run and reports its seed, group and index. The first process supplies the primary results. The next two measure variation across runs on the same workloads.

~~~sh
make native
export OMP_NUM_THREADS=1
seed="$(cat evidence/SEED)"
out=../../build/axis
for f in race repeat2 repeat3
do
  taskset -c 3 node lab/race.js run "$seed" >"$out/$f.json" || exit 1
done
node lab/race.js check "$seed" "$out/race.json"
python3 -B lab/review.py "$out/race.json" "$out/repeat2.json" "$out/repeat3.json"
python3 -B tests/sensitivity.py
~~~

## Four matched groups

The groups below have global indices 0 to 3, 4 to 7, 8 to 11 and 12 to 15 respectively. Within each group, for each graph start a new draw index at zero. Use the high 32 bits of SHA-256 over the UTF-8 compact JSON array containing the string axis, seed string, group name, graph index within group and draw index. Increment on each draw and take the residue modulo the requested range. The small modulo bias stays in all samples. Linked uses the hidden key so the two cases in each pair share the payload, clock, commands and deadlines. The paired design and common base seed limit statistical independence.

**Pair.** Two machines have distinct active delays from 2 through 10 and recovery times from 13 through 40. Each active completion emits and resets the peer, with additional divided payload actions, varying phase, digit and value. Widths run from two to eight. Starting at reset the shorter timer fires first. The other machine restarts and completes before recovery finishes. Repeating this argument gives alternating completions separated by the two active delays, beginning with the shorter. Each full sum of delays contributes two occupied ticks and a partial interval contributes one when it reaches the shorter delay.

**Relay.** Four machines circulate a single active token. Each emission parks its sender, starts the next station and may issue a divided XOR. Park delays of at least 100 exceed a circulation, which lasts at most 36. Every station completes exactly once per circulation and the final partial circulation stops at a prefix of the active delays. The four divisors come from 5, 7, 11, 13, 17 and 19 without replacement. Widths are one or two.

**Hidden.** One machine completes a row and emits every three to six ticks. The generator joins four two-digit affine machines, each with even diagonal and odd off-diagonal coefficients. Each receives a nonlinear XOR on its first digit. On their four private second digits the generator applies an invertible change of coordinates
\(P = I + uv^T\) modulo 16, with odd entries and \(v^T u = 0\).
It chooses the final entry of v by solving the congruence using the odd final entry of u. Thus \((uv^T)^2 = 0\) and \(P^{-1} = I - uv^T\). Extend P by identity on the four command ports. The physical declaration contains the transformed linear part \(P M P^{-1}\), the translated constant \(P b\), and ordered wire commands. The compiler receives no change-of-basis data. The ordinary physical matrix connects every port to private digits from other channels in both directions. Each corresponding off-diagonal coefficient combines odd factors and survives reduction modulo two.

**Linked.** In the matching physical matrix add one to the coefficient from the next cyclic port to each port. This adds a directed dependence around all four channels. The generator retains the hidden family's remaining coefficients, including all command parameters. These paired cases test refusal costs when interactions obstruct decomposition.

For both single-machine families the wire divisors are distinct primes chosen from 43 through 73. A joint lap contains at least \(4\cdot43^3 = 318028\) deliveries since each stream contributes the product of the other three divisors. Lattice's 262144-entry tape must decline. Each full row delay adds one occupied tick to the native reference.

## Queries and measurement boundaries

Each graph gets an endpoint from 65,536 through 73,727 ticks. The changed history has durations \(32768 + 8u_j + j\), for eight fresh draws \(0 \le u_j <4096\), \(0 \le j < 8\). Their residues modulo eight guarantee distinct durations. Change the absolute date, existing charges, row counts, pulse totals, wire counts and starting payload for each request. Pulse totals remain multiples of each source's outgoing divisors. Each edited starting state has the reset control positions. The first six payloads change in their high bits. The last two change the low digits as well. The driver asserts unique payloads and excludes endpoint and prefix reuse on every changed input.

| Block | Samples per method and graph | Work per timed sample |
| --- | ---: | --- |
| first | 3 | Fresh plan, reset and endpoint |
| warm | 5 | Same reset and identical endpoint on retained plan |
| series | 3 | Fresh plan, reset, then durations 64, 512, 4096, floor of endpoint divided by four, endpoint |
| changed | 3 | Fresh plan plus the eight edited requests in index order |
| steady | 5 | Retained plan and one different edited request, indices one through five in order |

Each method gets an unrecorded warmup per block. For first, series and changed the warmup uses a separate fresh plan. Warm and steady retain the initialized plan. Steady warms up on edit zero. It records a single timing for each subsequent edit, so its median spans five distinct inputs. The driver verifies every accepted fixed law matches each of those guards. Plans built during a call count toward that call. The low-bit changes at the tail of changed may invalidate laws. The runner pays its fallback costs. Cold refers to constructing a plan inside a running process.

The method order rotates by graph and round, and the block order rotates by graph. This distributes order effects incompletely. The interval uses process.hrtime.bigint around plan construction or retrieval and all calls through creation of the full result array. Input preparation for edited requests, verification, metric collection via info(), hashing and serialization sit outside. Internal counters and all discovery work within each call count. Affinity and the requested OpenMP setting are checked on every timed run. Load, CPU frequency, memory allocation, garbage collection and runtime optimization contribute to variation.

The automatic methods use the ordinary Lattice and Axis frontends. Series, changed and steady tell each session how many requests to expect, including the steady warmup. Warm includes the two additional automatic controls oldDisabled and disabled with endpoint and prefix reuse switched off. Mathematical laws and other adaptive choices remain available. Fixed native and orbit use the Axis frontend and the inherited event worker. Native visits every occupied batch with skipping disabled. Orbit allows dynamic return detection. Fixed oldLaw and law build the Lattice or Axis feedback law at the starting checkpoint. The public runner handles declines and guard failures. No scenario label or known result enters the plan.

## Scoring and audit

For each graph and block take the median nanoseconds for each method. Divide the reference median by the candidate median. Aggregate by geometric mean across all matching graphs. Values above one favor the candidate. The two primary comparisons are **all.changed.previous** for the automatic selector and **hidden.changed.direct** for the compiler with setup and fallback. Report **hidden.steady.direct** separately to isolate repeated changing queries after the first construction. Use linked results to quantify the cost of the added coupling. Report first, warm with and without reuse and series separately. Group sizes support descriptive comparisons. The all group weights these four deliberately chosen families equally.

| Suffix | Reference | Candidate |
| --- | --- | --- |
| previous | Lattice automatic | Axis automatic |
| direct | Lattice feedback runner | Axis feedback runner |
| native | Native event worker | Axis automatic |
| best | Lowest median among native, orbit, oldLaw and law on the entire block | Axis automatic |
| disabled | Lattice automatic with reuse false | Axis automatic with reuse false |
| reuse | Axis automatic with reuse false | Axis automatic |

The last two apply to warm. Every summary entry stores the geometric mean ratio, number of ties and global row indices of losses. Raw nanoseconds remain available for each graph, method and block. In the policy ledger N, O, A, C, P, F, M and H mean native, orbit, anchor, cached, prefix, feedback, Mosaic and hierarchy. Each sample stores request, trial, decline, anchor and failure deltas. Axis appends interrupted, raised, deferred, priced, sampledCuts, capped, noSkip, units and anchorChecks. The three nested times in order cover builds, anchors and failed searches.

A separate JavaScript interpreter applies each row on the previous payload, collects all emissions, then executes enabled wires in declaration order. It checks every wire count by differencing the final and initial phase-adjusted pulse quotients. Every runner must agree on full state, null hit and unchanged input including warmups. Native also owes the literal count of occupied ticks and zero skipped ticks. The JavaScript reader regenerates graph, deadline, observation and acceptance facts. It replays every warm and steady query. A single fresh replay checks each deterministic trace and counter vector for all recorded repetitions. Nineteen ledger corruptions challenge the reader.

The Python reviewer independently draws all declarations and deadlines, builds the hidden matrix by full homogeneous products, checks native occupancy formulas and Lattice tape refusals, and verifies all three ledgers share machine facts and policy traces. It recomputes medians and geometric means with 64-digit decimal arithmetic and relative tolerance of one part in one hundred billion. Fourteen altered ledgers per process challenge these checks. The sensitivity suite catches nine alterations of the literal interpreter and five policy faults in an isolated copy. None of these checks can authenticate arbitrary fabricated timing samples made consistent with all totals. Timing never controls correctness status.
