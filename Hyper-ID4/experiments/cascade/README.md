# Hyper-ID4 Cascade

[Open the offline lab](app/Cascade.html) · [Walkthrough](app/README.md) · [SDK](API.md) · [Derivation](Proof.md) · [Clock bound](Bound.md) · [Reproduction protocol](Protocol.md)

**All six original nonlinear programs reached both large targets.** The last unresolved program in [Weighted's study](../weighted/nonlinear/README.md) is ROM index 4. Cascade discovers its sixteen dependent stages from the instructions and proves which information can pass from each stage to the next. It evaluates an exact digital state at a requested instruction clock or first visible event.

[![The Cascade lab showing the original dense program, its clock position and its sixteen RAM stages](app/Cascade.png)](app/Cascade.html)

Download the HTML and open it locally. Try changing one RAM digit, setting a first-store pause or testing the full period. The page includes an independent calculation for the six examples. For other ROMs use the [compiler](web/cascade.js) directly.

## The result on ROM 4

A round ends on the first positive return to the initial program-counter residue, as in Weighted. This ROM returns to the same full PC. Every clock advances one instruction. The [machine-readable answers](tests/wide.json) include registers, flags, RAM, PC, publication masks, wire counts, elapsed clocks and work.

| Request | Exact result |
| --- | --- |
| Weighted's stopping point, 16,777,216 rounds | 127,764,965 guest clocks |
| 1,099,511,627,776 rounds (2⁴⁰) | 8,373,203,934,569 guest clocks |
| 281,474,976,710,656 clocks (2⁴⁸) | 36,961,360,578,265 complete rounds and five instructions |
| Least steady return period | 18,446,744,073,709,551,616 rounds (2⁶⁴) |
| Guest clocks per period | 140,479,051,022,494,182,864 |

At 2⁴⁸ clocks the partial round has already committed a store. The first wire has fired 36,961,360,578,266 times and the last has fired 460 times. The CPU is at PC 242 with packed registers 17,722 and flags 12. Rounding the answer down to the previous boundary would lose an observable write.

Every nonterminal digit of this example emits three events in sixteen visits. The first digit requires sixteen visits to return. Each joint period supplies an odd number of visits to the next digit, which also has period sixteen. The joint period therefore gains a factor of sixteen at every stage. Over the resulting RAM period, stage j receives 3ʲ × 16^(16−j) visits starting at j = 0. The last stage receives 229,582,512. Scratch fields reach their steady trajectory after one initial round costing six clocks. The compiler derives periods from the observed maps, including cases with even event counts, transients and permanently silent successors.

## How the compiler generalizes

The [proof](Proof.md) gives sufficient conditions for a single device. Trace each possible local digit under unknown incoming scratch state. Require one independent owner per stage, invariant upper registers at each exit, known branch inputs and a unique next stage on continuing paths. Account for the clock cost, PC displacement, flag updates, synchronous deliveries, wire firings and publication of each row. At most sixteen stages yield at most 256 rows. The engine uses the actual ROM and device contract. Fixtures, expected periods, generator parameters and benchmark answers live outside the compiler.

A stage's sequence has a finite prefix and a cycle. Counting its emitted events gives the exact visit count for its successor. Summing the charges at those visit counts gives the cost of the whole prefix. Inverting event counts identifies the first public round and the last writer of preserved flags. A short scalar finish resolves stops inside a round.

**For every certified program the clock inversion needs at most sixteen cumulative cost probes.** Charge each continuation its successor's rational mean cost. Subtracting the local mean leaves a bounded cumulative deviation that repeats after the local transient. Adding those deviations cancels all internal event charges. The resulting [bound](Bound.md) limits the search to 61,201 possible round counts independently of the requested time. On ROM 4 it gives at most 26 candidates. At 2⁴⁸ clocks there were 25 candidates and five probes.

Construction, final state reconstruction, arbitrary-precision arithmetic and the scalar finish have separate costs. The theorem covers the inverse search. It assumes the certified 256-clock maximum round. The promised observations are the 92 architectural bits and the specified digital interface. Analog waveforms and arbitrary external interactions lie outside this model. Unsupported ordinary requests pass to unchanged Weighted. Wide requests require certification. The new automatic policy selects by eligibility. Short workloads can still benefit from choosing Weighted explicitly.

## Freeze history and evidence

Built from [published Weighted](https://github.com/nampara-ai/chip/tree/d3bd785f093c4c43877918c6d15d84133330882b), tree `0beb26d83e065a8a2a03a87dd3f84d52d6640426`. The local mirror is `7b2fda8`. All changes are confined to this experiment.

1. Freeze `c9cbb63` fixed the compiler, [proof](Proof.md), [sampling plan](lab/Protocol.md), [timing plan](bench/Protocol.md) and drivers. Commit `e4426b8` retained the [first draw](lab/README.md) and [first timings](bench/README.md).
2. An input audit exposed a dropped non-enumerable watch. The old snapshot stopped at clock one on a valid input whose first match was clock three. The [repair](Revision.md) reads declared fields explicitly. The [regression](tests/inputs.js) exercises the archived failure and the corrected result.
3. Freeze `50d2ff1` fixed the revised compiler before the [second draw](lab/repeat/README.md) and [second timing study](bench/repeat/README.md). Both studies retain their seeds and complete records. The current compiler replays both samples.

The two draws yielded **4,236 matching direct replies on 126 distinct ROMs**. All 3,936 requests on 96 positive programs used Cascade. The 30 control programs produced 60 certified replies and 240 correct fallbacks. No requests were suppressed. The campaigns covered dense branches, irregular maps, transients, optional and repeated writes, and exact public stops including simultaneous bits 9 and 63 on clock 439,804,651,099. The authors controlled the random draws after each freeze. The program instances were unseen. Their generator families were known.

The Python reference uses generator semantics and doubling, with scalar checks for short runs and partial instructions. Each sample checked 35,712 local paths, 576 clock inversions and 80 split calls. Each scorer rejected 1,008 damaged replies. The [source mutation study](lab/faults.py) detected all 22 injected changes. Long queries depend on the stage decomposition shared with the reference.

Supplemental checks include [33,183 enumerated orbit comparisons](tests/orbits.js), [translated PCs and partial flags](tests/periods.js), [4,608 active delivery trials](tests/random.js) and [252 wide checks](tests/wide.js) through deadlines of 10¹⁰⁰. The [rational bound test](tests/bound.py) recomputed the extrema on 192 disclosed configurations and checked 384 replies including horizons above 2⁵¹². The [largest observed search](tests/bound.json) used seven probes. These additional checks reuse disclosed or development inputs.

## Performance and scope

The [paired study](bench/repeat/README.md) times plan construction and the same ten requests ending at Weighted's previous cutoff on ROM 4. On one AMD EPYC 9V74 logical CPU, median within-pair speedups were **997.27×** in the first window and **3,386.56×** in the second. Each window used four pairs. The sequence medians were 4,799.206 ms and 5.459 ms in the first window and 4,063.044 ms and 1.176 ms in the second. The two windows show substantial host variation. Neither the source repair nor these samples establish a fixed speedup.

In the repeat, a fresh plan and a 2⁴⁸-clock query in a running Node process took a median 988.21 µs with 35.6% relative median absolute deviation. Immediate same-state reuse took 83.57 µs. The separate inside-process cold measurement was 9.77 ms. For high-digit edits at 65,536 returns the median across six board medians was 14.68 µs for Weighted and 46.63 µs for Cascade. Each study verified all 3,360 timed answers and rejected 53 altered ledgers. These timings measure exact endpoint evaluation. They establish no physical clock frequency or instruction-by-instruction throughput.

The [C17 checker](native/README.md) independently validates the proposed rows and uses binary lifting on a narrower count-only subset. Release and sanitizer builds each checked 393,216 scratch combinations and 9,990 replies. AddressSanitizer and UndefinedBehaviorSanitizer ran with leak detection disabled. The [repeat measurements](native/revised/README.md) on ROM 4 gave median batch means of 8.275 µs per varied deadline near 2⁴⁸ clocks and 1.122 µs per varied request near 2⁴⁰ rounds. Native verification and construction took 3.96 ms. The median full deployment took 115.67 ms.

## Reproduce

Run from `Hyper-ID4/experiments/cascade` in the repository. Tested on Linux with Node 24.24, Python 3.12, GCC 14, GNU Make and coreutils. Browser tests use Python Playwright and Chromium. Set `HYPER_ID4_BROWSER` to a Chromium executable if needed.

| Command | Work |
| --- | --- |
| `make verify` | Check the two freezes, [evidence manifest](EVIDENCE.sha256), parent evidence, bundled page and timing ledgers. |
| `make check` | Add both draws, corruption checks, arithmetic, wide queries, reference comparisons, benchmark replay and C release and sanitizer tests. |
| `make replay` | Include the offline browser at seven viewport widths. |
| `make parent` | Replay Weighted's own suite separately. |
| `make race CPU=3` | Collect fresh portable and native timings on an available logical CPU. |

Generated replay and timing files go below `Hyper-ID4/build/cascade`. Timing noise has no correctness threshold. The two archived measurements remain intact.
