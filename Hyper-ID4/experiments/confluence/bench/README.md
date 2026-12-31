# Edit cost and retained trajectories

[Protocol](Protocol.md) · [Raw times](ledger.json) · [Scores](summary.json) · [Replay and matching boundaries](replay.json) · [Heap samples](heap.json) · [Memory deltas](memory.json)

A terminal RAM edit cost **3.850 ms across twenty boards** with Confluence. The same edits cost 52.582 ms on Quotient and 50.852 ms with sharing disabled. Both Confluence configurations cache two starts per specialization. Retaining both starts explains nearly the entire restoration gain. Sharing their matching trajectories explains the edit gain.

## What matched

On control.1 the edited root reached its first interaction boundary at clock 34,537,182,125,129,584. The original root reached the same complete state on interaction 226 at clock 33,501,018,288,829,277,477. One conditional wire had fired zero times from the edited start and 83 times from the original. The [Python calculation](cuts.py) and compiler agreed on all 92 bits, both clocks, both return totals and every wire count. Confluence built one interval for this edit. An independent trajectory needed 241.

All sixteen quiet edits reached an existing indexed state in one to fifteen visits. The four public cases stopped during their first interaction. The [replay](replay.json) includes the earliest matching state and both prefix costs for every quiet edit. The same Python model as the [parent study](../../quotient/bench/README.md) computes return positions. It shares the local pulse arithmetic with both engines.

| Twenty nine-call plans | Quotient | Memo | Confluence |
| --- | ---: | ---: | ---: |
| Edit extensions | 1,454 | 1,454 | 79 |
| Restore extensions | 1,451 | 0 | 0 |
| All extensions | 5,833 | 4,382 | 3,007 |
| Slots still retained at end | 2,928 | 4,382 | 3,007 |

Memo uses Confluence with sharing disabled. Both retained-root modes restored A on all twenty plans. The extension counts describe one copy of each plan. A final extension that detects publication or repetition counts toward construction.

## Exact-state latency

Compiler and [protocol](Protocol.md) freeze `6ac074d` preceded a single measurement campaign on the known Quotient panel. Node v24.24.0 ran on AMD EPYC 9V74 logical CPU 3, Linux 6.18.64, with OMP_NUM_THREADS=1. The benchmark used a warm Node process, a fresh plan for each run, one warmup and six measured blocks covering all six method orders per board. The setup line includes plan creation, lazy compilation, trajectory construction and the first answer. Clock queries can stop early on public delivery.

Numbers are sums of twenty per-board medians, in milliseconds. Each field has its own median. The total is the measured nine-call duration. Q/C and M/C divide the corresponding sum by Confluence's. Wins count boards where the median within-block ratio exceeds one.

| Operation | Quotient | Memo | Confluence | Q/C | M/C | Wins vs Q | Wins vs M |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Setup and first request | 84.353 | 77.922 | 91.904 | 0.918 | 0.848 | 15 | 11 |
| Warm clocks | 1.017 | 0.949 | 0.917 | 1.109 | 1.035 | 18 | 11 |
| Warm returns | 0.767 | 0.724 | 0.732 | 1.048 | 0.989 | 18 | 13 |
| 2^48 clocks | 0.994 | 0.935 | 0.909 | 1.094 | 1.029 | 17 | 15 |
| 2^40 returns | 0.671 | 0.667 | 0.635 | 1.058 | 1.052 | 19 | 10 |
| Edit terminal RAM | 52.582 | 50.852 | 3.850 | 13.659 | 13.209 | 19 | 17 |
| New specialization B | 82.541 | 75.136 | 78.760 | 1.048 | 0.954 | 16 | 9 |
| Warm B | 0.988 | 0.929 | 0.913 | 1.081 | 1.017 | 18 | 7 |
| Restore A | 53.552 | 1.226 | 1.169 | 45.825 | 1.049 | 20 | 9 |
| Complete plan | 310.964 | 224.085 | 185.382 | 1.677 | 1.209 | 20 | 18 |

**Sensitivity to the workload matters.** The four three-gate controls contributed 36.948 ms of Quotient's edit time. On the sixteen-board panel shared with Context, the edit ratio was 4.977× and the restore ratio was 20.519× against Quotient. Across all twenty boards the median of per-board paired edit ratios was 5.025× against Quotient and 4.559× against Memo. The four public cases showed essentially equal summed edit times for Quotient and Confluence. Public plan totals favored Memo by 14.862 ms to 16.541 ms.

Setup and the first answer took 9.0% longer in aggregate than Quotient. For example, the control.0 medians were 17.416 ms for Confluence and 9.644 ms for Quotient. Their median absolute deviations were 3.817 and 0.967 ms. Across all boards the smallest paired complete-plan advantage over Quotient was 1.001×. Scheduling, runtime compilation and garbage collection contribute to timing spread. All estimates apply to this request mix and host.

## Memory and replay

Nine separate processes each warmed a complete panel, then retained twenty new plans. The table gives median V8 heapUsed changes in bytes across three processes per method. Drift measures the final reading after release relative to the initial baseline. The release column measures the drop after discarding retained plans. The independent medians can differ slightly in their accounting.

| Method | Retained minus initial | Release drop | Drift |
| --- | ---: | ---: | ---: |
| Quotient | 15,832,056 | 15,958,040 | −125,984 |
| Memo | 17,251,784 | 16,849,968 | 401,816 |
| Confluence | 15,809,552 | 15,406,224 | 401,672 |

The retained heap delta was 8.36% lower with sharing than with Memo. Quotient and Confluence differed by 22,504 bytes, below the scale of observed baseline drift. Each method's median array-buffer delta was 5,120 bytes. [Raw process records](heap.json) include external memory and resident sizes. Resident changes varied widely. These snapshots do not measure peak memory.

All 3,780 latency responses including warmup agreed with the Python oracle. Replay checked 540 distinct plan calls and inspected retention at every request. The [JavaScript driver](race.js) and [heap harness](heap.js) rejected 114 and 10 deliberately corrupted records respectively. A [second scorer](audit.py) independently recomputed offsets, order coverage, medians, ratios, wins and memory deltas. Run `make check` here to reproduce these checks, or `make race CPU=3` for separate fresh records with a suitable logical CPU.
