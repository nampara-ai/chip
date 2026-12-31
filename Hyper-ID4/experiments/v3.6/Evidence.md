# What the validation can establish

## Contract

A clock advances one instruction on a deterministic 92-bit architectural state. The ROM remains fixed for the query. PC may start inside a region and the budget may stop between any two instructions. Four register nibbles, the four condition bits, PC and all sixteen RAM nibbles must agree with the ISA. A host application must partition queries at inputs and observations, including an interrupt or a memory inspection. This study has no claim about analog evolution between such boundaries.

A verified head provides a transition, an integer clock cost and, where necessary, a bounded reconstruction suffix. The cost is positive on every certified return. The proofs cover the arithmetic and the predicates used to accept proposed regions. GCC, the OS, libz3 and the implementation of each checker remain part of the trusted computing environment. Counterexamples to altered computations test whether those checkers respond to particular faults. They establish no upper bound on undiscovered defects.

## Development history

The parent was the published v3.5 commit. The 16 published programs, archived negative fixtures, earlier test generators and exact arithmetic tables were available for development. Before freezing, two findings changed the implementation.

* A RAM64 query originally gave the correct endpoint and charged 999,999,985 clocks at PC 6. The generic cascade had claimed the return rail of a valid packed region. The clock oracle for the packed head at PC 2 predicted 999,999,995. The dispatcher now reserves certified packed paths, and the reported count matches the packed oracle. Both paths had conserved time. This exposed an accidental change of solver despite a state match.
* Following dependencies manually exposed a register-stage path that could load R0 from untracked memory. The register-stage grammar now rejects every RAM access. A separate controller can still account for the RAM field if it fits in the projected domain.

The compiler commit contains the proofs and [test protocol](Protocol.md). [The manifest](FROZEN.json) binds source and executable digests. After this point the three seeds were drawn and the [independent corpus](blind.json) was written before compiler testing. The other two generators knew the new pass designs. No compiler revision followed exposure. The commits and recorded procedure give a reproducible sequence, without an externally witnessed timestamp or blind review by a separate organization.

## Cross-checks and their dependencies

| Layer | Independent evidence | Remaining dependency |
|---|---|---|
| Instruction effects | The unpacked reference uses signed integer ranges for overflow and field arrays for the registers. Its calibration checks 1,048,576 opcode, operand and flag cases. It flips each architectural bit to challenge equality. | Both decoders use the published ISA. |
| Short circuit behavior | The 2,626-device matched electrical model visits 1,182 instruction boundaries on all sixteen programs. A separate Python CPU and four host callbacks agree at every stop. At 156 of these stops exact credit was positive. | The circuit is a model. These traces cover the recorded prefixes. |
| Long fixed endpoints | A fresh scalar traversal using the frozen parent executed 20 billion clocks. Both versions' native and exact modes, including separately compiled audit variants, agreed. | The parent scalar and planner share C instruction definitions. Other decoders test them separately. |
| Computed transitions | Certificates examine local inputs, guard preservation, costs and output restoration. Altered generated code and deliberately false formulas have to produce counterexamples. | Compiler emitters translate the mathematics by hand. The SMT obligations cover particular lemmas. |
| Interruption | The arena compares direct and three-piece execution to an independent decoder from reset, modified reachable states and arbitrary PC and flag combinations. | This is finite coverage. A common error could pass distant self-composition. |
| Timing | Host calls use an internal raw clock, a surrounding raw interval, an outer monotonic clock and CPU checks. The harness stores each result. Corruptions challenge timing, accounting and endpoint validation. | Shared clocks and a virtualized host allow correlated measurement error. |

## Arithmetic prediction of the thirteen fixed workloads

The benchmark oracle lives entirely under the experiment directory or its archived dependencies. It may use the names and semantics of a known image. The processor receives ROM bytes. It has no input for a workload name, expected period, answer or solver hint.

* LFSR32 uses the archived workload formula and a separate polynomial-power check, plus the continuous full-period tests. The audited native period has 253,403,070,405 region clocks. The nine setup clocks give 253,403,070,414 clocks from reset.
* Ordinary packed arithmetic uses v3.5's independent block prices, with a final instruction-level check. The candidate uses its new average-cost inverse on the four standard packed layouts. Packed charges also have to agree with instrumented native round counts at the corresponding boundaries.
* Counter12 and Mix32 use archived elapsed-time formulas and separate state construction. The descending register chain uses a complete reset itinerary with its own borrow-count formula. For the mixed-radix timer, digit i receives the ceiling of the previous visit count divided by the previous radix from reset. The value after n complete returns represents −n in the mixed radix. Charge every ordinary visit, reload and branch rail, then step the last complete return and partial suffix to restore scratch and flags. See the independent [cascade tests](cascade_validation.md) for off-reset starts.
* Shift8, Slew and Fork16 use a scalar itinerary of entire architectural states at the header. The first exact repeat determines a transient and a period including clocks. These reference tables differ from the compiler's complete domain of projected input fields. A second checker examines every projected transition, including inputs outside the reset trajectory.
* Hist32 uses an exhaustive laboratory sweep. For x followed by y = x + s modulo 2³², the incoming carry at bit j is bit j of x XOR s XOR y. Count those bits at nibble boundaries. The two classifier bits select one of three output increments. Accumulate 71 clocks less the number of carries and one clock for the first class. Retain a checkpoint every 65,536 updates. The odd step visits every word, so class totals are 2³⁰, 2³⁰ and 2³¹. Count each carry level independently using its quotient over the period. Both computations give **301,025,902,064 clocks** per full driver orbit. For a query, remove whole periods, use the checkpoint immediately before the requested time, finish the reference scan and execute the final traversal and suffix in the Python ISA. The [second oracle](StrideChallenges.md) uses interval floor sums. The production solver constructs modular block differences and searches the resulting index. Its table contains 1,048,577 entries of sixteen bytes each.

## Numerical controls

* [Packed inversion](Inverse.md) discharges 558 new unsatisfiability obligations across arithmetic and width cases, including partitions of the correction rule. Twelve deliberately false formulas produce satisfiable counterexamples. The emitted-C tests exercise 1,425,950 queries including trial sums above the maximum unsigned budget. Nine damaged kernels are detected.
* [Cascades](cascade_validation.md) check 3,664 orbit records, 214,500 read/apply pairs, 7,471 full queries and twenty injected faults. Reducing history reconstruction by one round gives 320 wrong states. The 28 accelerated targeted programs alone include 1,386 comparisons at the maximum budget.
* [Controllers](Controller.md) check 69,888 possible edges and 3,734,272 short stops per build. The checker also exercises 375,934 distant stops, 375,548 partitions, guard changes and resumes. Nine deliberate defects are detected.
* [Stride](Stride.md) tests phase, index, carry, accumulation, scratch and accounting. Nine mutations are detected. [Sixteen fresh cases](StrideChallenges.md) include changed periods and nonzero per-period accumulator deltas.
* The [arena ledger](results/coverage.txt) covers 124 distinct zero-padded byte images across the four reported groups. Each pass checks 3,055,112 direct calls and 3,055,112 partitioned comparisons across both modes, using 692,205,873 independent scalar steps. Release, instrumented and instrumented sanitizer builds agree. Repeated checks across builds are replications of the same cases.
* The archived packed gauntlet covers 182 width, offset and direction layouts. The older graph gauntlet checks 3,528,960 endpoints on 24 programs per pass. The SDK also checks 128 seeded ROMs, 992 damaged cache bits and 124 truncations. Test inventories may overlap. There is no grand total of statistically independent samples.

The C host and generated code both receive address and undefined behavior instrumentation in the arena's third pass. LeakSanitizer cannot trace processes in this environment. The optional Playwright launch found a Chromium wrapper with a missing executable. The extracted SDK test suite skipped that optional case. The Node.js test path checked all 18 offline examples, instruction semantics and controls. See [SDK test log](results/logs/kit.log), [stress checks](results/logs/stress.log) and [extended checks](results/logs/extended.log).
