# Exact endpoints under adaptive retention

[Implementation](web/steward.js) · [Frozen Weave proof](../weave/Proof.md) · [Tests](tests) · [Scalar audit](native/README.md)

## Contract

Fix the program, delivery rules, observations and specialization. A tick performs a deterministic instruction, tests the watches, samples every selected payload from the same post-instruction state, then applies SET wires in list order, XOR wires and finally modular ADD wires. Its output includes one count per triggered wire and the complete set of public hits. A public hit ends the request after delivery, including at the requested clock. Each positive return is the first later visit to the entry PC modulo the certified program period. A clock query can stop between returns. Returns, clocks and wire counts start at zero on every request.

The claim concerns the exact digital endpoint, observations and counters returned by each successful complete request. A marked cut is a scalar prefix. The caller must honor cuts and refusals. Host edits occur between requests. A new device, ROM or observation contract requires a new plan. Internal circuit waveforms are outside this state model.

## Separating untouched data

Write the 92-bit state as (x,y). Let y consist of all RAM digits missing from the certified stage owners. The [stage builder](../confluence/web/stages.js) proves its paths across all sixteen values of each newly entered digit and the partitioned domains of preceding digits. Each load needs a defined cell, each store a writable cell. For a possible observation the masked RAM operands must be defined. An effective incoming wire needs a defined target and its nonconstant RAM payload needs a defined source. A shadowed SET may lose its payload. A zero ADD or XOR leaves its target unchanged. Counts still depend on the trigger. The builder verifies every effective observation on the instruction trace, including the rest of a traced return after a public hit. Any unproved dependency rejects this table.

Consequently, at every reached instruction of every certified return, x determines the instruction, effective observations, live payloads and all writes to x. Nothing writes y. By induction over the instruction trace, even if some components of x are temporary, the observable transition factors as

    (x, y) ↦ (F(x), y)       output = H(x).

This identity is restricted to reachable prefixes covered by the proof. The next return restores the entry residue and upper registers, so induction restarts for each complete return. If the program period is less than 256, the stage builder requires the byte pattern to repeat and rules out PC-dependent watches and payloads. The full PC still travels with x.

Replace y by zero on graph entry. At every clock, including zero and the first public hit, lifting the result by restoring the original y recovers the caller's entire state. The forward traces of counts, clocks, hits and entry visits are identical. For k passive digits one canonical start represents exactly 16^k concrete assignments of y at a fixed x. The number of those assignments actually requested controls the benefit. A shared key is the complete canonical state packed losslessly into six 16-bit code units. Different upper parameters and entry PCs have separate tables. Failed certification sends the original unmodified input through fallback or refusal. The proof does not rely on a finite set of observed canary values.

## Equality inside an interval

The underlying [path engine](web/paths.js) inherits Weave's independent-stream evaluation, positive clock inversion, exact scalar suffix and complete-state cycle reduction. Suppose two prefixes reach the same canonical state at histories A and B, each a vector of clocks, completed returns and ordered counts. For any suffix prefix H, determinism gives histories A + H and B + H. Given a target t after A in a chosen coordinate j, ask the donor for B[j] + t − A[j], then add A − B to the additive fields. The endpoint, public mask and final partial length come directly from the donor. At the boundary itself the private prefix suffices. Induction along links proves the same identity through any retained chain. Cycle lengths and positive clock costs remain unchanged.

For a finite independent interval the next interaction lies exactly one return after its last independent return. In a public terminal interval there is no post-event state that can be used for a continuation. Steward records the last pre-event state and its complete prefix vector there. A new interval computes its own pre-event state as part of ordinary extension. If those two states agree, linking at that pair is valid by the preceding identity. The original scalar stop still delivers the public event at its precise tick. The terminal record may also serve as a full-state anchor. The policy seeks a sufficient common return. Earliest-match bisection remains available with adaptive disabled, using the aligned monotonicity argument in the Weave proof. An abandoned search leaves the ordinary per-path evaluator in force.

## Graph lifetime and work bounds

Each link points to a sealed path. An open path has no dependents. A sealed path never gains an outgoing edge. Order by sealing time proves acyclicity. Removing an unpinned vertex decrements the donor's reference count exactly once. A planned sequence of removals simulates these decrements locally. It commits the entire list on success. On rejection the tentative link is released and other paths keep their references. A resident being extended can be discarded because it was open. A resident sealed path always fits back in its previous space. Thus no retained parent can dangle.

Let R be the root limit, W the wire count and S the configured slots. Per bank the persistent ceiling is

    B = min(S, floor(2097152 / max(1,W))).

A path with e extensions occupies 1 + e slots. The candidate is evaluated outside the retained set. Its scratch cost is at most 1 + min(4096, floor(1048576 / max(1,W))) slots. This can exceed a deliberately tiny retention budget. While answering, a temporary link can add one level to a retained chain. The plan keeps two proof banks and a window of 4R recent graph requests per bank. The number of retained vertices is bounded by R per bank. Stage tables, scalar buffers, BigInt limbs, copies, runtime overhead and garbage awaiting collection occupy additional space. Guest coordinates and deltas use BigInt. Ordinary calls at most 2^40 returns through at most 256 ticks each fit within 2^48 clocks. Counts grow by at most one per wire per tick.

## What the policy estimates

Within the recent window let f be request frequency and s occupied slots. Score a path by max(0, f − 1) times s, an estimate of repeat construction avoided. On pressure, tentatively remove least frequent leaves first, breaking ties by recency. If the sum of scores removed exceeds the candidate score, bypass admission. The retained score over that choice never decreases for the current frequencies. This is a local comparison with frozen weights. Sliding the window, extending an open path, and changing admissibility can change the next comparison. A one-use zero-extension link also bypasses storage. Keeping the window longer than twice the capacity lets a cold candidate compete against a full set of twice-used starts without automatically erasing their evidence.

When a search against sealed donors ends in an independent seal, cycle or public stop without a link, defer one eligible search, then double the deferral on consecutive such failures up to R. Success clears the deferral. Revisits of already completed paths require no search. This bounds the pause in eligible opportunities. Later changes in a workload can still go undetected for several calls.

For predicted direct cost D in units of one scalar clock, marginal graph cost M, fixed cost P, expected remaining calls h and accumulated credit C, the dispatch estimate uses

    r = max(0, D − M)
    compile when r > 0 and (ready or C + h r ≥ P).

A clock target supplies D directly. A return target scales by the estimated direct return cost. For identical repeated requests with unknown reuse, positive r and cold tables, the decision first crosses after ceil(P/r) requests. The test reconstructs this crossover from the learned prices. The early scalar bound uses the global minimum marginal and maximum return price. The long bound uses the largest sampled sum P + M. With componentwise medians of three neighbors, the two sets of at least two samples at or above each median intersect, so their sum cannot exceed that bound. Every predicted return costs at least one clock. These comparisons permit inexpensive dispatch outside the uncertain range.

The [calibration](train/Protocol.md) and the replacement score are empirical heuristics. Timing error, missed joins, cold starts and unexpected new inputs can all raise cost. Neither the heuristics nor elapsed time authorize a state transition. The graph and scalar evaluators carry the exactness obligation separately.
