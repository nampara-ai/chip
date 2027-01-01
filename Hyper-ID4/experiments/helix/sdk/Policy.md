# Selector and public interface

Use `const H=require("./web/helix.js")` from this experiment. The [entry point](../web/helix.js) supports the normalized [Strata declarations and snapshots](../../strata/README.md). Inputs are ordinary data objects, dense arrays, exact BigInts for time and totals, and bounded whole numbers for digits, row indices and periods. The largest representable absolute tick is two raised to 4,096 minus one. State and hit determine the semantic answer. The route and counters under work describe the physical method.

## Calls

| Call | Result |
| --- | --- |
| H.compile(spec,options) | A plan. Supplying explicit Strata options, including proof, invokes full upstream validation immediately |
| H.compose(plans,bridges) | One compiled plan with remapped ports and wire order |
| p.initial(), p.edit(s,id,command) | Reset or edited snapshot |
| p.advance(s,t,watch) | One automatic query in the default session |
| p.session(options) | A separate adaptive session sharing the immutable plan |
| p.native, p.orbit, p.mosaic, p.direct | Native event, native recurrence, Strata's Mosaic calendar and literal interpreter with the same query arguments |
| p.anchor(s,duration), p.verifyAnchor(s,claim) | Build or independently re-establish the [bounded return](Anchor.md). A missing witness raises a RangeError |
| p.feedback(s,limits), p.verifyFeedback(s,claim,limits) | Compile or recheck [feedback laws](Feedback.md). A resource refusal returns an unaccepted runner. Invalid proofs throw |
| p.hierarchy(s), p.verify(s,claim) | Original Strata hierarchy and certificate functions |
| p.proof(), p.relations, p.history(), p.product(s) | Upstream declaration certificate, relationships, history and product operations |
| runner.advance(s,t,watch) | Answer a relative duration, including the final tick. A watch has node and event fields |
| runner.info(), runner.proof() | Independent metadata and detached claim. Unaccepted feedback returns a reason and null proof |
| session.info() | Counts and cumulative planning costs. p.info() also includes initial compileNs |

Use structuredClone for a detached certificate. Feedback accepts positive optional steps, lifts, space and work budgets up to the defaults in [Feedback.md](Feedback.md). The steps bound covers occupied batches across all components. The entry guard allows changes to affine payloads, compatible high digits of lifted payloads and counter translations preserving selector phases. A miss or explicit refusal delegates to Strata. For another very large query from a changed phase, compile again or call p.advance to let a new profile qualify.

## Cost boundaries

When all nodes are timed machines and no options are supplied, the compiler normalizes and freezes the program, constructs the native image and creates callable methods. It delays the upstream Strata product, declaration relationship proofs and related structures until a caller uses a method requiring them. The native and feedback paths read the validated data directly. No deferred commutation or hierarchy claim participates in their execution. Access to the upstream relationship object or a proof also triggers construction. Timed fresh requests pay for every structure they actually invoke. Each fresh benchmark receives a new plan.

A session accepts uses in 1 through 1,000,000, profiles in 1 through 64 and attempts in 1 through 4,096. Defaults are 1, 4 and 256. The last option is for delegated Strata probes. Every policy uses the same program semantics.

## Decision procedure

[policy.js](../web/policy.js) tests directed cycles by repeatedly removing zero-indegree nodes. Sorter networks delegate to Strata. Acyclic networks use Strata's depth-aware methods first. For an exhausted wide query on acyclic machines the planner can try the bounded feedback solver. This preserves the earlier sparse-chain representation.

On cyclic networks measure pressure as the deadline multiplied by the sum over machines of reciprocal minimum row delays. This estimates the work of processing the schedule from the current state. Initial partial ages, simultaneous events and cancellations affect actual work. For size N equal to nodes plus wires and C equal to wires plus the sum of squared augmented widths, the planner reserves detailed profile tracking for pressure at least min(250000,max(256N,384C)). It uses native scheduling under 128 and native recurrence through the rest of the short range. A final forecast request without an existing profile can also take recurrence directly. Very wide requests bypass those short routes. Floating point values enter prices and limits. Exact control, guards and accounting use integer arithmetic.

Each profile binds rows, ages and selector residues, plus low digits when nonlinear commands are present. The least recently used profile is evicted at capacity. A successful proof still checks its own full guard. Negative feedback construction results suppress attempts at equal or smaller budgets on that profile. Repeated requests can increase the allowed discovery work. The regular limit in occupied batches is pressure divided by 64N, rounded down and clamped to 32 through 32,768. A wide request can use the full allowance.

A native return has a checkpoint H and period L. The expected replay length at T≥H is H plus the remainder of T−H divided by L. Price that residual using measured boundaries per physically processed tick. Compare the resulting count with (384+9C) divided by the square root of remaining uses capped at eight and floored at one, rounding up the result. High residual cost, prior work above three times that target, or pressure above two million can justify a feedback build. The policy rechecks the cost of an already established anchor at a new horizon. An economical deferred anchor proposal from a previous unwatched affine call is considered when more than 256 boundaries were processed and a full copy fits. A native time range failure can route to a larger mathematical proof. A certified hit always stops at the first mark. A failed proof can cost time. Exhausting all supported routes raises an error.

These thresholds are heuristic tuning choices. Input identifiers, seed values, application names, known results and timing ledger entries never participate. A wrong price can select a slow path. A law still has to satisfy its guards. The native and compiled routes count wall time separately from simulated work. The feedback skipped field measures a common overlap of complete-period coverage. The cuts field on a compiled feedback query counts zero native calendar cuts. Matrix work, partial tapes and proof construction still consume host work.

## Interpretation of statistics

Each completed call increments requests and one route count. The outer elapsedNs includes delegated calls. trials and declined refer to Helix feedback builds. buildNs and anchorNs are nested construction intervals, failures and failedNs track caught native event-budget failures. The delegated Strata optimizer has its own internal accounting. The timing protocol uses outer call durations so lazy initialization, polling, failed attempts, guards, residual execution and delegated work all cost time. The counts cannot be added together as an estimate of CPU cycles.
