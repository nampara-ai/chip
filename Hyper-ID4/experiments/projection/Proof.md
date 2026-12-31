# From an instruction network to a smaller recurrence

[Compiler](web/projection.js) · [Reference semantics](../dispatch/Proof.md) · [Verification](lab/README.md) · [Exhaustive example](tests/history.js)

The subject is the architectural state of a deterministic instruction machine. ROMs, masks, wires and write order stay fixed during a query. The host supplies each starting state and a nonnegative integer deadline. The machine must stop on the first public clock, even if that clock equals the deadline. It must preserve all simultaneous hits, all delivered nibbles and every required count. An interactive host can change state or replace the configuration after a return.

The derivation below is a pen-and-paper argument about the implementation. The automated evidence consists of differential, exhaustive small-domain and fault-injection tests. A proof assistant has yet to verify the implementation.

## 1. Recover a synchronous interval

For device i, let P be the smallest positive power of two dividing 256 such that shifting every address by P leaves the entire padded ROM unchanged. This includes all 256 bytes, even unused addresses. Require P equal to 256 whenever a watch tests any PC bit or a wire reads the PC. A shift by P otherwise preserves the opcode, data transition, possible masked events and payloads. Every branch uses a relative offset, so its new address translates by the same amount modulo 256. Induction gives translation symmetry for every trace. The emitted PC can therefore advance by a known stride while the reduced recurrence omits it.

Start each device at the residue of its supplied PC modulo P. At each clock extend the set of possible PCs by the unique successor for ordinary operations and unconditional jumps, and by both successors for conditional jumps. Include branches with mutually inconsistent histories. This is a conservative overapproximation. Mark the fields each possible instruction can write. A return is a positive clock t when the set contains one PC and it has the same residue as the entry. Its difference from the starting address gives a stride modulo 256. The induction above allows the same proof to repeat from that translated PC.

The least common multiple of the individual return times gives a shared interval L. Multiply each individual stride by its number of returns in L. If any necessary bound fails, the prior Dispatch compiler takes the request. Current bounds include 256 shared clocks, 32 simultaneous PC alternatives per device, 32,768 weighted site visits, 64 devices and 512 links. The cost of this conservatism shows up in the irregular carry and unequal-path controls.

## 2. Lower all effects in clock order

For each device start with 21 nibble-valued coordinates. These represent four registers, one flags nibble and sixteen RAM digits. Mark every possible destination of an incoming transfer as writable in addition to the ROM write set. Each untouched coordinate is immutable throughout the trace. Substitute its supplied value and guard it on entry. This can include unchanged input fields that happen to be irrelevant. A guard mismatch causes a fresh specialization or ordinary execution. PC residues are also guarded.

On each clock the compiler maintains a map from possible PC to a predicate and a vector of symbolic values. The entry predicate is true. Under every concrete assignment exactly one incoming predicate is true across the device. For a branch split its guard between the branch condition and its complement. If two paths reach the same PC, combine their predicates by OR and each field by selecting the incoming value when its predicate is true. Contributions are mutually exclusive. Values on unreachable paths are immaterial.

The arithmetic operations implement the scalar nibble equations. For addition or subtraction let y be the second operand or its four-bit complement, and let e be zero or one respectively. For r equal to a plus y plus e, the low nibble is the result and bit four supplies carry. Overflow occurs when a and y have the same sign and the result has the opposite sign. Logical operations preserve carry and overflow, shifts replace carry, and every flag-writing operation derives zero and sign from the low nibble. Loads, stores, immediates, register moves and relative branches follow the [scalar definitions](../../include/id4_state.h).

Compute matches using each path's fetched opcode and post-instruction state including its actual successor PC. OR together every way a given wire can fire. Multiple matching bits generate one firing. Choose the payload from that same post-instruction state, reduce the signed scale and bias modulo sixteen, and preserve the result before any writes. Apply the pending writes to every affected path in three ordered passes, SET in declaration order, XOR and then ADD. Increment counts even when the destination remains unchanged. Thus symbolic execution represents the same synchronous delivery as the reference on every internal clock, including multiple firing times within the interval.

For the purpose of deciding whether to commit a whole interval, take the OR of all public predicates inside it. Evaluating this Boolean may inspect the mathematical continuation past the first hit. The continuation has no externally committed effects. The final DAG has outputs

$$
T(x),\qquad W(x),\qquad E(x)
$$

for the full next state, the vector of wire firing counts and the existence of a public event. The preceding inductive construction establishes equality with the concrete unbroken L-clock trace. The program only commits a full interval when E is false.

## 3. The smaller state and the history bound

Remove identities from the mutable output indices. A syntactically unchanged input passes through every iteration and can be loaded once. Let M be the remaining indices. Let D(f) contain the mutable inputs reachable from expression f in the simplified DAG. All simplifications preserve values over four-bit data and Boolean predicates. Dependence is conservative. An unused expression branch can keep an unnecessary coordinate.

The initial required set for information leaving the computation is

$$
O=D(E)\ \cup\ \bigcup_j D(W_j).
$$

Each wire's count is a separate observable. Even a transmission that always adds zero can require historical state. Starting at the full mutable set, iterate

$$
K_0=M,\qquad
K_{r+1}=O\ \cup\ \bigcup_{i\in K_r}D(T_i).
$$

The operator on sets is monotone. Its first result is contained in M. Induction then gives a descending sequence. In at most the size of M strict decreases it stabilizes at K. This greatest fixed point retains all graph cycles, any information feeding them and everything needed to generate reports. It has a direct operational meaning. Computing the next K, W and E needs only the previous K and invariant inputs. The compiler calls the bit width of K the repeat key. This method gives a sufficient key. Algebraic relationships between coordinates may allow further reduction.

Write H for the number of strict decreases. Suppose two full inputs share their invariant values, PC residues and coordinates in K. Their projected traces agree forever, including all reports. A removed index j can feed only indices removed strictly earlier. If j fed an output still present in the preceding set, j would survive this round. Hence a path following dependencies backward from any discarded output visits discarded inputs in strictly increasing removal-round order. It reaches K or constants within H steps. Unroll a discarded output H times and every remaining leaf is a constant, an invariant or a K coordinate. The complete mutable states therefore agree after H simultaneous steps.

For a quiet query of n whole intervals, execute the reduced recurrence for max(0, n minus H) steps and update every count. Leave the unused scratch coordinates at their entry values during this phase. Evaluate the full expressions for the final min(n, H) steps. The path argument proves that these final steps recover every scratch field. When n is smaller than H, the original scratch state has remained available.

## 4. Folding, public events and exact stopping

If the projected vector at a checkpoint equals the current one after p positive quiet intervals, the projected future repeats with period p by determinism. For any k additional complete periods, multiply each counter difference over p by k and add it to that counter. The search uses full coordinate equality. Checkpoint distances double until a repeat is found. No assumed period enters the compiler.

With private reporting only, each connected component of retained nontrivial communication can run this procedure separately. Every possibly active link capable of changing state joins its endpoints. An ADD or XOR with both coefficients zero modulo sixteen has a source-local firing count. A zero SET can change state. The emitter checks that all values read by a component are local to it. Every component finishes the same requested number of intervals. Combining disjoint writes and count indices therefore commutes.

When a public hit remains possible the compiler generates one whole-network kernel. It computes the complete vector on explicit intervals and checks E before committing the writes or counts. Folded repeats always leave H explicit intervals at the end. A public stop before recovery would require E to change on a repeated projected orbit that has already completed without a hit. That contradicts the closure of K and the inclusion of E. If the first hit occurs without such a repetition, every previous whole interval updated the complete vector. Thus stopping before the triggering interval leaves an exact full state in either case.

Given a budget B, attempt the integer part of B divided by L full intervals. If a public interval is encountered, send its original entry state to Dispatch for at most L clocks. The fallback returns the first public clock, all simultaneous masks, all private and public writes and the exact tail count. Otherwise Dispatch handles the final residue shorter than L. Clock counts and wire totals add under concatenation. On a zero deadline no instruction or delivery takes place.

For device i, t committed intervals advance its actual PC by t times its stride modulo 256. Multiplication uses only the low byte of t, so no large intermediate is needed. No host edit is crossed silently. A new input must satisfy the specialization guards again.

## 5. Numeric and deployment constraints

Portable budgets are bounded by the smaller of two to the forty-eighth and the largest exactly representable integer divided by twice the device count, rounded down. Per-wire counts are at most the budget. Intermediate repeated count products are at most the corresponding skipped clocks. A nonintegral quotient with integer numerator at most two to the forty-eighth and denominator p lies at least 1/p below the next integer. Binary64 division error times p is at most the numerator times two to the negative fifty-second. It cannot round this quotient upward through the next integer. Expressions use nibble operations and bounded interval counts. Watch-set bit operations use BigInt.

The same expression graph produces portable JavaScript and C17. The C prefix checks sizes, flags, guarded values, PC phases and budget before mutation. It uses uint64_t counters and bounded unsigned temporaries. The bridge pairs this prefix with the same machine's Dispatch plan. A guard refusal leaves the state intact for a full ordinary query. The prefix exposes individual wire counts. The C bridge matches the earlier aggregate route interface, and the independent C laboratory separately checks each edge. The two generated backends share an analysis and can share a mistake. This is why the Python oracle and the arithmetically specified histories matter.

## 6. What the choice of strategy can change

Projected components, a single projected network and the prior scheduler implement the same first-stop contract. The choice depends on budget, recent public gaps, accumulated work, expected reuse and measured per-interval cost. It affects setup time, executed work, memory use and diagnostics. The contract above gives the same architectural result for each admissible strategy. No optimality or universal sublinear running time follows. With no short repeat, the generated recurrence can still run for every interval.

This proof treats intermediate events exactly as declared. Applications requiring additional external observations must declare them before compilation or stop at those deadlines. Analog behavior, transistor timing and the physical wall-clock rate of a particular device are outside the model.
