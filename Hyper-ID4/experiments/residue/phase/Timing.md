# Phase timing study

This is a new experiment designed after seeing the Residue results. It compares the experimental Phase selector with the frozen Residue and Spectrum selectors and the Strata native event worker through Residue. Development used the public seed of 32 zeroes. The evaluation uses a fresh 128-bit key on known workload families. Earlier Residue measurements stay in their original ledgers.

## Procedure

Freeze the candidate, instrument, reviewers and scoring rules before drawing the key. From the Residue directory, build the worker and check the frozen sources. For a new study draw once, then run three fresh Node 24 processes consecutively on one Linux logical CPU with one native thread. Keep all measurements, slow runs, losses and refusals. A failed state check stops the run and identifies the seed and graph. Preserve any failure and disclose repairs.

~~~sh
make frozen native
export OMP_NUM_THREADS=1
cpu=$(python3 -c 'import os;print(min(os.sched_getaffinity(0)))')
python3 -c 'import secrets;print(secrets.token_hex(16),file=open("evidence/PHASE_SEED","x"))'
seed=$(cat evidence/PHASE_SEED)
for i in 1 2 3
do
  taskset -c "$cpu" node phase/time.js run "$seed" >"evidence/phase$i.json" || exit 1
done
~~~

For replay use the saved key and all three original files.

~~~sh
seed=$(cat evidence/PHASE_SEED)
set -- evidence/phase1.json evidence/phase2.json evidence/phase3.json
node phase/time.js check "$seed" "$@"
python3 -B phase/time.py "$seed" "$@"
~~~

## Histories and intervals

[The driver](time.js) pins [the original source](../lab/race.js) by SHA-256 and feeds its generator, tick interpreter, graph evaluation and scoring functions to Node through standard input. [Residue's workload definitions](../sdk/Timing.md) apply. There are four draws each of pair, hidden, singular, linked and memory. The final four families share parameters across corresponding draws.

Each paid interval covers a new compilation, a new session when applicable and all four requests through construction of the results array. The short block uses the first four deadlines. Long multiplies each duration by eight. Changed uses the long durations and changes pulse phase and low payload bits after the first checkpoint. Steady retains one plan across a warmup and six distinct measured requests, with a separate interval for each. Every automatic session receives the actual request count and `reuse:false`. Each interval includes all discovery, guard checks, refusals and fallback. External input cloning, oracle work, result checks and serialization sit outside the monotonic nanosecond clock.

Each method gets one rehearsal and six measured rounds per block. Block order rotates by graph. Method order rotates by graph, block and round. With four methods, each occupies a given position once or twice per block and six times across four graphs of a family for that block. The measured process produces 1,920 intervals, 6,240 timed answers and 1,040 rehearsal answers. Process startup, JIT behavior, garbage collection, CPU frequency and other host activity can affect observations.

## Scoring

The first process supplies the primary score `shared.paid.spectrum` over 48 paid graph and block pairs in pair, hidden, singular and linked. Report both repeats separately. Include `all.paid.spectrum` over 60 pairs, each family, each history including changed, and the corresponding Residue and native comparisons. Steady measures retained performance separately.

For each graph and block divide the reference median by the Phase median. The median averages the two central samples. The panel statistic is the geometric mean of the ratios. A value above one favors Phase. The matched draws introduce dependence. These descriptive measurements cover the sampled inputs and host.

Each JSON ledger stores the seed, host, graph facts, method timings in nanoseconds, route traces and 105 scores. Keys have the form `panel.block.reference`. Each score stores the ratio, number of ties and every loss index. Divide a loss index by four to obtain the zero-based graph quotient and the block remainder in short, long, changed, steady order. Traces use N for native, O for orbit, A for anchor, F for feedback, M for Mosaic, H for hierarchy and X for Phase. Only Phase may emit X. The driver rejects endpoint and prefix reuse. Paid traces must agree across rehearsal and all six rounds. Steady traces cover the six measured calls.

## Checks

Every call must preserve its input, return a null hit and agree with the literal tick interpreter on the complete state. Native routes must report the exact occupied tick count and zero skipped ticks. Graph facts include hashes of each declaration and of all durations, inputs, occupied counts and expected states. JavaScript replay regenerates those facts, repeats the rehearsal and one measured history for each paid block, exercises every retained call and compares the recorded routes. It checks 2,480 answers and challenges the verifier with 18 answer or input faults per invocation and 22 ledger edits per file.

[The Python reviewer](time.py) imports the independent [matrix and alternating schedule oracle](../lab/review.py). It reconstructs the input and output digests, checks process agreement on routes and host, and recomputes every score, tie count and loss list using 64-digit decimal arithmetic with relative tolerance 10⁻¹¹. Both reviewers reject identical repeated measurement records. Timings remain empirical observations. Consistently fabricated timings could pass these checks.
