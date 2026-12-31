# Hyper-ID4 Confluence

[Offline lab](app/Confluence.html) · [Walkthrough](app/README.md) · [SDK](API.md) · [Mathematical proof](Proof.md) · [Protocol](Protocol.md) · [Timing and memory](bench/README.md)

**Two runs can reach the same processor state at different clocks.** On the first fresh image a one-digit edit delayed a return from clock 32 to clock 38. All 92 processor bits agreed there. The second run had performed one extra transfer. To answer the edited input at clock 100, Confluence used the original path at clock 94 and corrected each counter for the difference in histories.

A second edit erased itself by clock 103. This time the two runs also agreed on elapsed clocks and completed returns. The extra transfer remained observable. A third edit changed one persistent RAM bit. The engine kept the two paths separate.

## How it works

The [engine](web/confluence.js) builds on [Quotient](../quotient/README.md). It retains up to two starting paths for each of two PC and upper-register specializations. The prior row compiler and clock decoder remain bound to the frozen parent. At selected complete returns, the new path looks for its entire state in a sealed path on the same board. A successful lookup permits reuse of every subsequent tick through publication. The equality key encodes all 92 architectural bits in six fixed words.

For donor totals D and edited totals S at the shared state, a query targeting coordinate u at t after the boundary uses the donor at Dᵤ + (t − Sᵤ). For donor result Q, the edited totals are S + (Q − D). The same translation handles clock queries, return queries, partial returns, public deadlines and every wire count. The [derivation](Proof.md) gives the conditions for linking, the cycle-phase correction and the storage bounds.

A route can borrow from one closed trajectory. Donors are pinned while in use. This avoids recursive lookup and keeps storage bounded. Each private index allows up to 4,096 extensions. A full bank evicts a root on the next admission. Matching states between recorded boundaries, on open routes or after eviction can go undiscovered. A failed structural proof or an exhausted index can still require fallback or refusal. The result applies to closed digital execution between external inputs.

## Evidence

The unchanged [GitHub parent](https://github.com/nampara-ai/chip/tree/fb25ed91b84bb51bb3a8f88fae04fd81a482b4f8) has tree `9aa00f502ae855eaac2fd95070e9cbf8bad206b8`. Local commit `6ac074df5b85f15a16506c1d0065647ce2e94788` fixed the [compiler, proof, scorers and study protocols](FROZEN.sha256) before the operating-system seed was drawn. The generators and program families were known. The image bytes were held out. Timing used separate, previously known boards.

* The [first draw](lab/README.md) covered 32 ROMs disjoint from 212 earlier images. All 10,682 answers passed on 512 paired plans. There were 448 verified links, 64 intentionally separate pairs, 5,824 shared answers, 2,816 tied public stops and 5,858 partial returns. These counts overlap. The prescribed mix deliberately exercises convergence. Its link fraction does not estimate the likelihood of convergence in general software.
* An independent [C17 audit](native/README.md) recomputed every endpoint and join from scalar execution, in release and sanitizer builds. Each build executed 1,299,499 scalar ticks. The wide arithmetic was checked against Python on 3,513 cases. The audit also rejected 207 individual witness or reply corruptions.
* The [directed controls](control/README.md) checked 4,393 replies. Of 92 variants that each dropped a different key bit, 78 produced a wrong state and 14 gave a false restoration receipt. Three faulty ownership policies were detected.
* The [earlier small-orbit programs](tests/edits.json) supplied 3,072 edits across 768 ROMs. They yielded 1,447 links, 861 with different wire totals. All 3,072 restorations reused the old index without extending it. The [wide offset controls](tests/offsets.json) include 60 ordinary queries with donor prefixes beyond the safe integer range, eight observable arithmetic mutations and two rejected incomplete answers.

## Performance

The [pinned primary study](bench/README.md) measured exact queries in Node on one AMD EPYC 9V74 logical CPU. Each of twenty boards had one warmup and six measured blocks in balanced order. Entries are sums of board medians in milliseconds. Memo uses the same two-slot implementation with cross-start sharing disabled.

| Operation | Quotient | Memo | Confluence |
| --- | ---: | ---: | ---: |
| Setup and first query | 84.353 | 77.922 | 91.904 |
| RAM edit | 52.582 | 50.852 | 3.850 |
| Restore | 53.552 | 1.226 | 1.169 |
| Complete nine-call plan | 310.964 | 224.085 | 185.382 |

The edit ratio was 13.66× against Quotient and 13.21× against Memo. Four expensive three-gate controls heavily influenced the totals. The original sixteen-board subset gave 4.98× against Quotient. The median paired board gain across twenty was 5.03×. For the sixteen quiet boards, sharing reduced the number of new edit intervals from 1,450 to 75. The four public boards stopped before any shared state. Their edit costs were essentially equal to Quotient's.

Restoration improved 45.82× against Quotient, with nearly all of the gain attributable to retention. Full plans improved 1.68× against Quotient and 1.21× against Memo. Setup and first answers cost 9% more than Quotient in aggregate. Retained heap for twenty plans was 15.81 MB for Confluence, 15.83 MB for Quotient and 17.25 MB for Memo. The first two values differ by less than observed baseline drift. These measurements cover exact-state evaluation and sampled heap retention. They establish no native GHz or peak memory result.

The [supplemental Context comparison](comparison/README.md) measured the original sixteen shared programs directly after recording the primary results. Confluence won every complete plan with a 4.86× aggregate gain. RAM edits split eight to eight with a median paired ratio of 0.991. Warm public endpoints still favored Context.

## Reproduction

Use Node 24, Python 3, GNU Make, GNU coreutils, GCC with ASan and UBSan, and Python Playwright with Chromium. The browser executable can be set via HYPER_ID4_BROWSER. Run these commands in this directory.

| Command | Action |
| --- | --- |
| make verify | Verify parent, compiler, [supplemental panel](comparison/PANEL.sha256), bindings and [evidence](EVIDENCE.sha256). |
| make check | Recreate the fresh draw from its stored seed, replay answers and work, check software controls, C builds, SDK and browser bundle. |
| make replay | Add offline browser testing at seven viewport widths and a damaged translation. |
| make parent | Replay frozen Quotient in full. |
| make race | Collect new primary, memory and supplemental samples in the build directory. Set CPU to a permitted logical CPU if desired. |

The deterministic checks never require a latency target. Timing distributions and the host configuration are preserved in the [primary ledger](bench/ledger.json) and [follow-up ledger](comparison/ledger.json).
