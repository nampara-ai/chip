# Automatic selection benchmark

The primary measurement is `shared.paid.phase` from the first of three fresh processes. It compares the frozen Phase selector with Invariant over 48 four-request histories, including compilation. The second and third processes repeat that comparison on the same inputs. Report each process separately. Also report the 60-history panel including memory, each family, each history type, and the Residue and native references. Retained sessions have a separate steady score.

## Procedure

Freeze the candidate, all dependencies, the [driver](../lab/selection.js), the [reviewer](../lab/selection.py) and these rules before the evaluation draw. The development seed is 32 zeros. Use the first fresh 128-bit key recorded in `evidence/SEED` under the release protocol. The families and scoring conventions come from the earlier [Phase study](../../residue/phase/Timing.md). This experiment tests fresh parameters in those known families.

Use Linux, Node 24, Python 3 and the compiled Strata worker. From Invariant run the three processes consecutively on the same available logical CPU, with one native thread and no other laboratory runs. The example uses CPU 6. Preserve every interval, fallback, loss and outlier. A failed state check stops the run and identifies the seed, graph and family. Record every failure and disclose any repair.

~~~sh
make native
export OMP_NUM_THREADS=1
seed=$(cat evidence/SEED)
for i in 1 2 3
do
  taskset -c 6 node lab/selection.js run "$seed" >"evidence/selection$i.json" || exit 1
done
~~~

Replay the three saved files together.

~~~sh
seed=$(cat evidence/SEED)
set -- evidence/selection1.json evidence/selection2.json evidence/selection3.json
node lab/selection.js check "$seed" "$@"
python3 -B lab/selection.py "$seed" "$@"
~~~

## Matched inputs and intervals

The driver validates the SHA-256 of the original [Residue race](../../residue/lab/race.js) and runs its unchanged generation, literal interpretation, graph evaluation and scoring functions through Node on standard input. The [workload definitions](../../residue/sdk/Timing.md) specify the declarations and checkpoints. In order, draw four graphs each of pair, hidden, singular, linked and memory. The last four families share corresponding parameter draws, inputs and deadlines.

| Method | Entry point |
| --- | --- |
| phase | Frozen Phase automatic session |
| residue | Frozen Residue automatic session |
| native | Strata native event worker through frozen Residue |
| invariant | Invariant automatic session |

Every automatic session gets the actual request count as `uses` and `reuse:false`. Each graph has four blocks. Each paid measurement starts a new compilation and a new session if applicable. The short block uses the first four drawn deadlines. Long multiplies their durations by eight. Changed uses the long durations and changes the low payload bits and entering pulse residues after the first request. Steady retains a single plan through a warmup and six distinct measured requests, each timed separately.

Each block has one rehearsal and six measured rounds. The block order rotates by graph. Method order rotates by graph, block and round. For a given block within a family each method occupies each position six times over the four graphs. Each process measures 1,920 intervals covering 6,240 answers and checks another 1,040 rehearsal answers.

The monotonic nanosecond timer starts after input cloning. It covers plan creation or retrieval through construction of the results array, including selection, guard checks, discovery, refusals and fallback. Reference work, validation and serialization lie outside the interval. Runtime optimization, garbage collection, processor frequency and host load can affect the measurements.

## Scores and traces

For each graph and block take the average of the two central sorted samples per method. Divide the reference median by the Invariant median. The score is the geometric mean of those paired ratios. A score above one favors Invariant. The primary panel equally weights short, long and changed on pair, hidden, singular and linked. The `all` panel adds memory. Steady aggregates medians of six distinct retained requests. Shared parameter draws create dependence between families. Scores describe this workload and host.

Each JSON record includes the key, host, graph facts, nanosecond timings, route traces and 105 scores. Each `panel.block.reference` score gives the ratio, exact tie count and every loss index. Divide a loss index by four to get the zero-based graph quotient and the block remainder in short, long, changed, steady order.

Traces use N for native, O for orbit, A for anchor, F for feedback, M for Mosaic and H for hierarchy. X is exclusive to Phase and T to Invariant trajectory and S to sparse delivery. Native runs require N. The checker rejects endpoint and prefix reuse. Each paid trace must match the rehearsal across all six measured rounds. Each steady trace records the six measured requests. A fallback contributes its observed time and route.

## Verification

Each answer must preserve the input, return a null hit and match every field of the tick interpreter's state. Native routes must report the exact count of occupied ticks and zero skipped ticks. Program and job digests cover declarations, durations, starting states, occupied counts and full expected states. JavaScript replay regenerates those facts, reruns a rehearsal and one measured history per paid block, and exercises every retained call. It compares recorded routes, checks all 2,480 answers, rejects 19 deliberate answer or input faults, and detects 22 ledger changes per file.

The Python reviewer checks the SHA-256 of the [independent reconstruction](../../residue/lab/review.py). It rebuilds declarations, inputs and full expected output digests using the pair's alternating schedule and matrix powers between single-machine deliveries. It checks the host and traces across processes and recomputes all scores, tie counts and loss indices using 64-digit decimal arithmetic with relative tolerance 10⁻¹¹. Both reviewers require exactly three files and reject duplicate measurement records. Coordinated changes to timings and corresponding summary statistics could pass these checks.
