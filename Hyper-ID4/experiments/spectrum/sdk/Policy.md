# Selecting a Spectrum execution route

Load `require("./web/spectrum.js").compile(spec)` from the Spectrum directory. The resulting plan keeps one session for `advance(snapshot,duration,watch)`. Create a fresh history with `plan.session(options)`. Explicit calls to `native`, `orbit`, `feedback`, `probe` and `anchor` bypass automatic selection. The [selector](../web/policy.js) prices structural discovery separately from building and applying a feedback law.

| Session option | Default | Meaning |
| --- | ---: | --- |
| uses | 1 | Forecast of total calls, 1 to 1,000,000 |
| profiles | 4 | Capacity of each of two least recently used stores, 1 to 64 |
| attempts | 256 | Strata search allowance, 1 to 4,096 |
| reuse | true | Allow exact endpoint and suffix reuse |
| meter | false | Track bounds on occupied ticks avoided |
| probe | true | Allow separately charged discovery, structural pricing and control plan reuse |

Queries may exceed the forecast and use different input states. A watch requests the first named event at the end of its simultaneous batch. The returned state includes the full batch. Durations and dates are nonnegative BigInts with final date below 2⁴⁰⁹⁶. Resource exhaustion can throw. Every pricing decision concerns host work. The selected evaluator establishes guest state and event times.

## Routing and safety

The [Axis policy](../../axis/sdk/Policy.md) gives the native period floor, checked return, saved endpoint and occupied tick meter derivations. Spectrum retains those proofs and the corresponding shortcuts. Let N count machines and wires together, C count wires plus squared augmented machine widths, and D sum reciprocals of minimum row delays. An augmented width is the payload width plus one. Define the short query threshold as min(1,000,000, max(192N, 48C)). Let t be the duration.

* Cells go to Strata. Machine cycles use Spectrum. Acyclic machines also enter Spectrum for t above one billion or for an unwatched query with tD at least the short threshold and some receiver having at least two payload wires. These rules apply with either value of `probe`.
* Within the native time limit, tD below 128 goes to native and tD below the short threshold then goes to native recurrence search. A bounded watch also tries recurrence search. A final forecast call in a multi-call session that still has empty profiles can go directly to recurrence below two million estimated cuts.
* A validated profile can serve a matching endpoint, its cheap extension, a matching feedback law or a checked return. A watch bypasses endpoint and return replay. Wide requests and exhausted priced searches allow a full feedback attempt followed by Strata on refusal. A matching resident discovery plan can supply this construction. A forced build spends its allowance on construction directly.
* The ordinary priced path uses the Axis period floor. For an autonomous source, let T be its eventual cycle duration and m the pulse count per cycle. A full return must span k complete cycles, and selector divisor d requires d to divide km. Thus T and T d/gcd(d,m) divide every return. A resettable machine emitting each tick contributes its outgoing divisors. The least common multiple H of any subset of these constraints divides every full return. Search needs one copy to find a return and a further copy to skip one. Hence t below 2H rules out a native recurrence skip. Spectrum can sample direct native work there.

## The two guards

A feedback profile keys every control row, age and outgoing pulse residue. For any nonlinear wire, it also keys every digit modulo four. The classification uses the complete sixteen-value affine test. Every compiled law must pass its own guard before use. A saved endpoint additionally requires equality of every initial digit. Identical rows, ages, digits and pulse residues imply the same subsequent completions and deliveries by induction on batches. The saved relative counter increments can therefore be added to fresh totals. An extension starts from that reconstructed endpoint.

A discovery slot keys rows, ages and pulse residues alone. Each next completion and emission follows the current control state. Pulse residues determine selected wires, jumps and subsequent resets. Payload updates cannot change these choices. By induction, equal control keys give the same future delivery clocks, and the fixed program supplies the same matrices and wire operations. These suffice for [discovery](../web/discover.js). A hit checks `probe.matches` and passes the actual new snapshot to `probe.feedback`. A changed low digit can therefore share discovery while requiring a fresh feedback law.

Each store evicts the least recently used entry under its own access pattern. Eviction discards that entry's charges and retry history. The two stores can evict at different times. The global construction prior and recent key history persist across eviction. The count bound on entries permits variable proof sizes.

## Forecasting paid work

The following constants are engineering priors in occupied cut equivalents. Their accuracy depends on machine, compiler and workload. The semantics also hold under poor forecasts.

The base setup price is S = 256N + 24C. The nominal application price is Q = 64 times the number of machines plus 3C. An unprobed build starts with estimate S plus 2 min(d, 2048)n³ per payload wire for destination augmented width n. A successful unprobed construction averages the global estimate with its billed cost floored at S, rounding up.

Use the largest of remaining forecast, one plus consecutive increasing priced deadlines capped at four increases, and prior sample count capped at four. Clamp the resulting horizon h to eight. The estimated direct price R is the smaller of five million and t times the measured rate. The initial rate is D. An ordinary sample with c cuts and s skipped ticks supplies rate c/(t−s). Smooth cuts by averaging each sample with the prior estimate, starting from the first sample. If a skip remains possible, cap R by this smoothed count when available.

An eligible measured return of lead L and period P offers verification price V = 256 + (L+P) times the rate and replay price B = (L + ((t−L) mod P)) times the rate. Both prices are infinite without such a candidate. For horizon x define

$$G(x) = \min(xR, V+xB) - U,$$

where U is the feedback construction bill accumulated on this profile. The ordinary build credit is G(h) − hQ.

With discovery enabled for a multi-input receiver, keep the last eight profile hit indicators, excluding the first lookup. For a history of m observations with r hits set p = (1+r)/(1+m). Use the discounted horizon

$$a = 1 + p + \cdots + p^{h-1}.$$

For independent continuation with fixed probability p, the probability of reaching call j is p raised to j−1. Summing those probabilities gives the expected number of calls through h. The observed residence rate supplies a heuristic for p. A resident key can belong to another profile, and successive requests can be correlated.

## Pricing discovery

A direct sample, an impossible native skip or tD above two million allows a discovery offer. A full attempted feedback grant closes the ordinary probe path on that profile. A cached discovery needs no new grant. For an uncached control slot with accumulated discovery bill J, offer G(a) − aQ − J. Before the first paid probe the threshold is

$$S + \sum_{i:m_i\ge 2} m_i n_i^3(n_i+8),$$

where m counts incoming payload wires per receiver. This models dense per-port elimination work with a linear number of passes in the augmented width and a constant allowance for normalization and bookkeeping.

Once that threshold is reachable, a cheap graph estimate adds a possible surcharge. Group wires by source and destination. Keep changes whose delta can be odd and varies with the incoming digit, using the exact [action descriptor](../../axis/web/coordinates.js). On the written digits of a group draw a directed edge from a to b if every row has odd coefficient at matrix entry (b,a). Close the adjacency relation with bit sets. After processing pivot k, each row contains exactly the vertices reachable using the processed intermediate vertices. The induction adds paths through k to the previously available paths. Mutual reachability therefore partitions the vertices into strongly connected components.

For each component with at least two digits, add 2n³ times the least common multiple of its selectors clipped at 2,048. The common source makes the selector period measurable in source pulses. This price approximates a pair of dense compositions per phase of a potentially joint response. Cancellations, timing, transients and further algebraic reduction can change actual coupling. The graph serves pricing exclusively. The calculation is lazy and shared for the program within the session.

An accepted probe supplies terms with width estimates, row counts and delivery counts. For each term let n be its augmented width estimate. Clip row count r and delivery count d individually at 262,145. Use a sparse estimate when r exceeds 8(d+1), pricing a logarithmic traversal per gap. Define

$$u=d+\begin{cases}
(d+2)(1+\lceil\log_2(1+r)\rceil) & r>8(d+1),\\
r & \text{otherwise}.
\end{cases}$$

The setup estimate starts at S and adds 2n³u per term. A split receiver of original augmented width w also adds 4w²n per term for basis operations. Application starts at Q and adds 4n² + min(u, 262,144) per term. A coupled receiver above the delivery tape ceiling sets setup to the full grant. Clip each final estimate at the full grant. This conservative price can defer a viable interaction decomposition.

Offer G(a) minus a times estimated application and minus J to build from the probe. Successful construction averages the slot setup estimate with its billed cost floored at S, rounding up. A deferred or refused build can use a checked return or direct execution. With no usable probe, ordinary Axis investment rules apply. The unprobed partial grant must also cover any computed surcharge and at least double a resident failed discovery offer. This avoids immediately duplicating a failed low-budget schedule search. Setting `probe:false` disables all separate discovery offers and their pricing adjustments. The feedback compiler still runs its internal discovery on direct construction.

## Accounting and retry proof

| Resource | Price | Per-attempt ceiling |
| --- | ---: | ---: |
| Control steps | 128 | 32,768 |
| Stored fields | 4 | 4,000,000 |
| Arithmetic work | 1/16 | 48,000,000 |
| Tape entries | 64 | 262,144 |
| Observation visits | 8 | 131,072 |

Divide a rounded-down offer by each price, round down again and clamp to the supported resource range. F = 16,777,216 covers every ceiling. A full grant bypasses forecast and doubling gates. Partial grants must meet the price threshold and at least double the previous attempted grant, independently per profile for feedback and per slot for discovery. Each kind permits at most one full grant during that entry's residence.

Each partial grant b exceeds every unit price. Its per-resource charge is at most b and the rounded-up sum is at most 5b. A geometric series bounds all partial bills by less than ten times the last partial grant. A subsequent full grant adds at most 5F. These are structural accounting bounds. Eviction, query evaluation, parent fallback and host time have separate costs.

Session `info()` returns a detached snapshot including the [Axis counters](../../axis/sdk/Policy.md), `traffic`, `threshold`, `surcharge` (null before calculation), and `plans` containing offer, cumulative bill and any term price model. The following counters distinguish costs.

| Field | Meaning |
| --- | --- |
| probeTrials, probeDeclined | Separate discovery attempts and refusals |
| probeUnits, probeNs | Discovery bills and elapsed time including initial term pricing |
| probeReuses | Matching resident discovery lookups, including deferred builds |
| probeBuilds | Attempts to build feedback using a discovery |
| probeDeferred | Priced cases with a usable probe and insufficient build credit |
| trials, units, buildNs | Feedback attempts, bills and elapsed construction time |
| elapsedNs | Session calls returning successfully, including route selection and guard checks |

The probe and build timers cover disjoint intervals nested in total session time. The graph estimate and cache lookups contribute to session time. Structural charges and nanoseconds have different units. With `meter:true`, shortcuts report exact bounds on avoided occupied ticks from completion counts as described in Axis.

## Checks and development evidence

[Deterministic tests](../tests/policy.js) cover 64 directed three-digit graphs against a reference using paths of length at most two, real control budget exhaustion, staged retry grants, separate guard invalidation, eviction, edited snapshots, watch handling, paired forecast changes and long acyclic requests. They also retain the Axis period, return, endpoint and meter checks.

A development replay used the public [Axis horizon seed and ledger](../../axis/evidence/horizon.json) and its [generator](../../axis/lab/race.js). For each hidden draw indexed 0 through 3, take queries 0 through 5 with the generated edits multiplied by the scale and use `{uses:6,reuse:false}`. Each scale and draw starts fresh. Both Spectrum policies matched every Axis state and hit. The original Axis route strings matched the ledger.

| Scale | Feedback calls with probe out of 24 | Feedback calls with probe disabled | Sampled cuts with probe | Sampled cuts with probe disabled |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 18 | 0 | 51,830 | 226,792 |
| 4 | 24 | 0 | 0 | 907,203 |
| 16 | 24 | 20 | 0 | 676,285 |
| 64 | 24 | 24 | 0 | 0 |

These are development route counts. An exploratory timing pass showed a cost for early investment on some shortest series. The separate [timing driver](../lab/race.js) charges selection, discovery and execution under fresh inputs.
