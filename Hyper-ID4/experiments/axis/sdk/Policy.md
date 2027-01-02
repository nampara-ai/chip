# Online selection and accounting

Create a plan with `require("./web/axis.js").compile(spec)` from the Axis directory. Its `advance(snapshot,duration,watch)` method keeps the default session across calls. Use `plan.session(options)` to start with an empty history. The input and output formats follow [Lattice](../../lattice/sdk/Policy.md). Explicit calls to `plan.native`, `plan.orbit`, `plan.feedback` and `plan.anchor` bypass automatic selection. A feedback runner's `cost()` exposes its five structural charges, acceptance, reason and build time.

| Session option | Default | Meaning |
| --- | ---: | --- |
| uses | 1 | Forecast of total calls, from 1 to 1,000,000 |
| profiles | 4 | Maximum resident Axis profiles, from 1 to 64 |
| attempts | 256 | Strata hierarchy search allowance, from 1 to 4,096 |
| reuse | true | Permit exact endpoint and suffix reuse |
| meter | false | Collect an interval for occupied ticks avoided by shortcuts |

The user can exceed the forecast or change the snapshot between calls. A watch requests the first named event at the end of its simultaneous batch. All durations and absolute dates are nonnegative BigInts with the final date below 2⁴⁰⁹⁶. A complete answer includes the full state, hit record and route work. An exhausted fallback can throw. Cells and acyclic plans start with [Strata](../../strata/web/economics.js). A wide acyclic machine query can reach the Axis compiler after parent exhaustion.

## A lower bound on the period of an ordinary return

Take an autonomous source, defined here as a machine with no incoming jump. Follow the row successor function starting from the actual row until the first repeated index. Sum the delays around that cycle to obtain T. Count its emitting rows to obtain m. The transient can have any length allowed by the program. Payload writes have no influence on row selection or emission.

Suppose two native checkpoints restore all rows, ages, payloads and pulse selector residues at instants separated by P positive ticks. In particular the autonomous source revisits its row and age. Positive delays prevent a return inside a single row execution. Every repeated row belongs to its eventual cycle. The equal ages cancel the partial row times at each end, so P = kT for some positive k and the pulse increment is km.

For an outgoing selector of divisor d, restoration requires d to divide km. Dividing by gcd(d,m) gives the equivalent requirement that d/gcd(d,m) divides k. This includes m = 0. Consequently T and each T d/gcd(d,m) divide P. A machine subject to jumps whose rows all emit every tick also contributes d for each selector, because it emits exactly once per tick regardless of resets.

Let H be the least common multiple of the collected divisors, starting at one. The implementation uses BigInt and can stop collecting once H exceeds the native time limit of a billion ticks. Even a partial collection divides P. A native return search must first traverse the return interval, then fit at least one further copy to skip any time. For duration t strictly below 2H, ordinary recurrence detection cannot save an occupied tick. Equality at 2H permits a skip when the start is already periodic and the search finds the earliest return. A finite search can miss such a return.

Axis uses this result to bypass futile native searches and consider early compilation. This bound concerns a full-state return. Separate coordinate laws can answer the same deadline with much shorter local schedules.

## Learning from requests

An Axis profile keys the row and age of every station and the pulse residue for every selector of divisor greater than one. If any constant XOR fails the complete sixteen-value affine test, the key also includes every input digit modulo four. Profiles use least recently used eviction. Each holds at most one feedback law, one return candidate, one anchor and one saved endpoint. Scalar summaries consume a fixed number of fields. Storage for a retained proof and integer lengths depends on the program and inputs. Eviction removes the profile's price and refusal history.

A direct sample in the priced region records the actual occupied cuts c, duration t and skipped time s. The new measured rate is c/(t−s). The smoothed cut count starts at c and averages its previous value and each new c with equal weight. A saved endpoint can answer its exact deadline or an inexpensive extension. A query with identical dynamic inputs and a measured return of lead L and period P can instead build a [checked return](../../strata/web/return.js). Verification executes the lead and one lap directly, checks all dynamic coordinates, and records cumulative increments. Replay takes L + ((t−L) mod P) ticks. The explicit Lattice anchor API also offers its tighter lead proof.

The remaining arithmetic in this section prices alternatives. All price constants are engineering estimates in occupied-cut equivalents. Wall time is recorded separately. Let N count machines plus wires, C count wires plus squared augmented widths, and D sum the reciprocals of minimum row delays. The small native path covers pressure tD below 128. The next recurrence path covers pressure below min(1,000,000, max(192N,48C)). A bounded watch ordinarily runs a native search. A final forecast call in a multi-call session with no profiles and pressure below two million can also go directly to recurrence. Wide requests and native search exhaustion can use the full compiler allowance.

The initial construction price is 256N + 24C plus a per-payload-wire term of 2 min(d,2048)(w+1)³ for destination width w. This term prices a pair of dense matrix compositions over a putative selector cycle. The cutoff matches Lattice's gap compression threshold. Dependencies, shared phases, coordinate reduction and source timing can change the actual work. After an accepted construction the global estimate averages its previous price with the measured structural bill, floored at 256N + 24C, and rounds upward.

The reuse horizon h is the largest of remaining forecast, one plus the run of increasing priced deadlines capped at four increases, and the number of previous samples capped at four. Clamp h to eight. The direct price R starts at min(5,000,000, t times the measured rate), using D before the first sample. If a skip remains possible and samples exist, cap R by the smoothed cut count. The estimated per-call price Q of applying a proof is 64 times machine count plus 3C.

An eligible measured return offers a replay price B equal to its residual duration times the measured rate and a verification price V equal to (L+P) times the rate plus 256. With no candidate, use infinity for both. Gross prospective savings are min(hR, V+hB) − hQ. Subtract the profile's previous construction bills to obtain the offer. When a feedback attempt fails or is deferred, a return candidate can be checked if V+h(B+96) is below hR. An existing matching proof takes precedence over new investment.

A prior sample, pressure above two million or a no-skip offer above four times the estimate can trigger pricing for construction. For separated delivery schedules, Axis can also consider early investment with at least three forecast uses when pressure times h exceeds 256C log₂(1+M). Here M is the largest estimated receiver selector multiple and the joint multiple must reach CM. Both estimates saturate at 2⁴⁰. These estimates affect scheduling exclusively.

## Interruption and retry bounds

| Admission resource | Price per unit | Ceiling |
| --- | ---: | ---: |
| Control steps | 128 | 32,768 |
| Stored fields | 4 | 4,000,000 |
| Arithmetic work | 1/16 | 48,000,000 |
| Tape entries | 64 | 262,144 |
| Observation visits | 8 | 131,072 |

Each resource receives the integer offer divided by its price, rounded down and clamped to its legal range. The largest price times ceiling is F = 16,777,216. An offer reaching F grants the full envelope. Lower offers must meet the current estimate and at least double the previous attempted offer on the profile. A failed bounded attempt can therefore retry on new evidence. The compiler checks resource reservations during construction. A refusal discards the incomplete law. The structural bill sums prices times reported charges and rounds upward. A denied reservation can charge the remaining allowance.

For each partial grant b, the charge per dimension is at most b because the minimum construction estimate exceeds the largest unit price. Hence the bill is at most 5b. Consecutive partial grants grow by at least two, so their sum is below twice the last grant. Their total bill is below ten times the last grant. There can then be at most one full grant, costing at most 5F. These bounds apply to a resident profile. Eviction, parent work, ordinary execution and proof application have separate costs. Cooperative structural limits give no wall-clock guarantee.

## Exactness and measurements

A saved endpoint stores copies of all payload vectors and relative counter increments. Checking every initial digit together with the profile's control fields and selector residues implies identical subsequent deliveries and autonomous steps by induction. Adding the recorded increments to new totals and advancing the absolute time therefore reconstructs the state. A prefix query resumes that state and runs its remaining interval. A watch bypasses both shortcuts. A feedback law must match its own guard. A checked return verifies its own entry and recurrence. Pricing data have no role in updating guest fields. Estimates can change elapsed time, resource exhaustion and route choice.

Session `info()` exposes routes, elapsed and nested timing samples in nanoseconds, the current estimate and a detached history. Each profile reports its last attempted grant, spent credits, measured rate, cumulative sampled cuts, smoothed direct work, sample count, growth and period floor when computed. The floor is a decimal string. The counters `priced`, `deferred`, `capped`, `interrupted` and `raised` count priced decisions, suppressed attempts, partial grants, declined partial grants and attempts following an earlier grant. A declined partial grant may also have failed at full limits. `sampledCuts` counts paid search cuts in the priced sampling path. `anchorChecks` counts the replayed lead and lap batches used to verify returns. The `units` counter sums construction bills.

With `meter:true`, the avoided field covers machine queries served by feedback, anchor, cached and prefix routes. Let rᵢ count completions at machine i between the input and actual stop, including a first-hit stop. Each occupied tick completes at least one row. A machine completes at most one row per tick because delays are positive and each jump starts a fresh interval. Thus a no-skip event scheduler would visit at least max rᵢ and at most min(elapsed, Σ rᵢ) occupied ticks. For these routes the native query cuts p execute a residual interval or zero cuts. They never exceed the direct count. Subtract p and clamp the lower bound at zero. The meter sums both exact integer bounds and the paid cuts as decimal strings, with a measured query count. Construction, verification and mathematical evaluation have additional physical costs. The meter is optional and disabled in the timing protocol.

[Tests](../tests/policy.js) include literal finite controller returns, both sides of the twice-period boundary, paid retries, a full retry on a 4,096-bit request, guard mutations, repeated profile eviction, measured return verification and simultaneous completions. The [sensitivity harness](../tests/sensitivity.py) changes five separate selection rules and requires the assertions to detect the damage.
