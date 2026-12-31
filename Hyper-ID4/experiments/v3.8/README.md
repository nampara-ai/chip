# Hyper-ID4 v3.8

[Compiler freeze](https://github.com/nampara-ai/chip/commit/16f19aef56c14281d40a1a21c8fe32b9380f7858) · [Mathematics and SDK](../../sdk/Exact.md) · [Paired measurements](Timings.md) · [Fresh ROMs](blind/README.md) · [Replay](REPLAY.md)

The compiler derives recurrent regions, projected state updates, clocks and historical writes from a padded ROM of up to 256 bytes. The target is the 92-bit architectural state at any instruction boundary. The engine can price large sections of a variable-clock recurrence without walking the full period. A full-period sweep, direct packed updates and native execution remain available where appropriate.

## Timing summary

On one AMD EPYC 9V74 logical CPU the new builder reduced setup by factors of 15.83 to 50.17 on the three published variable-cost 32-bit recurrences. The [paired report](Timings.md) includes both versions, sample ranges, all sixteen native controls, compilation and the supplemental alternating trials.

| Program | v3.7 build | v3.8 build | Build ratio | First call v3.8 at 1B | Warm v3.7 / v3.8 alternating |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ripple32 | 937.51 ms | 23.34 ms | 40.16× | 2.24 ms | 1.819 / 1.812 µs |
| Classify32 | 324.20 ms | 20.48 ms | 15.83× | 1.18 ms | 0.947 / 0.942 µs |
| Scan32 | 1,072.99 ms | 21.39 ms | 50.17× | 3.29 ms | 1.692 / 1.690 µs |

The fresh v3.8 calls above used direct packed pricing with one expected request. Index construction occurred during the next trillion-clock call. Durations in the table exclude compilation. On this host compiling these exact modules took about 0.85 to 0.90 seconds on v3.8. Retain a compiled module for repeated calls.

The original warm Scan32 median rose from 1.319 to 1.600 µs. That increase did not recur in the alternating run. Warm comparisons depend on the run and have no established speedup. Native geometric mean was 7.907 GHz in v3.7 and 7.798 GHz in v3.8 in the original run, then 7.167 and 7.211 GHz in alternating trials. Both versions cleared 3 GHz on 15 of 16 programs in both passes. The exception was c12_down. The hardware sample supports no conclusion about universal speed or formal performance equivalence.

## Changes since v3.7

1. **Subspace construction.** For an even width $w=2d$ with a full nonzero orbit, split the period into $2^d-1$ blocks of $2^d+1$ returns. Binary elimination certifies the dimension of the block starts. The [builder](../../layer4/subspace.h) accumulates signed parity terms and transforms the histogram to obtain exact block totals. The pre-integration [derivation](Hyper-ID4-Clock-Sums.pdf) and [lab](clock-lab/) record the earlier prototype.
2. **Generated queries.** The [stream emitter](../../layer4/stream_emit.h) retains packed 64-return pricing, reverse lookup for arbitrary starts, history reconstruction and the final instruction tail. The new layout handles a one-return difference in panel lengths. At 32 bits its published arrays use 8,388,544 bytes plus 524,288 temporary bytes during construction. The earlier prototype omitted reverse lookup.
3. **Adaptive construction.** Each module tracks demand and accepts an estimate of remaining calls. At one billion clocks with no future calls forecast, the [repeated-use test](results/demand.jsonl) triggered on request 8 for Ripple32, 7 for Classify32 and 9 for Scan32. A sufficient forecast builds on the first eligible call. These decisions use structural work estimates. The estimates cannot certify an optimal wall-clock crossover.
4. **Component discovery.** The [planner](../../layer4/components.h) derives a seed relation from the binary map, separates a transient, factors the periodic part and reconstructs independent components. Components fixed over a block contribute a constant offset. The remaining starts can use the same low-dimensional pricing identity with a sign correction. The [archived comparison](components/README.md) found plans for 21 of 24 variable-cost linear programs, including all 19 previously studied from generator data. Production input is ROM bytes.
5. **Loop discovery.** The [graph planner](discovery/README.md) computes strongly connected components over both outcomes of conditional instructions and wrapped addresses. It ranks candidate headers using graph structure and startup visits. Each proposed region must still pass the applicable semantic checks.

## What the 48 fresh images show

The [protocol](blind/Protocol.md), candidate generator, reference checks and compiler were [frozen](FROZEN.sha256) and published before drawing the [seed](SEED). All 48 unique slots stayed in the denominator. The 32 matched images share eight program recipes across four layouts. Sixteen exploratory images test a different range of behaviors. The counts measure these strata. The images do not represent 48 independent random applications.

At 1,000,000,007 guest clocks all 48 images matched the reference. The predeclared campaign uses a maximum reuse hint to test the available index routes. It observed 16 subspace builds and 27 component builds with positive non-edge credit. Two affine plans and one finite controller also performed analytical work. Two images ran natively. All 32 matched images used the expected index family.

The [supplemental default-policy check](results/defaults.jsonl) loads each module fresh and makes one request with no hint. Both versions matched every state. A jump requires positive analytical work beyond individually priced edge returns.

| Execution on the same 48 images | v3.7 default | v3.8 default | v3.8 high reuse |
| --- | ---: | ---: | ---: |
| Positive work beyond edges | 7 | 38 | 46 |
| Direct analytical edges only | 0 | 4 | 0 |
| Native evaluation only | 41 | 6 | 2 |

With default settings, one former indexed case moved to direct pricing. Four paired images stayed on native execution under the default cost estimate and moved to component evaluation with the high hint. Separate timing of these fresh programs would be necessary to establish the best policy for them.

The [header diagnostics](results/headers.jsonl) explain the two persistent fallbacks. The 19 logical bits of fresh33 occupy 20 projected bits. Its prime period 524,287 admits only a single block or 524,287 blocks at integral divisors. Both exceed the current per-axis cap of 262,144. The nonlinear fresh43 requires 20 live bits at its header, beyond the finite controller limit of 16. The planner found both control graphs. A future change could evaluate an additional small-period strategy or compress dependent coordinates. Any revision needs a new freeze and draw.

The campaign ran 132 of 144 distant endpoints under its index-use rule. [Eight additional affine checks](results/affine_stops.jsonl) passed separately on fresh44 and fresh45. Four fresh33 requests remained outside the accelerated domain and were left unexecuted. The native path for such a request can take time proportional to the clock budget.

## Verification ledger

* The [reverse reference](results/proof.jsonl) checked 1,572,840 segments, 69,816 reset stops, 9,216 edited starts and stops, and 1,536 split calls across the three 32-bit programs. It independently walks the orbit for verification. Three injected corruption classes per program changed results and restoration recovered the originals.
* The [component checks](components/) covered 161,522 segments, 40,467 states, all 42 injected faults and all 1,052,736 pairs of binary matrices and seeds at widths two through four. The small-matrix count includes singular and transient cases.
* The [graph checks](discovery/) cover 266 graphs, 165,892 state comparisons and the same number of split calls. Two historical fixed-price controls also matched through the maximum unsigned 64-bit budget.
* The [allocation test](fallback.py) refused scratch allocation on seven programs. Each module tried once, kept the index unpublished and returned the correct three states on its ordinary fallback. Both the normal and refusal builds used AddressSanitizer and UndefinedBehaviorSanitizer. Leak detection was disabled.
* The [timing reviewer](validate.py) reconstructed all 16 expected states independently of the timers and rejected 15 deliberately altered records. The [study design](Protocol.md) specifies the axes of comparison. All benchmark answers and ROM-specific data stay in the laboratory.

These checks overlap. Summing them into one independent-trial count would misstate the evidence. The proofs require a deterministic ROM and no external observation inside a credited span. Split runs at external inputs. Physical switching trajectories and silicon equivalence remain outside this experiment.

## SDK and integration

The [release archive](../../Hyper-ID4-SDK.zip) contains 131 files. The catalog covers 185 functions, 38 types and all 256 instruction encodings. Run the [replay commands](REPLAY.md) from the repository for the full study.

The [SDK run](results/sdk-full.txt) includes the continuous native 253,403,070,405-clock trajectory, a separate check after every one of 4,294,967,295 successive LFSR returns, 181,248 generated-code comparisons, electrical reference samples, stress tests and sanitizer checks. The optional headless browser check was skipped on the recorded run. An earlier attempt with the host Chromium launcher failed before opening the workbench because its executable was absent. The Node.js tests passed. Leak detection was disabled on the sanitizer runs.
