# Charging for compilation and reuse

Freeze the new portable compiler and [measurement driver](race.js) before generating SEED from 32 random bytes rendered in hex. The prior Dispatch application and [arithmetic controls](../../dispatch/tests/controls.js) are development examples. Draw 64 fresh configurations using its seeded family, independently of the blind ROM study. Preserve the unchanged default layout separately. The draw and ledger are local records.

## Requests

Each trajectory in the primary experiment starts from a prepared board and state. Hold firmware, wiring, open status, dwell and read-only registers constant. Run 100,000 beats with quiet publication. Reuse the plan for five further requests of the same duration. Their starting queues are pairwise distinct, including the first input. Vary cooldowns in the legal range. Each layout reuses these same six requests in every method and round. Rotate the five warm requests by round. Each run must return all eight complete architectural states, zero public masks, the full shared duration and the exact count on every wire. The reference uses an absolute next-eligible departure time, simultaneous arrivals and direct execution of every beat. Reconstruct the last pre-arrival queues, post-beat cooldowns and final flags independently of the virtual processor.

## Methods

| Name | Computation |
| --- | --- |
| direct | Previous application's arithmetic control, stepping all stations every beat |
| whole | Domain-specific queue and cooldown recurrence with whole-layout repetition |
| parts | Same recurrence with a precomputed partition along open routes |
| dispatch | Previous portable Dispatch compiler using automatic policy |
| auto | New compiler using automatic policy |
| project | New compiler requesting projection wherever supported, with partitioning available |
| merged | New compiler requesting whole-network projection |
| reused | Automatic mode with expected use count equal to the trajectory length |

## Three studies

* **main** compares direct, whole, parts, dispatch, auto and project under the six-request protocol above.
* **short** uses the same prepared layouts and starts at 10,000 beats per request. Compare whole, dispatch, auto, reused, project and merged. This duration probes the promotion decision on shorter requests.
* **long** uses the default layout only, with 64 requests of 100,000 beats and the same methods as short. All 64 initial queues are distinct. Include the per-call average over the final 32 requests as an additional steady reuse measure. This is a separate process from main and short.

Whole and parts reuse the prior control's station update, checkpoint and folding code. Partition construction is charged once per plan. All domain methods can assume the railway rules, including the formula for regenerating scratch registers from one final beat. Compiler methods receive machine descriptions, initial states and the deadline. The reused policy also receives the planned number of requests. Count work as station-beats for the domain methods and device-instructions for the compiler methods. Each quiet execution must account for the entire requested work.

## Procedure

Use Linux and Node.js 24. Pin the measurement process and all children to one logical processor. The main experiment has a warmup and six measured rounds in the same process. Rotate a six-method Williams design across layout and round. Every method occupies every order position once per layout in the measured rounds. Every ordered pair of distinct methods occurs once in adjacent positions per layout. Keep raw warmups, pauses and outliers. Report wall time with the monotonic process clock. No threshold or timing victory gates correctness.

Time setup for a new plan, then its first execution, then each reused execution. The cold metric spans construction through first answer, including any lazy compilation. Warm is the mean of all later calls in that trajectory. The complete trajectory charges all calls and setup. Each answer includes full output materialization. Exclude creating descriptors, computing oracle results, output checks, rendering and teardown. Clock reads, internal allocation and collection during the timed spans remain charged. Fresh plans can share runtime optimizations, including V8 code caching for identical generated source.

As a second control in main and short, run the default case six more times per method, every trajectory in a fresh process. Start the timer after loading modules and preparing inputs and reference results. Each sample includes the first invocation of that method in its process. Exclude process launch and module loading. Treat these as a separate distribution.

Report medians over six measured trajectories per layout. For fresh layouts, report minimum, median and maximum of layout medians. Compute paired time ratios from like-for-like layout medians and report their median and win counts across the 64 fresh layouts. Treat one machine, one application family and one seed as limited evidence. Preserve setup losses, switching behavior and any fallback. Timings carry no hardware frequency interpretation.

## Reproduction and archive

The JSON ledger stores host metadata, the draw seed, a digest of expected output signatures, the fresh-process rows, then the main rows in execution order. Each row holds round, layout, method, one setup interval and one interval per query in nanoseconds, cold nanoseconds, trajectory nanoseconds, six work counters, one mode per query and the digest of the actual answer vectors in canonical input order. Intervals contain setup, first execution and each of the warm calls. Counters contain explicit, compiled and folded units for the first call followed by their warm totals. Modes use canonical input order. D denotes direct, W whole, P parts, S sparse, L dense, G projected components and J projected whole network. The five or 63 positions after the initial input correspond to generated start indices in ascending order. The warm call at zero-based position j uses start index 1 + ((j + round) mod warm count). The warmup has round number zero. The verifier recomputes oracle digests, timing and work sums, order and summaries. It also checks legal modes and consistency with compiled work. It injects damaged records covering identity, timing, counts, modes and signatures. Such checks establish internal consistency. They cannot attest the host clock independently.

Run `make verify` to check the archive and `make test` to replay all six methods on every input. Use `make race CPU=3` to collect new timings under the product build directory, substituting an allowed CPU index. The development target `make audit` uses a fixed development seed and a maximum of four layouts from each study.
