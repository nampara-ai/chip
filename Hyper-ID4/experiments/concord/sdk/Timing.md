# Concord scheduling study

Two questions guide the [driver](../lab/race.js). How often does Concord win on the exact histories where Invariant first lost to Phase? How does it perform across the full population of fresh draws from those same families? Each draw is a deterministic program and query history under the supplied seed.

## Register the comparisons

Use the original [selection ledger](../../invariant/evidence/selection1.json) to define the historical loss panel. The run recomputes membership from that file's raw measurements after verifying its SHA-256. It then requires all program and query digests from the historical draw to match that file. The loss panel has 24 of the 48 shared paid histories. Preserve the complementary 24 to measure regressions. Record Concord and the contemporary Invariant rerun separately against the same contemporary Phase measurements in each cohort. For a conservative account also count how many historical losses remained losses for Invariant in the rerun and became wins for Concord. Conditioning on the original loss introduces selection bias. Run variation alone can change the winner.

The historical primary count is the number of strict Concord wins on the 24 original losses in the first process. The fresh primary score is `shared.paid.phase` in the first fresh process, on all 48 shared histories. The remaining two processes per seed repeat the corresponding comparison on identical inputs. Preserve the score, ties and every loss in every process. Report the extended 60 histories including memory, each family, each history type, and the Invariant and native references. Keep retained-session results separate. The keys provide two distinct parameter sets. The same families and generators appear on both panels. Statistical independence between histories would be an inappropriate assumption because graphs share parameters and the histories share programs.

## Inputs and timing

The JavaScript driver verifies and reuses the generation, literal interpretation, graph evaluation and summary functions from the [Residue harness](../../residue/lab/race.js). Its [workload definitions](../../residue/sdk/Timing.md) give the exact transformations and sampling rules. Four graphs each of pair, hidden, singular, linked and memory run in that order. Hidden, singular, linked and memory share corresponding parameter draws. Program identifiers, generator coordinates, archived outcomes and reference answers remain in the lab.

| Method | Entrypoint |
| --- | --- |
| phase | Frozen Phase automatic session |
| invariant | Frozen Invariant automatic session |
| native | Strata native event worker through frozen Residue |
| concord | Concord automatic session |

Automatic sessions receive the actual request count as `uses` and `reuse:false`. Each paid measurement starts a fresh plan, creates a session where applicable and returns all four answers. Short takes the first four drawn deadlines. Long multiplies those durations by eight. Changed uses the long durations and changes low payload bits and selector residues after the first input. Steady retains one plan per method through a warmup and six individually timed, distinct requests. See the [original protocol](../../invariant/sdk/Selection.md) for the corresponding historical run.

Each block has one rehearsal and six measured rounds. Blocks rotate by graph. Number the methods zero through three in table order. Within a round use offsets 0, 1, 3, 2, adding the graph index, block index and round number modulo four. Rehearsal is round zero. The four rotations place each method in each seat once. Consecutive offsets differ by 1, 2 and 3 modulo four respectively. Thus each ordered pair of distinct neighbors occurs exactly once within those four arrangements. Each method occupies each position six times across the four graphs of a family for the same block. Each ordered pair also occurs six times as consecutive methods within measured rounds. The driver checks both balance properties of the base arrangements.

There are 1,920 intervals and 6,240 measured answers per process, plus 1,040 rehearsal answers. A monotonic nanosecond timer starts after input cloning. It covers the creation or lookup of the plan and session through construction of the answers, including failed attempts and all fallback costs. Loading the worker, generation, reference computation, cloning, validation, scoring and serialization sit outside. JIT warming, garbage collection and variation in host speed and load can affect timings. A mismatch aborts the file with the key, family and graph index. Keep all failures and disclose any repairs. The benchmark has no speed assertions.

## Scores

For each graph and block take the mean of the two central sorted timings per method. For method M the paired ratio is median reference time divided by median M time. Values above one favor M. The reported aggregate is the geometric mean of the paired ratios. The three paid history types have equal weight within a family. The shared panel weights pair, hidden, singular and linked equally. The extended panel adds memory. The steady score aggregates each graph's median across six different requests in one retained session.

Each ledger stores the seed, host, graph facts, raw nanosecond arrays, route traces, 105 scores and a recovery field. Each `panel.block.reference` score compares that reference to Concord, recording the ratio, exact tie count and all loss indices. Index four times the zero-based graph number plus block number identifies one history. The block numbers in order are short, long, changed, steady. The historical `recovery.losses` and `recovery.others` fields carry original IDs plus current Phase comparisons for Invariant and Concord, each giving a ratio and arrays of win, tie and loss IDs. Fresh ledgers carry null recovery.

| Trace | Route |
| --- | --- |
| N, O, A, F, M, H | Native, orbit, anchor, feedback, Mosaic, hierarchy |
| X | Phase |
| T, S | Trajectory, sparse delivery |
| W, D, K, Q | Clockwork, paired, kernel, Concord |

Native requires N. X belongs to Phase. T and S are available to Invariant and Concord. The last four codes are available to Concord. Endpoint and prefix reuse fail the checker. Each paid trace must match its rehearsal for all six rounds. Each steady trace records its six measured calls.

## Verification and commands

Freeze the compiler, [driver](../lab/race.js), [independent reviewer](../lab/race.py), protocols and dependencies before drawing the fresh OS key. Use Linux, Node 24, Python 3 and the native worker. Run three fresh processes per seed consecutively, pinned to one available CPU with one native thread and no other laboratory runs. These commands preserve existing files. On a published tree choose a separate directory for new measurements.

~~~sh
set -eC
make native
export OMP_NUM_THREADS=1
out=evidence
for panel in historical fresh
do
  if [ "$panel" = historical ]
  then
    key=$(cat ../invariant/evidence/SEED)
  else
    key=$(cat evidence/SEED)
  fi
  for i in 1 2 3
  do
    taskset -c 3 node lab/race.js run "$key" >"$out/$panel$i.json"
  done
done
~~~

Review each set of three saved ledgers from Concord.

~~~sh
set -e
export OMP_NUM_THREADS=1
out=evidence
for panel in historical fresh
do
  if [ "$panel" = historical ]
  then
    key=$(cat ../invariant/evidence/SEED)
  else
    key=$(cat evidence/SEED)
  fi
  set -- "$out/${panel}1.json" "$out/${panel}2.json" "$out/${panel}3.json"
  node lab/race.js check "$key" "$@"
  python3 -B lab/race.py "$key" "$@"
done
~~~

Every answer must preserve its input, return a null hit and agree with every state field of the tick interpreter. The native route must report exact occupied ticks and zero skipped ticks. JavaScript replay rechecks all declarations, job digests, routes, scores and recovery records, exercising 2,480 answers per seed across rehearsals, one measured round on each paid history and the entire retained sequence. It must reject 21 altered answers, inputs or routes and 25 ledger changes per file.

The Python reviewer verifies the [independent reconstruction](../../residue/lab/review.py) hash. It regenerates declarations, initial states and answer digests using alternating schedules for pairs and matrix powers between deliveries on single machines. It independently recomputes loss membership, recovery lists and all ratios using 64-digit decimal arithmetic with relative tolerance 10⁻¹¹. Both reviewers require three distinct raw ledgers with matching hosts and traces for each seed. The checks detect inconsistent records. Coordinated edits to times and corresponding statistics could still pass.
