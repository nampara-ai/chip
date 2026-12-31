# Reverse-orbit check of the three published streams

[Release](results/oracle.release.jsonl) · [Audited](results/oracle.audit.jsonl) · [Sanitized](results/oracle.sanitize.jsonl) · [Deliberate faults](results/oracle.mutations.jsonl)

The laboratory starts from the v3.3 fixture bytes for Ripple32, Classify32 and Scan32. Their names, words, feedback parameters, fixed register assumptions and price formulas are test data. The production compiler receives ROM bytes alone. This experiment measures the correctness of three known programs, including projected phases other than reset. The separate blind suite measures discovery.

## A clock running in reverse

Use one independent scalar traversal for all three projections. Write P = 2³² − 1, seed x = 2 and T for one word update. The successor y reveals the outgoing bit through its low bit f. Thus the predecessor is

$$
T^{-1}(y)= ((y \oplus (f\cdot\mathtt{0x00400007}))\gg1)\;\vert\;(f\ll31).
$$

The checker assigns a round's price to its **successor**. For Ripple the seven branch bits occupy successor positions 4, 8, 12, 16, 20, 24 and 28. Feedback leaves those positions unchanged. For Classify the low two bits select from four entries with three distinct prices. For Scan the low nibble selects one of sixteen costs. These formulas live in [oracle.c](oracle.c). For each program let w(y) be that weight and form

$$
x_j=T^{-j}(2),\qquad R(j)=\sum_{i=0}^{j-1}w(x_i),\qquad H=R(P).
$$

The traversal checks the first return to the seed, absence of zero, all three analytical lap prices and monotonic checkpoint charges. It records a checkpoint every 5,039 reverse rounds and one at the lap end. The file also holds four phase witnesses. The 27,275,120-byte file is a test fixture generated in scratch. Its SHA-256 is verified on creation and every reload. The fingerprint checks reproducibility and storage integrity. The instruction-level calibrations test the mathematical model.

For a call starting at $x_b$ with header budget N, write N = qH + m with 0 ≤ m < H. Let a = 1 when m > R(b) and 0 otherwise. Search the increasing reverse clock for the least j satisfying

$$
R(j)\ge R(b)+aH-m.
$$

Binary search locates the interval, then scalar predecessor steps find j. The completed rounds are qP + b + aP − j. The remaining clocks are R(j) − R(b) − aH + m. Minimality gives a remainder short enough to stay within the next forward return. The index's final point j = P and the initial point j = 0 represent the same word. A separate round-to-price calculation checks the inverse at every tested call. The zero projection uses its constant price and a separate phase sentinel.

## Reconstructing every bit

From the word at the final whole return, walk backward until the most recent writer of each conditional RAM digit has been recovered or the start of the query is reached. Preserve untouched input digits. For Ripple the written nibble comes from the shifted pre-feedback predecessor. For Classify it comes from the low successor digit and its classification. For Scan a nonzero digit clears overflow. The incoming flag remains relevant during a suffix of zero digits. Direct return formulas also recover the accumulator, flags and register values. Only the residual instructions run in the laboratory interpreter. Short stops retain the original fields until the ISA changes them.

The checker computes the entire last return before validating the compiler's separate accounting decision to reserve a return. It independently prices the credited prefix and the two block edges through R. The phase probe prediction uses the distance to the next checkpoint, bounded by complete affordable returns. The history prediction counts backward observations from the credited endpoint. The audit checks that ordinary, fixed-region, dynamic and exactly credited guest clocks sum to each budget in widened arithmetic. Native control calls must have zero analytical credit. Counter checks run outside benchmark timing.

## Coverage and limits

[oracle_stress.c](oracle_stress.c) exercises reset and interior phases, incoming flag combinations, edited high memory, zero words, writes after maximum gaps, both sides of clock and block thresholds, wrap, the one-billion stop, unsigned maximum budgets, mixed-length partitions and invalid register guards. One subtle case arises when Scan starts with the wrong R3. Its first traversal restores that register. The test compensates the incoming high nibble when feedback uses the altered R3, executes the first traversal independently and expects credit to resume on a valid header. A preliminary assertion ruled out all credit under any initial mismatch. Correcting the oracle to model this recovery resolved the diagnostic. No compiler change was required for this case.

Each mode uses the same seed and queries. The three release records aggregate to 163,915 combined module invocations, 17,187 split checks, 54,465 short calibrations of the closed-form answer against the local interpreter, and 6,144 register perturbations. These counts overlap. The interpreter executed 368,330,249 individual instructions in that pass. The maximum observed history counts were 32, 96 and 29 respectively. All three exercised 8,191 forward probes. The clocks in release, instrumented and sanitizer runs are correctness workloads. Performance samples come from the separate [timing protocol](race.md).

The reference and JIT rely on the same ISA specification. They use different price representations, orbit direction, checkpoint spacing, search and return reconstruction. Both rely on the published recurrence's semantics. The local interpreter covers the reached opcodes of these three programs. The direct native controls include scalar-calibrated short cases and the one-billion reset. Arbitrary long stops rely on the reverse-orbit model. The results apply to deterministic instruction boundaries. A physical implementation, asynchronous inputs, intermediate output traces and all possible programs require additional evidence.

## Deliberate faults

[oracle_mutations.py](oracle_mutations.py) makes one isolated source change in each temporary copy. Nine compiler mutations alter the projected successor, overflow flag, history direction, packed price, checkpoint time, credited clocks, edge count, history count and phase probe count. All nine fail a full-state or counter comparison in the expected field. Three additional mutations attack the checker itself. Clearing Scan overflow too soon and limiting Classify history to 31 rounds each fail direct scalar calibration. Increasing Ripple prices by one in the query path conflicts with inverse accounting against the intact reverse marks. The [fault record](results/oracle.mutations.jsonl) includes all twelve first failures. These checks demonstrate sensitivity to the chosen changes and leave unrelated failure modes open.

## Reproduction

Run from Hyper-ID4 on a little-endian Linux host with Python 3.10+, GCC and libdl. The helper compiles the harness and generated modules in scratch. It verifies the frozen source hashes when the seal is present. The sanitizer build covers the host compiler and emitted modules with ASan and UBSan, with leak detection disabled. A 300-second process limit bounds runaway tests on each program. Compilation failures and timeouts never count as detected mutations.

```sh
set -eu
X=experiments/v3.7
D=$(mktemp -d)
python3 -B "$X/freeze.py"
SEED=$(python3 -c 'import json;print(int(json.load(open("experiments/v3.7/seeds.json"))["stress"],16))')
for MODE in release audit sanitize
do
    python3 -B "$X/oracle_stress.py" "$D" "$MODE" --seed "$SEED" > "$D/$MODE.jsonl"
done
python3 -B "$X/oracle_mutations.py" "$D" > "$D/mutations.jsonl"
```

The [Python interface](oracle.py) also serves the timing suite. `Oracle(work).check(name, n)` returns the complete state as (PC, registers, flags, RAM), completed whole rounds and their clock charge. Reset queries include the nine startup instructions in n. The charge excludes startup and partial rounds. `expected` additionally predicts the credited and edge amounts under the frozen reservation policy. The `indexed` argument distinguishes an already-built index from a short first-use call.
