# Selecting a Residue execution route

Create a session with `require("./web/residue.js").compile(program).session(options)` in the Residue directory. Call `advance(snapshot, duration, watch)` and inspect the session with `info()`. A separate session starts with empty stores and fresh price estimates. The implementation lives in [policy.js](../web/policy.js).

The [Spectrum policy](../../spectrum/sdk/Policy.md) specifies the inherited option ranges, control and payload profiles, structural prices, grants and refusal handling. The [Axis policy](../../axis/sdk/Policy.md) covers the saved endpoint, checked return, occupied tick bounds and period argument. Residue changes the following decisions. All price coefficients represent engineering priors in occupied cut equivalents. Guests observe exact state and first watched events under the original simultaneous batch contract. A poor forecast can consume host resources and change which resource ceiling a query reaches.

## Cheap decisions before discovery

Let N count machines and wires, C count wires plus the sum of squared augmented payload widths, D sum the reciprocals of the minimum row delays and M count machines. For duration t, write

$$E=tD,\quad S=256N+24C,\quad Q=64M+3C,\quad L=\min(10^6,\max(192N,48C)).$$

E estimates direct effort, S prices startup, Q prices an application and L separates short requests. Spectrum's gate for acyclic graphs and cells still applies. Let P be Spectrum's structural discovery threshold. Separate discovery requires an enabled probe and some receiver with multiple incoming payload wires.

For machine graphs with one row per controller the selector can compute a common period floor H before looking at the snapshot. Every valid controller has row index zero. For each autonomous source, every return spans an integral number k of its row intervals of duration T. If the source emits m pulses per interval, every selector divisor d requires d to divide km. Therefore T and T times d/gcd(d,m) divide every return. For a resettable machine that emits every tick use its outgoing divisors. The least common multiple of any processed subset divides every return, even when accumulation stops at the duration limit. The two copies needed to find a return and skip one imply t below 2H precludes a native recurrence skip. With multiple rows the early floor is one. Priced profiles can compute the stronger inherited floor from the actual control state.

Within the native duration limit, E below 128 goes directly to native. A short request with E below L normally goes to recurrence search, or directly to native if a receiver has multiple payload inputs and t is below 2H. An unwatched short request with separate discovery, a positive memory hint and E times the remaining forecast clamped to one through eight reaching 2S can enter pricing early.

An additional native route applies before profiles exist, with separate discovery enabled, endpoint reuse disabled, no watch, bounded duration, E below two million and t below 2H. Let f be the remaining forecast and c the number of previous calls on this route. Give the first calls a prospective credit

$$b=(E-Q)\min(8,\max(1,f,\min(c+1,4))).$$

If b is below both P and the unprobed setup estimate, and either b is below 2S or the memory hint is false, execute directly without opening a profile. This avoids paying profile, probe and graph pricing overhead on short runs. The native path validates the input. Subsequent calls can qualify for discovery.

## Learning across changes

With separate discovery, the selector records the latest eight profile lookups after the first. Use the resident hit fraction p, initialized to one for empty history. Let h be Spectrum's horizon from the forecast, sample count and recent growth, bounded by eight. Use

$$a=\sum_{j=0}^{h-1}p^j.$$

Under independent continuation probability p, reaching call j+1 requires j successful continuations. The expected number of calls through h is the sum of these probabilities. Real traffic can be correlated, and resident hits can belong to multiple profiles. The estimate is advisory. Residue uses a throughout ordinary pricing, including discovery, unprobed build credit, distributed work and checked return comparison. A stream of misses gives a single call of prospective savings.

For the latest accepted separate inspection retain its initial quoted setup plus that inspection's structural bill. Clear this prior for a setup clipped to the full grant. Following a profile miss, a partial discovery offer that covers its base price and surcharge must also cover its base price plus this prior. Deferral here increments `repriced`. Each resident slot keeps its own spent units and retry history. Successful builds update their respective setup estimates. Full grants, mandatory fallback and watches retain the Spectrum rules.

## Pricing a finite suffix

When P exceeds 4S, a lazy [hint](../web/memory.js) tests the all-ones vector and the first basis vector under binary matrices in declared row order, with bounded work. Vanishing of both vectors suggests a candidate. The hint can miss a valid schedule or accept a surviving direction. For example a map with sole nonzero output coordinate one equal to the sum of input coordinates one and two kills both trial vectors and fixes the second basis vector. The selector test includes this counterexample.

A positive hint reduces the minimum discovery price to min(P, 2S) and waives the coupling surcharge. Discovery checks the actual schedule and supplies the group classification. For a certified memory group of augmented width n with m ports, r retained row operations and d possible deliveries, add

$$n^2(2+m)\quad\text{to setup},\qquad n^2 r+2nd\quad\text{to application}.$$

Other groups use Spectrum's periodic term prices. Sum these contributions with S and Q respectively, clipping each total at the full grant. A mixed program can receive the hint from one cheap group and still require expensive periodic construction elsewhere. The proof obligations for each receiver apply independently.

## Guarded sharing and accounting

A new profile can borrow a resident law associated with the same control slot. With `reuse:false` a recent resident law can also serve an unwatched request before short routing, after the tiny native gate. In both cases [feedback.js](../web/feedback.js) validates the actual snapshot and checks the law's guard. A profile key includes conservative low payload residues for nonlinear programs. A particular law can admit several such keys. Each use checks eligibility again. Saved endpoints still require exact digit agreement. Evicted keys cannot supply a law.

Setting `probe:false` disables separate discovery, the cold credit path, the memory price hint, discovery surcharge, repricing and hit fraction discount. Direct feedback construction can still prove finite memory. Guarded resident reuse and the single-row floor remain available.

| Session field | Meaning |
| --- | --- |
| cold | Direct native calls under the prospective credit rule |
| noSkip | Cold calls plus priced decisions below twice their return floor |
| sampledCuts | Cuts from cold calls and successful ordinary samples |
| shared | Applications borrowed across profile keys |
| traffic | Recent resident hits, oldest first |
| repriced | Partial discovery offers deferred by the last accepted quote |
| priorQuote | Retained structural estimate or null |
| memory | Session hint, null before evaluation |
| threshold | Structural threshold before any hint discount |

On completed call sequences, cold ≤ noSkip ≤ cold + priced ≤ requests. The partial grant doubling and per-resource charge proof from Spectrum apply separately to each resident slot. Eviction resets that slot's charge history. Measured wall time includes selection overhead, which can dominate small requests.

Run `node tests/policy.js --faults` for deterministic route, accounting, state, guard, boundary and mutation checks. The harness executes an unchanged copy before and after isolated mutations, requires an assertion failure for each mutation and compares the intact summaries. Performance measurements belong to the [timing campaign](Timing.md).
