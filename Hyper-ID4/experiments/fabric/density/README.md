# The cost of talking to the host

[Protocol and derivations](Protocol.md) · [Driver](sweep.c) · [Verifier](verify.py) · [All samples](times.csv) · [Audit](audit.csv) · [Independent oracle](oracle.txt)

Thirteen processors run 16,384 shared clocks. Six pairs exchange values that influence future instructions. An independent publisher updates a local marker and can notify the host. The same instructions and the same 18,895 state-bearing transfers occur in every run. Varying its public watch mask changes the number of times the application must regain control. The host copies every return state and resumes without intervention. Reversing where that publisher appears in the input makes the cost of speculative execution visible.

The direct implementation uses a synchronous loop specialized for the fixture. The other four modes use the same general fabric interface, including construction and teardown. Flat treats everything as one component. Group isolates independent components. Fold adds local cycle detection. Adapt prioritizes a group capable of publishing and then moves the latest reporting group to the front. This workload has a single publisher, so it tests the initial ordering rule. The fixture informed that policy during development.

## Measurements

Collected after local freeze 58bb12d on logical CPU three of an AMD EPYC 9V74 host with GCC 14.2 and one OpenMP thread. The 600 timed samples include 100 warmups. Each point uses the median of five further rounds, in milliseconds of monotonic wall time. The [raw CSV](times.csv) includes thread CPU time, construction time, all placements and work counters. The figure uses publisher-last values throughout except the indicated publisher-first control.

![Measured host times and fraction of leaf clocks folded](density.svg)

| Public events | Direct | Flat | Group | Fold | Adapt | Fold, first |
|---:|---:|---:|---:|---:|---:|---:|
| 0 | 2.343 | 11.764 | 2.474 | 1.832 | 1.831 | 1.970 |
| 12 | 2.297 | 11.937 | 3.086 | 2.350 | 1.899 | 1.933 |
| 24 | 2.254 | 11.592 | 3.569 | 2.734 | 1.951 | 1.989 |
| 49 | 2.278 | 11.573 | 4.744 | 3.457 | 1.918 | 1.916 |
| 98 | 2.169 | 11.556 | 6.635 | 5.263 | 2.259 | 2.377 |
| 197 | 2.199 | 11.502 | 11.495 | 8.804 | 2.653 | 2.114 |
| 395 | 2.276 | 11.645 | 20.924 | 15.335 | 2.798 | 2.796 |
| 790 | 2.307 | 11.858 | 39.524 | 28.182 | 3.176 | 3.194 |
| 1580 | 2.365 | 11.327 | 62.649 | 44.903 | 3.076 | 3.772 |
| 3159 | 2.131 | 10.174 | 113.420 | 78.267 | 4.151 | 4.628 |

At 3,159 events with the publisher last, the Fold to Adapt ratio of wall medians was 18.85. Direct still ran 1.95 times faster than Adapt at this density. Adaptive ordering beat the specialized direct control at zero, 12, 24 and 49 events for both input orders. The direct control won at 98 and all denser settings against Adapt. This locates a change of winner in these samples. Five rounds in one host session support limited precision on close comparisons. CPU variation, callback costs, the graph, the window and several independent publishers could all shift the result.

## Why the order matters

A private group can run to the end of a scheduler window until another group discovers an earlier event. The first group's speculative answer then needs replacement. Frequent public events shorten the useful interval. A scheduler visiting the source of the earliest event first can restrict every following group to that exact clock. At the highest publication rate the component with the publisher stores about every five clocks, while the speculative window spans 384 clocks.

At 3,159 public events and the publisher last, Fold incurred 18,948 replays. Its native instruction count reached 10,380,316. Adapt used 212,992 and incurred zero replays. The 48.74 ratio is a work count. With the same high event density and the publisher first, both methods executed 212,992 instructions with zero replays. The starting layout alone determines whether the ordering rule has work to save in this case.

With zero callbacks, both placements covered 58,048 of the 212,992 leaf clocks through local folding. At 98 events the retained folded count fell to 10,864. At 197 and denser settings it was zero. This threshold depends on the state periods, checkpoint schedule, window and event spacing. The retained count can be nonmonotonic within the sweep as window boundaries move.

## Checking the measurement

The comparison checks every returned state field and mask, number of signals, cumulative routing count and clock. The direct C oracle uses the shared scalar instruction semantics. Independently, the Python instruction model reproduces all 6,310 canonical boundary vectors across the filters, using one 212,992-instruction trajectory. Arithmetic checks predict every public opportunity and the total route count. Full comparisons handle state correctness. The terminal signature in the CSV helps detect damaged records.

Each of 100 warmup comparisons in the charged sweep rejects four individual corruptions to an otherwise verified trace. The Python ledger checker rejects seventeen damaged records. Release and address plus undefined behavior sanitizer checks run the same hundred combinations without timed repetitions. The audit CSV replaces time fields with zeros. Performance never determines pass or failure.

## Reproduction

Run from this directory on Linux with GCC, Python 3.12 and an allowed CPU index. Choose an unused output directory.

```sh
d=$(mktemp -d)
export OMP_NUM_THREADS=1 ASAN_OPTIONS=detect_leaks=0
src="sweep.c ../fabric.c ../native/engine.c ../../hierarchy/runtime.c"
opts="-std=c17 -Wall -Wextra -Wpedantic -Werror"
gcc $opts -O3 $src -o "$d/run"
gcc $opts -O1 -g -no-pie -fno-omit-frame-pointer -fsanitize=address,undefined -fno-sanitize-recover=all $src -o "$d/test"
"$d/run" --audit >"$d/release.csv"
"$d/test" --audit >"$d/audit.csv"
cmp "$d/release.csv" "$d/audit.csv"
cmp audit.csv "$d/audit.csv"
python3 -B verify.py oracle "$d/run" >"$d/oracle.txt"
cmp oracle.txt "$d/oracle.txt"
python3 -B verify.py audit audit.csv oracle.txt
python3 -B verify.py times times.csv oracle.txt >"$d/medians.csv"
python3 -B plot.py <"$d/medians.csv" >"$d/density.svg"
taskset -c 3 "$d/run" >"$d/fresh.csv"
python3 -B verify.py times "$d/fresh.csv" oracle.txt
```
