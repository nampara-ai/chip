# Hyper-ID4 v3.5 | Execution and state queries

Built from [frozen v3.3, ad2af97](https://github.com/nampara-ai/chip/tree/ad2af97f830b40411d1b01784ee03451d6c10c92/Hyper-ID4) on a separate local branch. The implementation adds two compiler passes. The native pass packs a certified chain of RAM digits into a word. The optional exact evaluator handles those chains and fixed-cost regions with an affine recurrence.

[Reproduce the experiment](REPLAY.md) · [Carry proof](Proof.md) · [Affine proof](Linear.md) · [Counter tests](Checks.md) · [Circuit checks](Anchors.md) · [Combined measurements](results/combined.txt)

## Findings

1. **Borrow benefited most.** For 64-bit decrement the median within-pair speed ratio was 3.259. Every pair favored v3.5, with ratios between 3.000 and 3.630. A second decrement program changed the width to 44 bits and displaced the field by three RAM cells. Its median paired ratio was 2.407.
2. **The gain on RAM64 increment survived the correctness fix.** All 12 warm pairs favored v3.5. The median ratio was 1.345. Counter32 was less conclusive at 1.055, with eight wins and four losses.
3. **The workload mix matters.** On the original 12 workloads the geometric mean rose from 9.257 to 9.434 billion guest clocks per second, about 1.9%. The extended 16-workload set includes both decrement tests and moves from 8.127 to 9.410, about 15.8%. The additional cases deliberately exercise the new pass. Neither set represents a random population of programs.
4. **Code identity provides an internal control.** The executable `.text` section matched frozen v3.3 on 12 of 16 programs. This includes the LFSR, where the median paired ratio was 0.992. Variation in their times is a measure of the noise and layout effects in this environment. The 12-bit countdown ran at 3.011 pooled, 2.978 in the second campaign, and 2.790 in its slowest v3.5 warm call.
5. **Exact evaluation changes the cost of a distant observation.** In the highest budget bin, LFSR32 took 368 ns per query and RAM64 took 1.028 µs with a loaded module. Fresh exact compilation medians were 372 and 411 ms respectively. Reuse the module. For a single reset request, the full process cost matters.
6. **The supplied v3.45 was competitive on the timed programs.** Its 16-program geometric mean was 9.517. It passed the timed endpoints. It failed a separate legal 24-byte program. Both that correctness result and the unfiltered performance results are retained.

## Native execution

The numbers below are medians of 12 warm measurements per cell in billions of guest instructions per second. One ID4 instruction takes one architectural clock. The ratio column uses the median of matched ratios within blocks. Dividing the two independent medians can give a different value. A dot in the last column indicates identical v3.3 and v3.5 machine code in the measured text section.

| Program | Frozen 3.3 | Supplied 3.45 | 3.5 | Paired ratio | Changed text |
|---|---:|---:|---:|---:|---|
| lfsr32 | 62.380 | 63.383 | 64.445 | 0.992 | · |
| ram64 | 5.848 | 7.965 | 7.703 | 1.345 | yes |
| ripple32 | 24.555 | 24.557 | 24.167 | 1.019 | · |
| scan32 | 22.076 | 22.649 | 22.782 | 1.002 | · |
| shift8 | 8.960 | 8.784 | 8.605 | 1.020 | · |
| timer | 9.443 | 9.506 | 9.166 | 0.970 | · |
| classify32 | 7.599 | 7.184 | 7.129 | 0.954 | · |
| hist32 | 7.409 | 7.777 | 7.836 | 1.075 | · |
| slew | 6.278 | 6.175 | 6.133 | 0.991 | · |
| counter12 | 4.728 | 4.714 | 4.629 | 0.998 | · |
| fork16 | 4.654 | 4.818 | 4.828 | 1.016 | · |
| c12_down | 3.043 | 3.061 | 3.011 | 0.999 | · |
| counter32 | 7.988 | 8.502 | 8.489 | 1.055 | yes |
| mix32 | 11.135 | 11.264 | 11.102 | 0.994 | · |
| borrow64 | 3.271 | 10.429 | 10.499 | 3.259 | yes |
| borrow44 | 3.140 | 8.066 | 7.681 | 2.407 | yes |

Each call starts from reset with 5 billion clocks for LFSR32 and 1 billion for every other ROM. On one AMD EPYC 9V74 VM, Linux x86-64, GCC 14.2.0, CPU 3, OMP_NUM_THREADS=1, the harness captures the shared object built by the JIT with `--jit-only --no-skip`. After one warm-up per program and version, each of six blocks uses a different permutation of the three versions. The second campaign repeats the design and adds an outer containment check using the same raw clock. Together these give 576 timed warm calls, 96 warm-ups and 720 billion warm guest clocks across all three builds. No outliers were removed. These repeated calls share compiled objects, host and schedule. The ranges are observations, with no independence or population confidence claim.

The timer includes resetting state, the indirect function call and writing the output buffer. Compilation, live preflight, instrumentation, serialization and checking happen outside that interval. Every measured call returns all 92 state bits for verification. A separate audit build from the same emitted C counts plain instructions and round debits. Native source has no exact evaluator counters. The CLI reports zero skipped cycles and no cache use. On the LFSR, 84,745,762 rounds × 59 + 42 = 5,000,000,000 clocks. The RAM64 packer performs 187,499,988 increments and debits 999,999,920 clocks. Another 80 instructions cover setup and the tail. Native work grows with the number of completed rounds.

[First campaign](results/measure/report.txt) · [Second campaign](results/confirm/report.txt) · [Source, code and audit records](results/measure/modules.jsonl) · [Scalar executions](results/measure/scalar.jsonl)

## Exact state evaluation

For each bin, the first budget equals the upper limit and 1,023 further budgets are drawn with replacement from the upper half of the interval from zero to that limit. The same seed and inputs serve each mode comparison. Each query starts from reset. The numbers are medians of 22 warm batch means in **nanoseconds per query**. They describe amortized warm service time. An individual call can take longer.

| Program | 1,000 | 1 million | 1 billion | 1 trillion | 2⁶⁴ − 1 |
|---|---:|---:|---:|---:|---:|
| lfsr32 | 70 | 139 | 196 | 256 | 368 |
| ram64 | 124 | 303 | 474 | 581 | 1,028 |
| counter32 | 77 | 165 | 292 | 340 | 553 |
| borrow44 | 84 | 203 | 317 | 391 | 617 |
| borrow64 | 159 | 262 | 476 | 575 | 1,019 |

The two campaigns include 563,200 warm state queries over 22,705 distinct ROM and budget pairs. Repetition measures timing variation. Before timing, the test checks the per-call round count, debit and endpoint against the reference. During timing it saves every output and checks the complete buffer after stopping the timer. A separate control stores the budget as RAM and takes about 2.73 ns per call. All reported times include harness overhead. Raw data carries the input, output, debit and round-count digests. The exact CLI labels its mode `exact_state`, reports analytical clocks in `skipped_cycles` and disables rate reporting. The unaccelerated remainder appears under `l4_jit_cycles`.

The [word reference](queries.py) uses aligned blocks and interprets the final update and residual instructions. The production evaluator sums carry crossings and inverts the cumulative cost. The original Python block calculation charged a spare instruction on the top digit's first fifteen visits per ring. The existing Counter32 oracle exposed it at one trillion cycles. The corrected calculation includes the terminal discount on all sixteen visits. [The negative control](controls.py) reintroduces the error and checks that it changes the endpoint. The LFSR query checker uses a separately defined shift and period. [A second C check](test_linear.c) uses polynomial division and basis probes.

## Where the proof stops

For a fixed ROM let F advance a single instruction. If the observable is the architectural state, the requirement is J(s,n) = Fⁿ(s). It implies J(J(s,m),n) = J(s,m+n) whenever the total fits. This gives a useful test across a cut made at an arbitrary clock. A consistently wrong transition can also compose. The independent references, stage proof and electrical samples address that limitation.

The counter proof depends on a structural restriction. A stage loads a single RAM digit, uses a guarded invariant unit register, overwrites all flags and writes back to that slot. Its branch must propagate exactly on the required digit. This leaves 16 possible input values per stage. The supplied compilers tested correlated register backgrounds. In the witness, the high digit computes `((digit XOR R1 XOR R2) + 1) mod 16`. Sampling R1 equal to R2 cancels the difference. At clock 21,849, the supplied builds return RAM 0x1000. The reference, frozen v3.3 and both v3.5 modes return 0x2000. The two paths meet again at 349,539. The regression checks the intermediate discrepancy.

The affine evaluator derives the recurrent input bits from the Boolean graph. It composes the induced affine map by squaring and executes a final complete iteration to materialize every other output. It accepts up to 64 live inputs. Unsupported programs, unmatched shapes, guard misses and ordinary tails retain native execution. An exact request can therefore still take time proportional to its budget. A test of one-clock resumption found a short loop bypassing a certified header. The corrected dispatcher restored analytical coverage on the resumed path. The [before and after record](results/carry/resume.log) preserves the difference.

A proof of these two substitutions assumes the ISA, lowering, dispatcher and compiler behave as specified. The arithmetic checks use Z3. The circuit checks sample a numerical transistor model. Hardware timing, analog state, power, external I/O and interrupts require their own observation model. An observer or intervention at a particular clock requires a stop at that clock. The results describe this CPU, compiler, machine and ROM set.

## Verification ledger

- [195 solver obligations](results/logs/proof.log) with satisfiable premises, 19 faulty models, six invalid transcript checks, 2,184 classifier layouts, 3,822 budget cases and five C faults. Narrowing one intermediate sum caused 108 observed errors.
- [182 counter layouts and 16 fixtures](results/carry/summary.json), 4,234,282 native and 4,260,688 exact endpoint checks, including 981,366 split executions. The large-budget reference covers 6,534 cases. ASan and UBSan also covered the quick sweep and generated modules. [Deliberate faults and legacy failures](results/carry/validation.log) produced their expected diagnostics.
- [Affine evaluator](results/logs/linear.log), 105,984 scalar comparisons, 1,947 basis probes, 25,438 power comparisons, 9,053 splits and 37,120 rejection checks. A [sanitized run](results/logs/linear-sanitized.log) and [six deliberate faults](results/logs/linear-mutations.log) checked implementation and instruments.
- [Inherited variable-path gauntlet](results/logs/recheck.log), 24 ROMs and 3,528,960 endpoints per mode per build, including 209,408 splits. The symbolic tests cover 1,292 compiled and seven rejected graphs with 135,104 states and costs. Here the sanitizers instrument the harness and host compiler. The generated objects use regular flags.
- [Electrical samples](results/anchors/results.jsonl), 409 cycle boundaries across five reset programs, with 66 optimized stops per mode. All 50 altered trace records were rejected.
- [Extended suite](results/logs/extended.log), including a full LFSR traversal checked at every one of 4,294,967,295 round boundaries, a second traversal with 4,096 checkpoints, a separate counted orbit and portable verifier tests. [SDK checks](results/logs/sdk.log) passed with one optional browser layout test skipped because the Chromium executable was unavailable. JavaScript instruction checks ran under Node. LeakSanitizer was disabled in the ASan runs.
- [Measurement checker](results/confirm/controls.txt), 25 deliberate errors detected in the second campaign. The [first campaign](results/measure/controls.txt) exercised the 24 applicable cases. Timing comparisons stay descriptive. Correctness checks use deterministic state, path and accounting criteria.
- [Legacy comparison](results/legacy.log) using a fresh build of the v3.1 control and v3.5. On the five-billion-clock LFSR test, warm CLI medians were 1.2162 and 58.7158 Gcyc/s in native mode and 1.1862 and 57.9626 in strict Hyper mode. Cold process times for the full period plus nine setup instructions were 4.965 s native and 4.783 s strict on v3.5, with zero skips. This separate experiment times the CLI and uses five warm repetitions. Its values differ from the direct-call campaign.
