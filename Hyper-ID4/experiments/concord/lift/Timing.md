# Explicit Lift build and query costs

The [driver](trial.js) imports the deterministic draw and independent references from the frozen [transfer program](../transfer/check.js). It checks the file's SHA-256 before extracting the functions. The [transfer protocol](../transfer/Protocol.md) gives the generator, order of simultaneous events, oracle proofs and domains. Draw one fresh 32-digit lowercase hexadecimal key after freezing the extension, tests and protocol. Reserve the zero key for development.

Each process visits all eight Fibonacci graphs, eight sparse graphs and eight dense graphs in index order. Sparse and dense share parameters within each pair. Repeats use the same inputs. Process one supplies the primary sample. Processes two and three show variation. Preserve every result. The experiment prices an explicitly requested law, including unsuccessful build attempts. Fixed family order and JavaScript warmup can affect cross-family comparisons.

## Intervals

Use a monotonic nanosecond clock. Every graph starts from a fresh plan. Record `compile` for `compile(spec)` and `feedback` for `p.feedback(s)`. A refusal stores both times and its reason. Each admission receives three calls to `law.advance` on separate copies of the same starting state. The elapsed times are relative to that starting state. The second and third requests reuse the compiled law.

| Field | Measurement |
| --- | --- |
| first | First call at 10¹⁸ ticks |
| paid | Continuous time from before compilation through return of the first answer |
| plus | Retained call at 10¹⁸ + 1 ticks |
| deep | Retained call at 2²⁵⁷⁹ + 10¹⁸ + 37 ticks |

Paid includes the admission check, timer overhead and intervening bookkeeping. Loading modules, generating graphs and references, cloning starting states, comparing answers, inspecting routes and writing ledgers sit outside the intervals. The exposure includes lazy initialization inside timed calls, garbage collection and runtime scheduling. A query time describes latency to reconstruct the requested state. The benchmark does not estimate native instruction throughput.

For each family and the full panel report admission counts, receiver types, refusal indices and reasons, median nanoseconds per field among admissions, maximum paid time and all paid times of at least one second. An even sample uses the average of the middle pair. An empty sample yields null latency summaries. Consult the individual ledger rows for refused build times. Every program contributes three independent reference answers, including refusals.

## Replay

From Concord run one process at a time on an available CPU. Supply the same fresh key as `KEY` for all three measurements. The commands below preserve existing files.

~~~sh
set -eC
export OMP_NUM_THREADS=1
out=evidence
for i in 1 2 3
do
  taskset -c 3 node lift/trial.js run "$KEY" > "$out/trial$i.json"
done
node lift/trial.js check "$KEY" "$out/trial1.json" "$out/trial2.json" "$out/trial3.json"
~~~

Each admission must match the reference in every state field and the hit result. A changed input, invalid execution route or discrepancy aborts the process. Save the failing key, family and index with any repairs. The checker rebuilds the panel, verifies input and answer digests, acceptance, reasons, receiver types and routes, requires distinct ledgers on one host, checks positive integer timings and paid bounds, and recomputes all summaries. With at least one admission it must reject 13 altered answers, routes or inputs and 23 ledger changes per file. An entirely refused panel has 20 ledger changes per file. Consistent edits to both raw times and summaries could pass. Verification covers the measured queries and workload families.
