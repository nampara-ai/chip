# Preregistered comparison with frozen Context

Freeze [the timing driver](race.js), [reference generator](inputs.py), [Makefile](Makefile), both engines and their dependencies before timing. Development uses existing inputs and synthetic timestamp offsets. Preserve the original observations and every failure. Time after the other campaigns finish. This session measures the cost of exact digital state queries in Node on a single CPU.

## Panel and answers

Take images zero through three of each family from [Context's previously published lab](../../context/lab/Protocol.md). The generator verifies the entire forty-ROM collection against its retained digest. Sixteen images permit paired comparison, with four each of single, double, mesh and public. Four controls exercise the earlier three-gate refusal. Require Context to decline both control starts for excess handoffs. Run Quotient alone on those four and label them separately. All twenty ROMs have sixteen stages. This panel uses known programs and the prior study's fixed seed. Fresh generalization tests are separate.

The oracle [inherits Context's independent Python return calculation](../../context/lab/truth.py). It extends the bound on the number of post-visit states to sixteen times the product of all fifteen lower gate multiplicities. Immediately before the delivery every lower digit belongs to its local output set and the terminal output has sixteen possible values. All triggered wires and the optional additional store are deterministic functions of those values. Applying that function cannot increase the number of distinct vectors. This bound covers the three-gate controls even when the feedback takes a lower digit outside its local output set. For each of the three seeds per board verify a 512-clock answer against the scalar Python machine. The timed paths compare exact PC, flags, registers, every RAM location, elapsed clocks, ordered wire counts, public bits, returns and partial clocks against the Python oracle. Budgets and answer counters travel as decimal strings.

Let h be the first eight bytes of the SHA-256 ROM digest as an unsigned big-endian integer. Each plan starts from the first supplied state A. The nine calls are independent queries on one plan. They receive the following arguments in order.

| Field | Initial state | Operation | Budget |
| --- | --- | --- | --- |
| fresh | A | runBig | 10^100 + h |
| warm | A | runBig | 10^60 + h |
| rounds | A | measureBig | 10^90 + h |
| ordinary | A | run | 2^48 |
| ordinaryRounds | A | measure | 2^40 |
| ram | A with terminal digit XOR five | runBig | 10^100 + h |
| registers | Original second state B | runBig | 10^100 + h |
| warmB | B | runBig | 10^60 + h |
| restore | A | runBig | 10^100 + h |

B changes the specialization registers and can change RAM and scratch fields. Public events truncate before the requested deadline when encountered. Board setup, generator metadata and reference execution remain outside the timed region. The compilers see ordinary devices, wires, their respective forced policies, initial state and request.

## Measurement

After validating the manifests run `OMP_NUM_THREADS=1 taskset -c 3 node race.js measure >ledger.json` here, substituting an available logical CPU when needed. Keep one warmup and six measured blocks for every board and method. Inside each block sort the boards by a hash of board identifier and block ordinal. Alternate the method order within each pair, with starting order determined by a hash of that board's identifier. Each method is first three times and second three times. Each run receives a new plan and fresh copies of all input descriptors.

Read process.hrtime.bigint before construction, after construction and after each call. Save integer nanosecond offsets relative to the first reading. The plan field is construction only. Fresh includes construction and first request, including lazy discovery. Other fields measure individual calls and total is the whole plan. Independent verification runs after the timed section. The runtime may collect garbage and optimize JavaScript. A fresh plan runs inside a process with loaded modules.

## Scoring and replay

Exclude the warmup from summaries. For each board report median, median absolute deviation, minimum and maximum for each latency. Additionally divide Context by Quotient for each matched block, report the median ratio per board and summarize those medians. The primary aggregate is the sum of the sixteen common Context total medians divided by the corresponding Quotient sum. Values over one favor Quotient. Secondary fields and family partitions use the same definition. Record both wins and regressions. No speed threshold determines success.

Check input immutability, forced route, cost reconciliation, work digests, timings, sequence, completeness and cross-run agreement. Save plan work and endpoint digests once with a reference from each trial. Regenerate all programs and oracle answers to replay. Inject bad timestamps, sequence changes, stale and resealed digests, field changes and missing records. A fully resealed false work digest must fail actual replay. The integrity controls expose inconsistent records. A dishonest time source is outside their scope.

For each method report proof row count on the final state. Also report Context word nodes and Quotient class, branch, interval and point counts with explicit labels. These structures carry different data. They describe proof and summary sizes, with no implication that a node, interval and row occupy equal storage. Untimed replay provides per-request snapshots without charging diagnostics inside the timed region. No heap byte count or memory saving is inferred. Run `make check` for scoring and replay, or `make race CPU=3` for a fresh measurement in the build directory.
