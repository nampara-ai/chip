# Automatic route selection

The selector dispatches an ordinary query to the native event calendar, native recurrence search, a guarded hierarchy or the frozen Mosaic scheduler. The public session records decisions. Timing affects physical work and whether resource caps are encountered. Every successful route must agree on the same state and first hit.

## Proof obligations

The [native argument](Native.md) establishes exact execution and a sufficient condition for a finite dynamic return. The [hierarchy](Hierarchy.md) uses a control signature, allowing changes to the payload. The two return conditions differ. In particular a native full recurrence requires the same payloads and buses. It cannot be shared across arbitrary payload substitutions.

Here is the exact law used to reuse a native recurrence. Write the state as dynamic coordinates x and counters y. Keep every phase needed for a selector in x, including residues derived from the pulse counters. Control, bus and all payload values are included. For each step write x' = f(x), y' = y + g(x). The increment reestablishes the residue relation by the selector definition. At lead B and after L more ticks, suppose the dynamic coordinates agree. Induction gives x(B+i) = x(B+L+i) and equal increments for each nonnegative i. Thus for any T ≥ B,

$$
n=\lfloor(T-B)/L\rfloor,\quad U=T-nL,\quad
x(T)=x(U),\quad y(T)=y(U)+n[y(B+L)-y(B)].
$$

An initial dynamic match supplies identical increments even with different absolute counter origins. Time advances by T. The returned state uses the caller's origins. Monotone counters permit endpoint bounds checks. A fresh external edit requires another guard check.

The session takes B and L from a prior search as a proposal. On a subsequent unobserved request covering at least two copies, [return.js](../web/return.js) runs the ordinary event engine through B and L from that query's actual state, checks equality of all required dynamic fields and saves the resulting differences. A failed comparison declines the proposal. A later query needs an exact dynamic match and at least one full copy after B. Its residual U is strictly below B+L and fits the native duration bound. The residual run checks the input domain. A watch uses a path that checks marks explicitly. Reuse saves a law valid over multiple deadlines and counter origins. No query endpoint is cached as the answer to a future request.

## Wide recurrence

A direct native call accepts at most one billion relative ticks. For a wider orbit query the wrapper first runs a bounded 262,144-tick recurrence probe. An observed mark ends the query. If the search represents K > 0 ticks by complete copies, K itself is a valid period beyond the first return. Let H be the probe horizon. The run through H−K omits those copies, so H−K and H have equal dynamic coordinates including payloads. The wrapper evaluates that earlier endpoint and checks equality. The difference vector gives the increments over K ticks. Repeatedly adding the vector is justified by the same law. A watch silent through H is silent over those copies. The final remainder below K runs in the native engine. All time arithmetic outside the bounded kernels uses BigInt.

The reported lead and period come from the first probe with the original origin. The remainder query has its own origin and can have a shorter apparent lead. The reported skipped ticks cover the primary trajectory. The cut and comparison counts also include the second probe. A failed wide search raises a resource refusal. The automatic route can try other representations. Extremely sparse recurrences and long transients can exceed the probing budget.

## Price model

The [policy](../web/economics.js) estimates event pressure as duration times the sum of reciprocal periods over cell clocks and reciprocal minimum row delays over machines, capped at 10^12. This is a heuristic. The short route runs the direct native scheduler below a threshold of max(256,64 times graph size), where size counts nodes and wires. Beyond that threshold the default session keeps up to four profiles, with least-recently-used eviction. The key summarizes control state and selector residues. It omits payloads. Mathematical laws apply their own guards regardless of the key.

* A long request whose wires are all eligible for accumulation can use Mosaic's autonomous summaries. A graph with no wires is included.
* For a directed acyclic machine graph, compare anticipated work with 128 times graph size times squared augmented maximum width. Large requests can justify a first-use hierarchy. The policy also attempts mathematical compilation for wide coupled requests without a watch.
* For more general interactions, estimate cuts from recent observed work scaled by horizon growth, and price proof attempts in units proportional to the probe limit, node count and augmented width. The default search prior is 32 times that product. Anticipated use takes account of the explicit request count, rising deadlines and recent recurrence savings. Repeated successful orbit skips favor reuse. Each resident profile attempts hierarchy construction at most once.
* Otherwise try recurrence for a new large profile, then use observed skips, new horizon size and recent route times to compare candidates. Explore the orbit route periodically. Mean times use a one-quarter weight for each new observation. Retain refused proof costs. A plan that already exists can take priority when its observed query time is competitive. Native, hierarchy and Mosaic resource refusals can move the decision to the next eligible route. Invalid inputs and failed proof checks propagate.

These constants are workload-independent tuning priors. The compiler has no application names, expected times, expected periods or workload identities. Estimates do not establish mathematical validity or a guaranteed competitive ratio. Trivial small calls can cost less than selector bookkeeping. Input probes, copying, validation and timing instrumentation also consume host work. The [measurement protocol](Measurements.md) charges the full call, including compilation on designated fresh runs.

## Session API

Call plan.session with optional uses, profiles and attempts fields. The accepted ranges are 1 to 1,000,000 expected uses, 1 to 64 resident profiles and 1 to 4,096 probes per core. Defaults are 1, 4 and 256. The same session handles repeated reset queries, changed inputs and resumptions. plan.advance uses its own default session.

The info method returns an independent copy. It records completed requests, route counts, resident profile count, attempted and declined hierarchy builds, hierarchy build nanoseconds, attempted return-law checks, their nanoseconds, return-law uses, failed route counts and their elapsed time. Successful call times include internal attempts. Nested times should not be added to complete times. The top-level compile time is separate. Work metadata differs by route. A hierarchy refusal returns a fallback runner and a reason, with accepted set to false.
